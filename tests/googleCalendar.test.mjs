import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { canEditEvent, draftFromEvent, eventFromDraft, googleEventPatch, mergeCalendarSources, writableCalendarProviders } from '../src/lib/calendarEdit.js';

const origin = 'https://ctrl.test';
const root = `${origin}/api/calendar`;
const scope = 'https://www.googleapis.com/auth/calendar';
Object.assign(process.env, {
  FRONTEND_URL: origin,
  GOOGLE_CLIENT_ID: 'calendar-client',
  GOOGLE_CLIENT_SECRET: 'calendar-secret',
  GOOGLE_REDIRECT_URI: `${root}/callback`,
  SUPABASE_URL: 'https://supabase.test',
  SUPABASE_ANON_KEY: 'test-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service',
});

const json = (data, status = 200) => Response.json(data, { status });
const realFetch = globalThis.fetch;
const secondary = 'calendar@example.test';
let row, tokenScope, writes, conflict, calendarApiAvailable;
const makeEvent = (extra = {}) => ({
  id: 'event-1', iCalUID: 'same-event', summary: 'Planning', start: { date: '2026-12-04' },
  end: { date: '2026-12-06' }, etag: '"event-v1"', ...extra,
});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input);
  const method = init.method || 'GET';
  if (url.hostname === 'supabase.test') {
    if (url.pathname === '/auth/v1/user') {
      return new Headers(init.headers).get('authorization') === 'Bearer session' ? json({ id: 'owner' }) : json({}, 401);
    }
    assert.equal(url.pathname, '/rest/v1/google_tokens');
    if (method === 'POST') {
      row = JSON.parse(init.body);
      assert.equal(row.user_id, 'owner');
      return new Response(null, { status: 201 });
    }
    assert.equal(url.searchParams.get('user_id'), 'eq.owner');
    if (method === 'DELETE') {
      row = null;
      return new Response(null, { status: 204 });
    }
    return json(row ? [row] : []);
  }
  if (url.hostname === 'oauth2.googleapis.com') return json({
    access_token: 'access-token', refresh_token: 'refresh-token', expires_in: 3600, scope: tokenScope,
  });
  if (url.pathname === '/oauth2/v2/userinfo') return json({ email: 'owner@example.test' });
  assert.equal(url.hostname, 'www.googleapis.com');
  assert.equal(init.headers.Authorization, 'Bearer access-token');
  if (url.pathname.endsWith('/calendarList')) {
    if (!calendarApiAvailable) return json({}, 403);
    const next = url.searchParams.get('pageToken');
    return next ? json({ items: [{ id: 'holidays', summary: 'Holidays', accessRole: 'reader' }] })
      : json({ items: [{ id: secondary, summary: 'Team', accessRole: 'writer' }], nextPageToken: 'next' });
  }
  if (method === 'GET') {
    assert.equal(url.searchParams.get('singleEvents'), 'true');
    const next = url.searchParams.get('pageToken');
    if (url.pathname.includes('holidays')) return json({ items: [makeEvent({ id: 'holiday' })] });
    return next ? json({ items: [makeEvent({ id: 'occurrence', recurringEventId: 'series' })] })
      : json({ items: [makeEvent({ description: 'Agenda', location: 'Office' })], nextPageToken: 'next' });
  }
  assert.ok(url.pathname.includes(encodeURIComponent(secondary)));
  writes.push({ method, path: url.pathname, body: init.body && JSON.parse(init.body), etag: init.headers['If-Match'] });
  if (conflict) return json({}, 412);
  return method === 'DELETE' ? new Response(null, { status: 204 }) : json(makeEvent(JSON.parse(init.body)));
};
const worker = (await import('../worker/index.js')).default;
beforeEach(() => {
  row = null;
  tokenScope = scope;
  writes = [];
  conflict = false;
  calendarApiAvailable = true;
});
after(() => { globalThis.fetch = realFetch; });

const call = (path, { method = 'GET', auth = true, cookie, body, etag } = {}) => worker.fetch(new Request(`${root}${path}`, {
  method,
  headers: { ...(auth ? { Authorization: 'Bearer session' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(etag ? { 'If-Match': etag } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
}), {}, {});
const connect = async () => {
  const start = await call('/connect', { method: 'POST' });
  assert.equal(start.status, 200);
  const authorize = new URL((await start.json()).url);
  const cookie = start.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly; SameSite=Lax; Max-Age=600; Secure/);
  assert.equal(authorize.searchParams.get('access_type'), 'offline');
  assert.ok(authorize.searchParams.get('scope').split(' ').includes(scope));
  assert.equal(authorize.toString().includes('session'), false);
  return { cookie: cookie.split(';')[0], path: `/callback?code=google-code&state=${authorize.searchParams.get('state')}` };
};

test('connecting needs a bearer session, the initiating browser, and write consent with a working Calendar API', async () => {
  assert.equal((await call('/connect?token=session', { auth: false, method: 'POST' })).status, 401);
  const { cookie, path } = await connect();
  const finish = (browserCookie) => call(path, { auth: false, cookie: browserCookie });
  assert.match((await finish()).headers.get('location'), /google=error/);
  tokenScope = `${scope}.readonly`;
  assert.match((await finish(cookie)).headers.get('location'), /google=error/);
  tokenScope = scope;
  calendarApiAvailable = false;
  assert.match((await finish(cookie)).headers.get('location'), /google=error/);
  assert.equal(row, null);
  calendarApiAvailable = true;
  const success = await finish(cookie);
  assert.equal(success.headers.get('location'), `${origin}/calendar?google=connected`);
  assert.match(success.headers.get('set-cookie'), /Max-Age=0/);
  assert.deepEqual(await (await call('/status')).json(), { ready: true, connected: true, writable: true, email: 'owner@example.test' });
  assert.equal((await call('/disconnect', { method: 'POST' })).status, 200);
  assert.equal(row, null);
});

test('the Worker can use the production frontend callback when a legacy redirect is invalid', async () => {
  const registered = process.env.GOOGLE_REDIRECT_URI;
  process.env.GOOGLE_REDIRECT_URI = `${origin}/api/obsolete/callback`;
  try {
    const response = await call('/connect', { method: 'POST' });
    assert.equal(response.status, 200);
    const authorize = new URL((await response.json()).url);
    assert.equal(authorize.searchParams.get('redirect_uri'), registered);
  } finally {
    process.env.GOOGLE_REDIRECT_URI = registered;
  }
});

test('Google events on secondary calendars round-trip, including all-day events and single occurrences', async () => {
  row = { user_id: 'owner', access_token: 'access-token', refresh_token: 'refresh-token', expiry_date: Date.now() + 3600000, scope };
  const { events } = await (await call('/events')).json();
  const event = events.find((e) => e.id === 'event-1');
  assert.deepEqual([event.cal_id, event.location, event.notes], [secondary, 'Office', 'Agenda']);
  assert.equal(canEditEvent(event), true);
  assert.equal(canEditEvent(events.find((e) => e.id === 'holiday')), false);
  assert.equal(events.find((e) => e.id === 'occurrence').recurring, true);

  const draft = { ...draftFromEvent(event), title: 'Revised', notes: '' };
  const body = eventFromDraft(draft);
  await call('/events', { method: 'POST', body: { ...body, cal_id: secondary } });
  assert.deepEqual(writes[0].body, { summary: 'Revised', location: 'Office', description: '', start: { date: '2026-12-04' }, end: { date: '2026-12-06' } });

  const path = `/events/occurrence?calendarId=${encodeURIComponent(secondary)}`;
  const patch = googleEventPatch(event, draft, body);
  await call(path, { method: 'PATCH', body: { ...patch, etag: event.etag } });
  assert.deepEqual(writes[1].body, { summary: 'Revised', description: '' });
  assert.equal(writes[1].etag, event.etag);
  conflict = true;
  assert.equal((await call(path, { method: 'DELETE', etag: event.etag })).status, 409);
  conflict = false;
  assert.equal((await call(path, { method: 'DELETE', etag: event.etag })).status, 200);
  assert.equal(writes.at(-1).etag, event.etag);
});

test('a connected Google account can coexist with iCloud and feed copies match by instant', () => {
  const base = [{ source: 'google', uid: 'event', starts_at: '2026-12-05T10:00:00-05:00' }];
  const feeds = [{ uid: 'event', starts_at: '2026-12-05T15:00:00Z' }];
  assert.deepEqual(mergeCalendarSources({ base, feeds }), base);
  assert.deepEqual(writableCalendarProviders({ connected: true, ready: true, writable: true }, { connected: true }), ['google', 'icloud']);
});
