import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { verifyUserToken } from './google.js';
import { MAIL_PROVIDERS, providerClient, providerJson, mailIdentity, mailList, mailDetail } from './inboxProviders.js';
import { META_PROVIDERS, MESSAGING_PROVIDERS, metaAuthUrl, exchangeMetaCode, refreshInstagram, metaList, metaDetail, connectTwilio, smsList, smsDetail } from './inboxMessaging.js';

const OAUTH_PROVIDERS = { ...MAIL_PROVIDERS, ...META_PROVIDERS };
const SUPPORTED_PROVIDERS = new Set([...Object.keys(OAUTH_PROVIDERS), 'twilio']);

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
});
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const signingKey = () => process.env.INBOX_OAUTH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
export function signInboxState(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${createHmac('sha256', signingKey()).update(body).digest('base64url')}`;
}
export function verifyInboxState(state) {
  const [body, sig, extra] = String(state || '').split('.');
  const expected = createHmac('sha256', signingKey()).update(body || '').digest();
  const received = Buffer.from(sig || '', 'base64url');
  if (extra || expected.length !== received.length || !timingSafeEqual(expected, received)) throw fail('This connection attempt is invalid. Please try again.');
  const data = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (!data.user || !Object.hasOwn(OAUTH_PROVIDERS, data.provider) || !(data.exp > Date.now())) throw fail('This connection attempt expired. Please try again.');
  return data;
}
export function inboxRedirect(provider) {
  try {
    const configured = process.env[OAUTH_PROVIDERS[provider].redirect];
    const frontend = process.env.FRONTEND_URL && new URL(process.env.FRONTEND_URL);
    const uri = new URL(configured || (frontend?.protocol === 'https:' ? new URL(`/api/inbox/${provider}/callback`, frontend.origin).href : ''));
    if (uri.pathname === `/api/inbox/${provider}/callback` && !uri.search && !uri.hash && !uri.username && !uri.password &&
      (uri.protocol === 'https:' || (uri.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(uri.hostname)))) return uri.href;
  } catch { /* report through setup */ }
  return null;
}
const cookieName = state => `ctrlpanel_inbox_${createHash('sha256').update(state).digest('hex').slice(0, 24)}`;
const cookie = (state, value, provider, clear = false) => `${cookieName(state)}=${value}; Path=/api/inbox/${provider}/callback; HttpOnly; SameSite=Lax; Max-Age=${clear ? 0 : 600}${inboxRedirect(provider)?.startsWith('https:') ? '; Secure' : ''}`;
const publicAccount = ({ id, provider, address }) => ({ id, provider, address });
function connectionStatus(accounts = [], storageError = '') {
  return { accounts: accounts.map(publicAccount), providers: Object.entries(OAUTH_PROVIDERS).map(([id, config]) => {
    const client = providerClient(config);
    return { id, name: config.name, ready: Boolean(client.id && client.secret && inboxRedirect(id) && !storageError) };
  }) };
}

// Dependency injection keeps auth, ownership and upstream failures testable without real mail.
export function createInboxHandler({ verify = verifyUserToken, database, fetcher = fetch } = {}) {
  const db = () => database || (process.env.SUPABASE_SERVICE_ROLE_KEY && (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)
    ? createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null);
  async function rows(user, id) {
    const client = db();
    if (!client) throw fail('Account connections are temporarily unavailable. Please try again later.', 503);
    let query = client.from('inbox_accounts').select('*').eq('user_id', user);
    if (id) query = query.eq('id', id);
    const { data, error } = await query;
    if (error) throw fail('Account connections are temporarily unavailable. Please try again later.', 503);
    return (data || []).filter(account => SUPPORTED_PROVIDERS.has(account.provider));
  }
  async function access(account) {
    if (account.provider === 'instagram') {
      const patch = await refreshInstagram(account, fetcher);
      if (!patch) return account.access_token;
      const { error } = await db().from('inbox_accounts').update(patch).eq('user_id', account.user_id).eq('id', account.id).eq('access_token', account.access_token);
      if (error) throw fail('Could not save the renewed Instagram connection.', 503);
      return patch.access_token;
    }
    if (account.provider === 'facebook') return account.access_token;
    if (account.expires_at > Date.now() + 60000) return account.access_token;
    const p = MAIL_PROVIDERS[account.provider];
    const tokens = await providerJson(p.token, null, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: providerClient(p).id, client_secret: providerClient(p).secret, grant_type: 'refresh_token', refresh_token: account.refresh_token }) }, fetcher);
    if (!tokens.access_token) throw Object.assign(fail('Sign in again to restore this connection.', 502), { code: 'reconnect_required' });
    const { error } = await db().from('inbox_accounts').update({ access_token: tokens.access_token, refresh_token: tokens.refresh_token || account.refresh_token,
      expires_at: Date.now() + Number(tokens.expires_in || 3600) * 1000 }).eq('user_id', account.user_id).eq('id', account.id).eq('refresh_token', account.refresh_token);
    if (error) throw fail('Could not save the refreshed mail connection.', 503);
    return tokens.access_token;
  }
  return async function handleInboxRequest(request) {
    const url = new URL(request.url);
    const [, , , provider, action] = url.pathname.split('/');
    const p = Object.hasOwn(OAUTH_PROVIDERS, provider) ? OAUTH_PROVIDERS[provider] : null;
    if (p && action === 'callback' && request.method === 'GET') {
      const state = url.searchParams.get('state') || '';
      const back = new URL('/inbox', process.env.FRONTEND_URL || url.origin);
      const headers = { 'Cache-Control': 'no-store', 'Set-Cookie': cookie(state, '', provider, true) };
      try {
        const data = verifyInboxState(state);
        const saved = (request.headers.get('cookie') || '').split(';').map(s => s.trim()).find(s => s.startsWith(`${cookieName(state)}=`));
        if (data.provider !== provider || !saved) throw fail('Connect from the same browser where you started.');
        const verifier = saved.slice(saved.indexOf('=') + 1);
        if (createHash('sha256').update(verifier).digest('base64url') !== data.challenge) throw fail('This connection attempt is invalid.');
        if (url.searchParams.get('error') || !url.searchParams.get('code')) throw fail('Sign-in was cancelled or denied.');
        let connections;
        if (Object.hasOwn(META_PROVIDERS, provider)) connections = await exchangeMetaCode(provider, url.searchParams.get('code'), inboxRedirect(provider), fetcher);
        else {
          const tokens = await providerJson(p.token, null, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ client_id: providerClient(p).id, client_secret: providerClient(p).secret, code: url.searchParams.get('code'),
              grant_type: 'authorization_code', redirect_uri: inboxRedirect(provider), code_verifier: verifier }) }, fetcher);
          if (!tokens.access_token || !tokens.refresh_token) throw fail('Approve offline mail access, then connect again.');
          const identity = await mailIdentity(provider, tokens.access_token, fetcher);
          if (!identity.provider_id || !identity.address) throw fail('The mail provider did not identify this account.');
          connections = [{ ...identity, access_token: tokens.access_token, refresh_token: tokens.refresh_token, expires_at: Date.now() + Number(tokens.expires_in || 3600) * 1000 }];
        }
        if (data.reconnect) {
          const original = (await rows(data.user, data.reconnect.id))[0];
          if (!original || original.provider !== provider || original.provider_id !== data.reconnect.providerId) throw fail('This account was removed. Add it again to continue.');
          connections = connections.filter(connection => connection.provider_id === original.provider_id);
          if (!connections.length) throw fail(`Choose ${original.address} when signing in to reconnect this account.`);
        }
        const { error } = await db().from('inbox_accounts').upsert(connections.map(connection => ({ user_id: data.user, provider, ...connection })), { onConflict: 'user_id,provider,provider_id' });
        if (error) throw fail('We could not save this connection. Please try again.');
        back.searchParams.set('connected', p.name);
      } catch (e) { back.searchParams.set('error', e.message || 'Mail connection failed.'); }
      return new Response(null, { status: 302, headers: { ...headers, Location: back.href } });
    }
    const auth = request.headers.get('authorization') || '';
    const user = await verify(auth.startsWith('Bearer ') ? auth.slice(7) : '');
    if (!user) return json({ error: 'Not authenticated' }, 401);
    try {
      if (provider === 'status' && request.method === 'GET') {
        try { return json(connectionStatus(await rows(user.id))); }
        catch (e) { return json({ error: e.message, setup: connectionStatus([], e.message) }, e.status || 503); }
      }
      if (provider === 'twilio' && action === 'connect' && request.method === 'POST') {
        const raw = await request.text();
        if (raw.length > 8192) throw fail('Request too large.', 413);
        let body; try { body = JSON.parse(raw); } catch { throw fail('Invalid JSON.'); }
        if (body?.account !== undefined && (typeof body.account !== 'string' || !body.account || body.account.length > 100)) throw fail('Invalid account.');
        const saved = await rows(user.id);
        const target = body?.account ? saved.find(row => row.id === body.account && row.provider === 'twilio') : null;
        if (body?.account && !target) throw fail('Account not found.', 404);
        const account = await connectTwilio(body, fetcher);
        if (target && target.provider_id !== account.provider_id) throw fail(`Use the Twilio account and number for ${target.address} to reconnect it.`);
        const { error } = await db().from('inbox_accounts').upsert({ user_id: user.id, provider: 'twilio', ...account }, { onConflict: 'user_id,provider,provider_id' });
        if (error) throw fail('Could not save the messaging connection.', 503);
        return json({ ok: true });
      }
      if (p && action === 'connect' && request.method === 'POST') {
        if (!inboxRedirect(provider) || !providerClient(p).id || !providerClient(p).secret) throw fail('This connection is not available yet. Please try again later.', 503);
        if (new URL(inboxRedirect(provider)).hostname !== url.hostname) throw fail('Please open CTRLpanel at its main address to connect an account.');
        const raw = await request.text();
        if (raw.length > 4096) throw fail('Request too large.', 413);
        let body; try { body = raw ? JSON.parse(raw) : {}; } catch { throw fail('Invalid JSON.'); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('Invalid request.');
        if (body.account !== undefined && (typeof body.account !== 'string' || !body.account || body.account.length > 100)) throw fail('Invalid account.');
        const accounts = await rows(user.id);
        const target = body.account ? accounts.find(account => account.id === body.account && account.provider === provider) : null;
        if (body.account && !target) throw fail('Account not found.', 404);
        const verifier = randomBytes(32).toString('base64url');
        const challenge = createHash('sha256').update(verifier).digest('base64url');
        const state = signInboxState({ user: user.id, provider, challenge, exp: Date.now() + 600000, nonce: randomBytes(16).toString('hex'),
          ...(target ? { reconnect: { id: target.id, providerId: target.provider_id } } : {}) });
        const query = new URLSearchParams({ client_id: providerClient(p).id, redirect_uri: inboxRedirect(provider), response_type: 'code',
          scope: p.scope, state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'consent' });
        if (provider === 'gmail') query.set('access_type', 'offline');
        if (target && ['gmail', 'outlook'].includes(provider)) query.set('login_hint', target.address);
        return json({ url: Object.hasOwn(META_PROVIDERS, provider) ? metaAuthUrl(provider, query) : `${p.auth}?${query}` }, 200, { 'Set-Cookie': cookie(state, verifier, provider) });
      }
      if (provider === 'messages' && request.method === 'GET') {
        const accounts = await rows(user.id);
        // Two Gmail accounts fit within the Worker's subrequest budget. The UI loads each account separately.
        const requested = url.searchParams.get('account');
        const selected = requested ? accounts.filter(a => a.id === requested) : accounts.slice(0, 2);
        const results = await Promise.allSettled(selected.map(async account => ({ account, messages: account.provider === 'twilio'
          ? await smsList(account, fetcher) : MESSAGING_PROVIDERS.includes(account.provider)
            ? await metaList(account, await access(account), fetcher) : await mailList(account, await access(account), fetcher) })));
        const messages = [], errors = [];
        results.forEach((result, i) => {
          if (result.status === 'rejected') errors.push({ account: selected[i].id, code: result.reason.code || 'provider_unavailable',
            message: result.reason.code === 'reconnect_required' ? 'Sign in again to restore this connection.' : 'This account could not refresh. Please try again shortly.' });
          else for (const message of result.value.messages) messages.push({ ...message, account_id: result.value.account.id, provider: result.value.account.provider, address: result.value.account.address });
        });
        return json({ messages: messages.sort((a, b) => new Date(b.date) - new Date(a.date)), errors,
          limited: !requested && accounts.length > 2 });
      }
      if (provider === 'message' && request.method === 'GET') {
        const account = (await rows(user.id, url.searchParams.get('account') || 'missing'))[0];
        if (!account) throw fail('Inbox account not found.', 404);
        const id = url.searchParams.get('id');
        if (!id || id.length > 1024) throw fail('A valid message ID is required.');
        return json(account.provider === 'twilio' ? await smsDetail(account, id, fetcher) : MESSAGING_PROVIDERS.includes(account.provider)
          ? await metaDetail(account, await access(account), id, fetcher) : await mailDetail(account, await access(account), id, fetcher));
      }
      if (provider === 'disconnect' && request.method === 'POST') {
        const raw = await request.text();
        if (raw.length > 4096) throw fail('Request too large.', 413);
        let body; try { body = JSON.parse(raw); } catch { throw fail('Invalid JSON.'); }
        if (typeof body?.id !== 'string' || !body.id) throw fail('An account ID is required.');
        const { error } = await db().from('inbox_accounts').delete().eq('user_id', user.id).eq('id', body.id);
        if (error) throw fail('Could not disconnect this account.', 503);
        return json({ ok: true });
      }
      return json({ error: 'Not found' }, 404);
    } catch (e) { return json({ error: e.message || 'Inbox request failed.', code: e.code }, e.status || 500); }
  };
}
export const handleInboxRequest = createInboxHandler();

// Production's existing cron also renews Instagram grants while the Inbox is closed.
// No messages are fetched or stored by this job. Local dev renews on Inbox reads.
export async function renewInboxConnections({ database, fetcher = fetch, now = Date.now() } = {}) {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!database && (!url || !key)) return { skipped: true };
  const db = database || createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await db.from('inbox_accounts').select('*').eq('provider', 'instagram')
    .gt('expires_at', now).lt('expires_at', now + 20 * 86400000).order('expires_at', { ascending: true }).limit(20);
  if (error) return { unavailable: true };
  let renewed = 0, failed = 0;
  for (const account of data || []) {
    try {
      const patch = await refreshInstagram(account, fetcher);
      if (!patch) continue;
      const result = await db.from('inbox_accounts').update(patch).eq('id', account.id).eq('user_id', account.user_id).eq('access_token', account.access_token);
      if (result.error) failed++; else renewed++;
    } catch { failed++; }
  }
  return { renewed, failed };
}
