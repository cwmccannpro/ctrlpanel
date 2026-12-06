// One social dispatcher shared by Express and Worker, including setup checks.
import { createHash, randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { verifyUserToken } from './google.js';
import * as yt from './youtube.js';
import * as ig from './instagram.js';
import * as x from './x.js';
import * as tiktok from './tiktok.js';

const providers = {
  youtube: { table: 'youtube_channels', listKey: 'channels', required: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
    redirect: yt.youtubeRedirectUri, sign: yt.signYoutubeState, verify: yt.verifyYoutubeState, auth: yt.youtubeAuthUrl,
    exchange: yt.exchangeYoutubeCode, list: yt.listYoutubeChannels, rename: yt.renameYoutubeChannel,
    disconnect: yt.disconnectYoutubeChannel, analytics: yt.getYoutubeAnalytics },
  instagram: { table: 'instagram_accounts', listKey: 'accounts', required: ['INSTAGRAM_APP_ID', 'INSTAGRAM_APP_SECRET'],
    redirect: ig.instagramRedirectUri, sign: ig.signInstagramState, verify: ig.verifyInstagramState, auth: ig.instagramAuthUrl,
    exchange: ig.exchangeInstagramCode, list: ig.listInstagramAccounts, rename: ig.renameInstagramAccount,
    disconnect: ig.disconnectInstagramAccount, analytics: ig.getInstagramAnalytics },
  x: { table: 'x_accounts', listKey: 'accounts', required: ['X_CLIENT_ID', 'X_CLIENT_SECRET'],
    redirect: x.xRedirectUri, sign: x.signXState, verify: x.verifyXState, auth: x.xAuthUrl,
    exchange: x.exchangeXCode, list: x.listXAccounts, rename: x.renameXAccount,
    disconnect: x.disconnectXAccount, analytics: x.getXAnalytics },
  tiktok: { table: 'tiktok_accounts', listKey: 'accounts', required: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET'],
    redirect: tiktok.tiktokRedirectUri, sign: tiktok.signTikTokState, verify: tiktok.verifyTikTokState, auth: tiktok.tiktokAuthUrl,
    exchange: tiktok.exchangeTikTokCode, list: tiktok.listTikTokAccounts, rename: tiktok.renameTikTokAccount,
    disconnect: tiktok.disconnectTikTokAccount, analytics: tiktok.getTikTokAnalytics,
    migration: '20261119-tiktok-social.sql' },
};
const response = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
});
const cookieName = (platform, state) => `ctrlpanel_social_${platform}_${createHash('sha256').update(state).digest('hex').slice(0, 32)}`;
function cookie(platform, state, value, uri, clear = false) {
  return `${cookieName(platform, state)}=${value}; Path=/api/${platform}/callback; HttpOnly; SameSite=Lax; Max-Age=${clear ? 0 : 600}${uri.startsWith('https:') ? '; Secure' : ''}`;
}
function readCookie(request, platform, state) {
  const name = cookieName(platform, state);
  const entry = (request.headers.get('cookie') || '').split(';').map(v => v.trim()).find(v => v.startsWith(`${name}=`));
  try { return JSON.parse(Buffer.from(entry?.slice(entry.indexOf('=') + 1) || '', 'base64url').toString()); } catch { return null; }
}

const instagramRoleError = /insufficient[ _-]+developer[ _-]+role/i;
const instagramRoleHelp = 'Instagram denied access for this account. In Meta App Dashboard, add the exact Instagram Business or Creator account. Accept any pending Instagram Tester invitation in Instagram under Apps and websites, then sign in again.';

export async function socialSetup(platform, userId) {
  const p = providers[platform];
  const missing = p.required.filter(key => !process.env[key]);
  const storageUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  if (!storageUrl) missing.push('SUPABASE_URL');
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  const redirectUri = p.redirect();
  let callbackValid = false;
  try {
    const u = new URL(redirectUri);
    callbackValid = u.pathname === `/api/${platform}/callback` && !u.search && !u.hash &&
      (u.protocol === 'https:' || (platform !== 'tiktok' && u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname)));
  } catch { /* reported below */ }
  const issues = [];
  if (!callbackValid) issues.push(`Set ${platform.toUpperCase()}_REDIRECT_URI to the registered ${platform === 'tiktok' ? 'HTTPS ' : ''}/api/${platform}/callback URL.`);
  let storage = 'unconfigured';
  if (storageUrl && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const client = createClient(storageUrl, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    try {
      const { error } = await client.from(p.table).select('id').eq('user_id', userId).limit(0).abortSignal(AbortSignal.timeout(10000));
      storage = error ? 'error' : 'ready';
      if (error) issues.push(['42P01', 'PGRST205', 'PGRST204'].includes(error.code)
        ? `Apply migrations/${p.migration || '20261011-social-connections.sql'} in Supabase to prepare ${p.table}.`
        : 'Cannot reach social connection storage. Check the server Supabase configuration.');
    } catch { storage = 'error'; issues.push('Cannot reach social connection storage. Check the server Supabase configuration.'); }
  }
  return { ready: !missing.length && callbackValid && storage === 'ready', missing, redirectUri, storage, issues };
}
export async function handleSocialRequest(request) {
  const url = new URL(request.url);
  const [, , platform, action] = url.pathname.split('/');
  const p = providers[platform];
  if (!p || url.pathname !== `/api/${platform}/${action}`) return response({ error: 'Not found' }, 404);
  const method = request.method;
  if (action === 'callback' && method === 'GET') {
    const uri = p.redirect();
    const base = process.env.FRONTEND_URL || url.origin;
    const back = new URL('/socials', base);
    const state = url.searchParams.get('state');
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    try {
      const saved = state && readCookie(request, platform, state);
      if (!saved || saved.state !== state) throw new Error('This sign-in attempt expired or was opened in another browser. Please connect again.');
      headers.set('Set-Cookie', cookie(platform, state, '', uri, true));
      const userId = p.verify(state);
      if (platform === 'instagram' && ['error', 'error_reason', 'error_description'].some(key => instagramRoleError.test(url.searchParams.get(key)))) {
        throw new Error(instagramRoleHelp);
      }
      if (url.searchParams.get('error')) throw new Error('Sign-in was cancelled or denied. Please connect again and approve the requested permissions.');
      const ids = await p.exchange(userId, url.searchParams.get('code'), saved.verifier);
      if (ids.length === 1) back.pathname = `/socials/${platform}/${encodeURIComponent(ids[0])}`;
      back.searchParams.set(platform, 'connected');
    } catch (e) {
      back.searchParams.set(platform, 'error');
      const message = platform === 'instagram' && instagramRoleError.test(e.message) ? instagramRoleHelp : e.message;
      back.searchParams.set('message', message || 'Connection failed.');
    }
    headers.set('Location', back.toString());
    return new Response(null, { status: 302, headers });
  }
  // Session tokens travel only in Authorization, never in OAuth redirect URLs.
  const authorization = request.headers.get('authorization') || '';
  const user = await verifyUserToken(authorization.startsWith('Bearer ') ? authorization.slice(7) : '');
  if (!user) return response({ error: 'Not authenticated' }, 401);
  try {
    if (action === 'status' && method === 'GET') {
      const setup = await socialSetup(platform, user.id);
      let accounts = [], error = '';
      if (setup.storage === 'ready') {
        try { accounts = await p.list(user.id); } catch (e) { error = e.message; setup.ready = false; setup.issues.push(error); }
      }
      return response({ ready: setup.ready, setup, error, [p.listKey]: accounts });
    }
    if (action === 'connect' && method === 'POST') {
      const setup = await socialSetup(platform, user.id);
      if (!setup.ready) return response({ error: 'Finish the connection setup before signing in.', setup }, 503);
      // OAuth cookies are host scoped. Reject cross-host callbacks before sign-in.
      if (new URL(setup.redirectUri).hostname !== url.hostname) return response({ error: 'Open CTRLpanel on the same hostname as its registered callback URL before connecting.' }, 400);
      const state = p.sign(user.id);
      const verifier = randomBytes(32).toString('base64url');
      return response({ url: p.auth(state, verifier) }, 200, {
        'Set-Cookie': cookie(platform, state, Buffer.from(JSON.stringify({ state, verifier })).toString('base64url'), setup.redirectUri),
      });
    }
    if (action === 'analytics' && method === 'GET') return response(await p.analytics(user.id, url.searchParams.get('id'), url.searchParams.get('range') || undefined));
    if (['rename', 'disconnect'].includes(action) && method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return response({ error: 'Invalid JSON.' }, 400); }
      return response(await p[action](user.id, body?.id, body?.label));
    }
    return response({ error: 'Not found' }, 404);
  } catch (e) { return response({ error: e.message || 'Social request failed.' }, action === 'analytics' ? 502 : 400); }
}
