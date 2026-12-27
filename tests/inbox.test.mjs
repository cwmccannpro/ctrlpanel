import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createInboxHandler, signInboxState, verifyInboxState, inboxRedirect, renewInboxConnections } from '../backend/inbox.js';
import { gmailMessage, gmailText, outlookMessage, mailList, mailDetail, htmlText, providerClient, providerJson } from '../backend/inboxProviders.js';
import { exchangeMetaCode, refreshInstagram, metaList, metaDetail, connectTwilio, smsList, smsDetail, messagingJson } from '../backend/inboxMessaging.js';

process.env.INBOX_OAUTH_SECRET = 'inbox-test-signing-key';
process.env.GOOGLE_CLIENT_ID = 'test-client';
process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
process.env.INBOX_GOOGLE_REDIRECT_URI = 'https://ctrl.test/api/inbox/gmail/callback';
const account = { id: 'one', user_id: 'owner', provider: 'outlook', address: 'owner@example.test', provider_id: 'upstream-one', access_token: 'private-access', refresh_token: 'private-refresh', expires_at: Date.now() + 3600000 };
function database(seed = [], broken = false) {
  const state = { rows: structuredClone(seed), queries: [] };
  state.from = table => {
    assert.equal(table, 'inbox_accounts');
    const filters = []; const predicates = []; let op = 'select', value;
    const q = {
      select() { return q; }, eq(k, v) { filters.push([k, v]); return q; },
      gt(k, v) { predicates.push(r => r[k] > v); return q; }, lt(k, v) { predicates.push(r => r[k] < v); return q; }, order() { return q; }, limit() { return q; },
      delete() { op = 'delete'; return q; }, update(v) { op = 'update'; value = v; return q; }, upsert(v) { op = 'upsert'; value = v; return q; },
      then(resolve, reject) {
        state.queries.push({ op, filters, value });
        const matched = state.rows.filter(r => filters.every(([k, v]) => r[k] === v) && predicates.every(fn => fn(r)));
        if (!broken) {
          if (op === 'delete') state.rows = state.rows.filter(r => !matched.includes(r));
          if (op === 'update') matched.forEach(r => Object.assign(r, value));
          if (op === 'upsert') for (const row of Array.isArray(value) ? value : [value]) {
            const existing = state.rows.find(r => r.user_id === row.user_id && r.provider === row.provider && r.provider_id === row.provider_id);
            if (existing) Object.assign(existing, row); else state.rows.push({ id: 'saved', ...row });
          }
        }
        return Promise.resolve({ data: matched, error: broken ? { message: 'missing table' } : null }).then(resolve, reject);
      },
    }; return q;
  }; return state;
}
const request = (path, options = {}) => new Request(`https://ctrl.test/api/inbox/${path}`, { headers: { authorization: 'Bearer session' }, ...options });
const verify = async token => token === 'session' ? { id: 'owner' } : null;
const response = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });

test('signed state rejects changes, expiration and unknown providers', () => {
  const state = { user: 'owner', provider: 'gmail', exp: Date.now() + 60000, challenge: 'proof' };
  assert.deepEqual(verifyInboxState(signInboxState(state)), state);
  const signed = signInboxState(state);
  assert.throws(() => verifyInboxState(`X${signed}`));
  assert.throws(() => verifyInboxState(`${signed}.extra`));
  assert.throws(() => verifyInboxState(signInboxState({ ...state, exp: 0 })));
  assert.throws(() => verifyInboxState(signInboxState({ ...state, provider: 'unknown' })));
});
test('callback URI must be exact and secure', () => {
  const original = process.env.INBOX_GOOGLE_REDIRECT_URI;
  for (const uri of ['https://user:pw@ctrl.test/api/inbox/gmail/callback', 'http://ctrl.test/api/inbox/gmail/callback', 'https://ctrl.test/other', `${original}?token=bad`]) {
    process.env.INBOX_GOOGLE_REDIRECT_URI = uri; assert.equal(inboxRedirect('gmail'), null);
  }
  process.env.INBOX_GOOGLE_REDIRECT_URI = original;
});
test('session auth accepts Bearer only; query tokens cannot authorize', async () => {
  const handler = createInboxHandler({ verify, database: database() });
  const res = await handler(new Request('https://ctrl.test/api/inbox/status?token=session'));
  assert.equal(res.status, 401);
  assert.equal((await handler(request('status'))).status, 200);
});
test('status is owner scoped and never leaks provider credentials', async () => {
  const db = database([account, { ...account, user_id: 'stranger', id: 'foreign' }]);
  const res = await createInboxHandler({ verify, database: db })(request('status'));
  const body = await res.json();
  assert.deepEqual(body.accounts, [{ id: 'one', provider: 'outlook', address: 'owner@example.test' }]);
  assert.ok(!JSON.stringify(body).includes('private-'));
  assert.ok(!JSON.stringify(body).includes('test-secret'));
  assert.ok(body.providers.every(p => Object.keys(p).sort().join(',') === 'id,name,ready'));
});
test('production callback addresses derive from the shared frontend origin', () => {
  const redirect = process.env.INBOX_GOOGLE_REDIRECT_URI, frontend = process.env.FRONTEND_URL;
  delete process.env.INBOX_GOOGLE_REDIRECT_URI;
  process.env.FRONTEND_URL = 'https://ctrl.test/some/path';
  assert.equal(inboxRedirect('gmail'), 'https://ctrl.test/api/inbox/gmail/callback');
  process.env.FRONTEND_URL = 'http://ctrl.test';
  assert.equal(inboxRedirect('gmail'), null);
  process.env.INBOX_GOOGLE_REDIRECT_URI = redirect;
  if (frontend === undefined) delete process.env.FRONTEND_URL; else process.env.FRONTEND_URL = frontend;
});
test('reconnect is owner scoped and carries the expected account identity in signed state', async () => {
  const gmail = { ...account, provider: 'gmail', provider_id: 'owner@example.test' };
  const handler = createInboxHandler({ verify, database: database([gmail, { ...gmail, id: 'foreign', user_id: 'stranger' }]) });
  const start = await handler(request('gmail/connect', { method: 'POST', headers: { authorization: 'Bearer session' }, body: JSON.stringify({ account: gmail.id }) }));
  const url = new URL((await start.json()).url);
  assert.equal(url.searchParams.get('login_hint'), gmail.address);
  assert.deepEqual(verifyInboxState(url.searchParams.get('state')).reconnect, { id: gmail.id, providerId: gmail.provider_id });
  const foreign = await handler(request('gmail/connect', { method: 'POST', headers: { authorization: 'Bearer session' }, body: JSON.stringify({ account: 'foreign' }) }));
  assert.equal(foreign.status, 404);
  const wrongProvider = await handler(request('outlook/connect', { method: 'POST', headers: { authorization: 'Bearer session' }, body: JSON.stringify({ account: gmail.id }) }));
  assert.notEqual(wrongProvider.status, 200);
});
test('reconnect rejects a different signed-in account and preserves existing credentials', async () => {
  const gmail = { ...account, provider: 'gmail', provider_id: 'owner@example.test' };
  const db = database([gmail]); let address = 'different@example.test';
  const fetcher = async url => String(url).includes('token') ? response({ access_token: 'new-access', refresh_token: 'new-refresh', expires_in: 3600 }) : response({ emailAddress: address });
  const handler = createInboxHandler({ verify, database: db, fetcher });
  async function reconnect() {
    const start = await handler(request('gmail/connect', { method: 'POST', headers: { authorization: 'Bearer session' }, body: JSON.stringify({ account: gmail.id }) }));
    const auth = new URL((await start.json()).url);
    return handler(new Request(`https://ctrl.test/api/inbox/gmail/callback?code=valid&state=${encodeURIComponent(auth.searchParams.get('state'))}`, { headers: { cookie: start.headers.get('set-cookie').split(';')[0] } }));
  }
  const wrong = await reconnect();
  assert.match(new URL(wrong.headers.get('location')).searchParams.get('error'), /Choose owner@example.test/);
  assert.equal(db.rows.length, 1); assert.equal(db.rows[0].access_token, 'private-access');
  address = 'owner@example.test';
  const correct = await reconnect();
  assert.ok(new URL(correct.headers.get('location')).searchParams.get('connected'));
  assert.equal(db.rows.length, 1); assert.equal(db.rows[0].id, 'one'); assert.equal(db.rows[0].access_token, 'new-access');
});
test('cancelled sign-in clears the attempt without changing the saved account', async () => {
  const gmail = { ...account, provider: 'gmail', provider_id: 'owner@example.test' };
  const db = database([gmail]);
  const handler = createInboxHandler({ verify, database: db, fetcher: () => { throw new Error('Cancelled sign-in must not contact the provider.'); } });
  const start = await handler(request('gmail/connect', { method: 'POST', headers: { authorization: 'Bearer session' }, body: JSON.stringify({ account: gmail.id }) }));
  const auth = new URL((await start.json()).url);
  const callback = await handler(new Request(`https://ctrl.test/api/inbox/gmail/callback?error=access_denied&state=${encodeURIComponent(auth.searchParams.get('state'))}`, { headers: { cookie: start.headers.get('set-cookie').split(';')[0] } }));
  assert.match(new URL(callback.headers.get('location')).searchParams.get('error'), /cancelled/);
  assert.match(callback.headers.get('set-cookie'), /Max-Age=0/);
  assert.deepEqual(db.rows, [gmail]);
});
test('revoked refresh grants require reconnect while provider outages require retry', async () => {
  const revoked = async () => new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'sensitive-provider-detail' }), { status: 400 });
  await assert.rejects(providerJson('https://oauth.test', null, {}, revoked), error => error.code === 'reconnect_required' && !error.message.includes('sensitive'));
  await assert.rejects(providerJson('https://api.test', 'token', {}, async () => new Response('', { status: 503 })), error => error.code === 'provider_unavailable');
  await assert.rejects(providerJson('https://api.test', 'token', {}, async () => new Response(JSON.stringify({ error: { errors: [{ reason: 'accessNotConfigured' }] } }), { status: 403 })), error => error.code === 'provider_unavailable');
  const db = database([{ ...account, expires_at: 0 }]);
  const handler = createInboxHandler({ verify, database: db, fetcher: revoked });
  const body = await (await handler(request('messages?account=one'))).json();
  assert.equal(body.errors[0].code, 'reconnect_required');
  assert.equal(body.errors[0].message, 'Sign in again to restore this connection.');
  assert.equal(db.rows[0].refresh_token, account.refresh_token);
});
test('storage failures surface as errors, never an empty successful inbox', async () => {
  const res = await createInboxHandler({ verify, database: database([], true) })(request('status'));
  assert.equal(res.status, 503);
});
test('connect uses PKCE and HttpOnly cookie without a session token in its URL', async () => {
  const handler = createInboxHandler({ verify, database: database() });
  const res = await handler(request('gmail/connect', { method: 'POST', headers: { authorization: 'Bearer session' } }));
  assert.equal(res.status, 200);
  const url = new URL((await res.json()).url);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.equal(url.searchParams.get('scope'), 'https://www.googleapis.com/auth/gmail.readonly');
  assert.ok(!url.href.includes('session'));
  assert.match(res.headers.get('set-cookie'), /HttpOnly; SameSite=Lax; Max-Age=600; Secure/);
  const state = url.searchParams.get('state');
  const denied = await handler(new Request(`https://ctrl.test/api/inbox/gmail/callback?state=${encodeURIComponent(state)}&code=code`));
  assert.match(new URL(denied.headers.get('location')).searchParams.get('error'), /same browser/);
});
test('valid OAuth callback saves credentials against signed owner only', async () => {
  const db = database();
  const fetcher = async url => String(url).includes('token') ? response({ access_token: 'mail-access', refresh_token: 'mail-refresh', expires_in: 3600 }) : response({ emailAddress: 'new@example.test' });
  const handler = createInboxHandler({ verify, database: db, fetcher });
  const start = await handler(request('gmail/connect', { method: 'POST', headers: { authorization: 'Bearer session' } }));
  const auth = new URL((await start.json()).url);
  const res = await handler(new Request(`https://ctrl.test/api/inbox/gmail/callback?code=valid&state=${encodeURIComponent(auth.searchParams.get('state'))}`, { headers: { cookie: start.headers.get('set-cookie').split(';')[0] } }));
  assert.equal(res.status, 302);
  assert.equal(db.rows[0].user_id, 'owner');
  assert.equal(db.rows[0].address, 'new@example.test');
  assert.ok(!res.headers.get('location').includes('mail-access'));
});
test('foreign accounts cannot be read or disconnected', async () => {
  const db = database([{ ...account, id: 'foreign', user_id: 'stranger' }]);
  const handler = createInboxHandler({ verify, database: db, fetcher: () => { throw new Error('Must not fetch'); } });
  assert.equal((await handler(request('message?account=foreign&id=m1'))).status, 404);
  const res = await handler(request('disconnect', { method: 'POST', headers: { authorization: 'Bearer session' }, body: JSON.stringify({ id: 'foreign' }) }));
  assert.equal(res.status, 200); assert.equal(db.rows.length, 1);
});
test('partial account failure preserves successful accounts and reports failure', async () => {
  const db = database([account, { ...account, id: 'two', access_token: 'broken' }]);
  const handler = createInboxHandler({ verify, database: db, fetcher: async (url, options) => options.headers.Authorization.includes('broken')
    ? new Response('', { status: 401 }) : response({ value: [{ id: 'm', subject: 'Hello', receivedDateTime: '2026-12-09T12:00:00Z', isRead: false }] }) });
  const body = await (await handler(request('messages'))).json();
  assert.equal(body.messages.length, 1); assert.equal(body.errors.length, 1);
  assert.equal(body.messages[0].account_id, 'one'); assert.equal(body.errors[0].account, 'two');
});
test('expired mail credentials refresh automatically and persist rotated refresh tokens', async () => {
  const db = database([{ ...account, expires_at: 0 }]);
  const handler = createInboxHandler({ verify, database: db, fetcher: async url => String(url).includes('/token')
    ? response({ access_token: 'renewed', refresh_token: 'rotated', expires_in: 3600 }) : response({ value: [] }) });
  assert.equal((await handler(request('messages?account=one'))).status, 200);
  assert.equal(db.rows[0].refresh_token, 'rotated');
  assert.ok(db.queries.find(q => q.op === 'update').filters.some(([k, v]) => k === 'user_id' && v === 'owner'));
});
test('Gmail normalization handles MIME text safely and never treats HTML as plain text', async () => {
  const text = Buffer.from('Real plain message').toString('base64url');
  assert.equal(gmailText({ parts: [{ mimeType: 'text/html', body: { data: text } }, { mimeType: 'text/plain', body: { data: text } }] }), 'Real plain message');
  const normalized = gmailMessage({ id: 'm1', internalDate: '1000', labelIds: ['UNREAD'], payload: { headers: [{ name: 'fRoM', value: 'Sender' }] } });
  assert.equal(normalized.unread, true); assert.equal(normalized.sender, 'Sender');
  const messages = await mailList({ provider: 'gmail', address: 'one+two@example.test' }, 'token', async url =>
    String(url).includes('format=metadata') ? response({ id: 'm1', internalDate: '1000' }) : response({ messages: [{ id: 'm1' }] }));
  assert.match(messages[0].url, /authuser=one%2Btwo%40example.test/);
  assert.equal(outlookMessage({ webLink: 'javascript:alert(1)' }).url, '');
});
test('setup remains actionable when storage is unconfigured', async () => {
  const res = await createInboxHandler({ verify, database: database([], true) })(request('status'));
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.deepEqual(body.setup.providers.map(p => p.id), ['gmail', 'outlook', 'instagram', 'facebook']);
  assert.ok(body.setup.providers.every(p => !p.ready));
});
test('Meta sign-in uses our browser-bound state and dedicated DM scopes', async () => {
  process.env.INSTAGRAM_APP_ID = 'ig-app'; process.env.INSTAGRAM_APP_SECRET = 'ig-secret';
  process.env.INBOX_INSTAGRAM_REDIRECT_URI = 'https://ctrl.test/api/inbox/instagram/callback';
  const handler = createInboxHandler({ verify, database: database() });
  const res = await handler(request('instagram/connect', { method: 'POST', headers: { authorization: 'Bearer session' } }));
  const url = new URL((await res.json()).url);
  assert.equal(url.hostname, 'www.instagram.com');
  assert.match(url.searchParams.get('scope'), /instagram_business_manage_messages/);
  assert.equal(url.searchParams.get('force_reauth'), 'true');
  assert.ok(!url.searchParams.has('code_challenge'));
  assert.equal(verifyInboxState(url.searchParams.get('state')).provider, 'instagram');
  const withoutCookie = await handler(new Request(`https://ctrl.test/api/inbox/instagram/callback?code=code&state=${encodeURIComponent(url.searchParams.get('state'))}`));
  assert.match(new URL(withoutCookie.headers.get('location')).searchParams.get('error'), /same browser/);
});
test('Instagram obtains long-lived tokens and verifies messaging permission before saving', async () => {
  const visited = [];
  const rows = await exchangeMetaCode('instagram', 'code', 'https://ctrl.test/api/inbox/instagram/callback', async (url, options) => {
    visited.push(String(url)); assert.equal(options.redirect, 'manual');
    if (String(url).includes('api.instagram.com/oauth/')) { assert.ok(options.body instanceof FormData); return response({ data: [{ access_token: 'short' }] }); }
    if (String(url).includes('/access_token?')) return response({ access_token: 'long', expires_in: 5184000 });
    if (String(url).includes('/me?')) return response({ user_id: '123', username: 'studio' });
    return response({ data: [] });
  });
  assert.equal(rows[0].address, '@studio'); assert.equal(rows[0].access_token, 'long');
  assert.ok(visited.at(-1).includes('/123/conversations'));
  assert.ok(rows[0].expires_at > Date.now() + 50 * 86400000);
});
test('Facebook exchanges a long-lived user grant for the authorized Page tokens', async () => {
  process.env.FACEBOOK_APP_ID = 'fb-app'; process.env.FACEBOOK_APP_SECRET = 'fb-secret';
  const rows = await exchangeMetaCode('facebook', 'code', 'https://ctrl.test/api/inbox/facebook/callback', async url => {
    const u = new URL(url);
    if (u.pathname.endsWith('/oauth/access_token')) return response({ access_token: u.searchParams.has('fb_exchange_token') ? 'long-user' : 'short-user' });
    if (u.pathname.endsWith('/me/accounts')) return response({ data: [
      { id: '123', name: 'Studio', access_token: 'page-token', tasks: ['MESSAGING'] },
      { id: '456', name: 'Analytics only', access_token: 'no-messaging', tasks: ['ANALYZE'] },
    ] });
    return response({ data: [] });
  });
  assert.equal(rows.length, 1); assert.equal(rows[0].access_token, 'page-token'); assert.equal(rows[0].provider_id, '123');
});
test('Meta readers preserve unknown read status and verify conversation ownership', async () => {
  const ig = { provider: 'instagram', provider_id: '123' };
  const list = await metaList(ig, 'token', async () => response({ data: [{ id: 'thread', updated_time: '2026-12-09T10:00:00Z', participants: { data: [{ id: '123', username: 'owner' }, { id: '456', username: 'friend' }] } }] }));
  assert.equal(list[0].sender, 'friend'); assert.equal(list[0].unread, null);
  await assert.rejects(metaDetail(ig, 'token', 'thread', async () => response({ participants: { data: [{ id: '789' }] } })), /not found/);
  const detail = await metaDetail(ig, 'token', 'thread', async url => {
    const u = new URL(url), fields = u.searchParams.get('fields');
    if (fields === 'id,participants') return response({ participants: { data: [{ id: '123' }, { id: '456' }] } });
    if (fields.startsWith('messages.')) return response({ messages: { data: [{ id: 'message-one' }] } });
    return response({ from: { username: 'friend' }, message: '<script>plain text</script>', created_time: '2026-12-09T10:00:00Z' });
  });
  assert.equal(detail.body, 'friend\n<script>plain text</script>');
});
test('Instagram renewal job works without an open browser and excludes expired grants', async () => {
  const ig = { ...account, provider: 'instagram', provider_id: '123', expires_at: Date.now() + 86400000 };
  const db = database([ig, { ...ig, id: 'expired', expires_at: 1 }]);
  const result = await renewInboxConnections({ database: db, fetcher: async () => response({ access_token: 'renewed-ig', expires_in: 5184000 }) });
  assert.deepEqual(result, { renewed: 1, failed: 0 });
  assert.equal(db.rows[0].access_token, 'renewed-ig'); assert.equal(db.rows[1].access_token, account.access_token);
  await assert.rejects(refreshInstagram({ expires_at: 1 }), /expired/);
});
const smsCredentials = { accountSid: `AC${'a'.repeat(32)}`, apiKeySid: `SK${'b'.repeat(32)}`, apiKeySecret: 'test-api-secret-12345', phone: '+14155550123' };
test('Twilio validates credentials and number ownership before connecting', async () => {
  const row = await connectTwilio(smsCredentials, async (url, options) => {
    assert.equal(new URL(url).hostname, 'api.twilio.com'); assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.Authorization, `Basic ${Buffer.from(`${smsCredentials.apiKeySid}:${smsCredentials.apiKeySecret}`).toString('base64')}`);
    return response(String(url).includes('IncomingPhoneNumbers') ? { incoming_phone_numbers: [{ phone_number: smsCredentials.phone, capabilities: { sms: true } }] } : { messages: [] });
  });
  assert.equal(row.address, smsCredentials.phone);
  await assert.rejects(connectTwilio(smsCredentials, async () => response({ incoming_phone_numbers: [] })), /not an SMS-capable/);
  await assert.rejects(connectTwilio({ ...smsCredentials, accountSid: '../' }), /valid Twilio/);
});
test('Twilio lists both directions, deduplicates and rejects other-number detail reads', async () => {
  const a = { provider_id: `${smsCredentials.accountSid}:${smsCredentials.phone}`, access_token: smsCredentials.apiKeySid, refresh_token: smsCredentials.apiKeySecret };
  const inbound = { sid: `SM${'c'.repeat(32)}`, from: '+14155550124', to: smsCredentials.phone, body: 'Hello', date_sent: '2026-12-09T10:00:00Z' };
  const outgoing = { ...inbound, sid: `SM${'d'.repeat(32)}`, from: smsCredentials.phone, to: '+14155550124' };
  const list = await smsList(a, async () => response({ messages: [inbound, outgoing] }));
  assert.equal(list.length, 2); assert.equal(list[0].unread, null);
  assert.equal((await smsDetail(a, inbound.sid, async () => response(inbound))).body, 'Hello');
  await assert.rejects(smsDetail(a, inbound.sid, async () => response({ ...inbound, from: '+14155550125', to: '+14155550126' })), /not found/);
});
test('Twilio connection failure never stores credentials and oversized input is rejected', async () => {
  const db = database();
  const handler = createInboxHandler({ verify, database: db, fetcher: async () => new Response('', { status: 401 }) });
  const res = await handler(request('twilio/connect', { method: 'POST', headers: { authorization: 'Bearer session' }, body: JSON.stringify(smsCredentials) }));
  assert.notEqual(res.status, 200); assert.equal(db.rows.length, 0);
  const large = await handler(request('twilio/connect', { method: 'POST', headers: { authorization: 'Bearer session' }, body: 'x'.repeat(8193) }));
  assert.equal(large.status, 413);
});
test('messaging upstream failures do not echo provider tokens or secrets', async () => {
  await assert.rejects(messagingJson('https://provider.test', {}, async () => response({ error: { code: 190, message: 'SECRET_TOKEN' } })), error => /Reconnect/.test(error.message) && !error.message.includes('SECRET_TOKEN'));
});
test('migration keeps credentials inaccessible to browser roles', () => {
  const migration = readFileSync(new URL('../migrations/20261209-combined-inbox.sql', import.meta.url), 'utf8');
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all on table/);
  assert.ok(!/create policy/i.test(migration));
  assert.ok(readFileSync(new URL('../supabase-schema.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n').includes(migration.replace(/\r\n/g, '\n').trim()));
});
test('a refused Twilio key explains itself and never reads as an expired CTRLpanel session', async () => {
  const handler = createInboxHandler({ verify, database: database(), fetcher: async () => new Response('', { status: 401 }) });
  const res = await handler(request('twilio/connect', { method: 'POST', body: JSON.stringify(smsCredentials) }));
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /did not accept this key/); assert.ok(!JSON.stringify(body).includes(smsCredentials.apiKeySecret));
});
test('reconnecting a phone number is owner scoped and must match the saved number', async () => {
  const provider_id = `${smsCredentials.accountSid}:${smsCredentials.phone}`;
  const sms = { ...account, provider: 'twilio', provider_id, address: smsCredentials.phone };
  const db = database([sms, { ...sms, id: 'foreign', user_id: 'stranger' }]);
  const fetcher = async url => response(String(url).includes('IncomingPhoneNumbers')
    ? { incoming_phone_numbers: [{ phone_number: new URL(url).searchParams.get('PhoneNumber'), capabilities: { sms: true } }] } : { messages: [] });
  const handler = createInboxHandler({ verify, database: db, fetcher });
  const connect = body => handler(request('twilio/connect', { method: 'POST', body: JSON.stringify({ ...smsCredentials, ...body }) }));
  assert.equal((await connect({ account: 'foreign' })).status, 404);
  assert.equal((await connect({ account: 'one', phone: '+14155550199' })).status, 400);
  assert.equal(db.rows.length, 2); assert.equal(db.rows[0].access_token, 'private-access');
  assert.equal((await connect({ account: 'one' })).status, 200);
  assert.equal(db.rows.length, 2); assert.equal(db.rows[0].access_token, smsCredentials.apiKeySid);
  assert.equal(db.rows[1].access_token, 'private-access');
});
test('Instagram works when Meta omits or rejects participants', async () => {
  const ig = { provider: 'instagram', provider_id: '123', address: '@studio' };
  const own = { id: '123', username: 'studio' }, friend = { id: '456', username: 'friend' };
  const [row] = await metaList(ig, 'token', async () => response({ data: [{ id: 'thread', updated_time: '2026-12-09T10:00:00Z', messages: { data: [{ from: own, to: { data: [friend] }, message: 'See you then' }] } }] }));
  assert.equal(row.sender, 'friend'); assert.equal(row.preview, 'See you then');
  const rejected = () => new Response(JSON.stringify({ error: { code: 100 } }), { status: 400 });
  const basic = await metaList(ig, 'token', async url => new URL(url).searchParams.get('fields').includes('participants') ? rejected() : response({ data: [{ id: 'thread', updated_time: '2026-12-09T10:00:00Z' }] }));
  assert.equal(basic.length, 1);
  const read = people => metaDetail(ig, 'token', 'thread', async url => {
    const fields = new URL(url).searchParams.get('fields');
    if (fields === 'id,participants') return rejected();
    if (fields.startsWith('messages.')) return response({ messages: { data: people.map((_, i) => ({ id: String(i) })) } });
    return response({ ...people[Number(new URL(url).pathname.split('/').at(-1))], message: 'Hi', created_time: '2026-12-09T10:00:00Z' });
  });
  assert.match((await read([{ from: friend, to: { data: [own] } }, { from: own, to: { data: [friend] } }])).body, /friend\nHi/);
  await assert.rejects(read([{ from: friend, to: { data: [{ id: '789', username: 'other' }] } }]), /not found/);
  await assert.rejects(read([]), /not found/);
  await assert.rejects(metaList(ig, 'token', async () => new Response(JSON.stringify({ error: { code: 190 } }), { status: 400 })), error => error.code === 'reconnect_required');
});
test('HTML-only Gmail messages become readable text while plain text still wins', async () => {
  const encode = text => Buffer.from(text).toString('base64url');
  const html = '<head><style>p{color:red}</style></head><p>Hi&nbsp;Cam &amp; team</p><ul><li>One</li><li>Two</li></ul><script>alert(1)</script><a href="https://x.test">Pay&#8217;s due</a>';
  const read = payload => mailDetail({ provider: 'gmail' }, 'token', 'm1', async () => response({ payload, snippet: 'snippet' }));
  assert.equal((await read({ mimeType: 'text/html', body: { data: encode(html) } })).body, 'Hi Cam & team\n\n• One\n\n• Two\n\nPay’s due');
  assert.equal((await read({ parts: [{ mimeType: 'text/plain', body: { data: encode('Plain') } }, { mimeType: 'text/html', body: { data: encode(html) } }] })).body, 'Plain');
  assert.equal(htmlText('&#0;&#x110000;&bogus; ok'), '&bogus; ok');
});
test('a dedicated Gmail client is used only when complete', () => {
  const p = { client: 'GOOGLE_CLIENT_ID', secret: 'GOOGLE_CLIENT_SECRET', ownClient: 'INBOX_GOOGLE_CLIENT_ID', ownSecret: 'INBOX_GOOGLE_CLIENT_SECRET' };
  try {
    process.env.INBOX_GOOGLE_CLIENT_ID = 'mail-client';
    assert.deepEqual(providerClient(p), { id: 'test-client', secret: 'test-secret' });
    process.env.INBOX_GOOGLE_CLIENT_SECRET = 'mail-secret';
    assert.deepEqual(providerClient(p), { id: 'mail-client', secret: 'mail-secret' });
  } finally { delete process.env.INBOX_GOOGLE_CLIENT_ID; delete process.env.INBOX_GOOGLE_CLIENT_SECRET; }
});
test('Worker code avoids redirect: error, which Cloudflare refuses, and still rejects redirects', async () => {
  const dir = new URL('../backend/', import.meta.url);
  for (const file of readdirSync(dir, { recursive: true }).filter(name => name.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(new URL(file.replaceAll('\\', '/'), dir), 'utf8'), /redirect:\s*['"]error['"](?!\.)/, file);
  }
  const moved = async () => new Response(null, { status: 302, headers: { location: 'https://elsewhere.test' } });
  await assert.rejects(providerJson('https://api.test', 'token', {}, moved), error => error.code === 'provider_unavailable');
  await assert.rejects(messagingJson('https://api.test', {}, moved), error => error.code === 'provider_unavailable');
});
