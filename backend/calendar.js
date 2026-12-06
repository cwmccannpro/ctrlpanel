import {
  CALENDAR_CALLBACK, authUrl, backendReady, createEvent, deleteEvent, disconnect, exchangeCode,
  getStatus, googleRedirectUri, listCalendars, listEvents, signState, updateEvent, verifyState, verifyUserToken,
} from './google.js';

const root = '/api/calendar';
const stateCookie = 'ctrlpanel_calendar_oauth';
const cookie = (state, secure) => `${stateCookie}=${state}; Path=${CALENDAR_CALLBACK}; HttpOnly; SameSite=Lax; Max-Age=${state ? 600 : 0}${secure ? '; Secure' : ''}`;
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
});

async function callback(request, url, frontend) {
  const back = new URL('/calendar', frontend);
  const state = url.searchParams.get('state');
  try {
    const saved = (request.headers.get('cookie') || '').split(';').map((v) => v.trim())
      .find((v) => v.startsWith(`${stateCookie}=`))?.slice(stateCookie.length + 1);
    if (!state || state !== saved || !backendReady()) throw new Error('This Google sign-in attempt expired or was opened in another browser. Please connect again.');
    if (!url.searchParams.get('code') || url.searchParams.has('error')) throw new Error('Google sign-in was cancelled or denied. Please connect again.');
    await exchangeCode(verifyState(state), url.searchParams.get('code'));
    back.searchParams.set('google', 'connected');
  } catch (e) {
    back.searchParams.set('google', 'error');
    back.searchParams.set('message', e.message || 'Could not connect Google Calendar.');
  }
  return new Response(null, {
    status: 302,
    headers: { Location: back.toString(), 'Cache-Control': 'no-store', 'Set-Cookie': cookie('', googleRedirectUri()?.protocol === 'https:') },
  });
}

async function eventBody(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Object.assign(new Error('Invalid event data.'), { status: 400 });
  return body;
}

export async function handleCalendarRequest(request, { verify = verifyUserToken, frontend } = {}) {
  const url = new URL(request.url);
  const method = request.method;
  const { pathname } = url;
  if (pathname === CALENDAR_CALLBACK && method === 'GET') return callback(request, url, frontend || process.env.FRONTEND_URL || url.origin);

  try {
    const ready = backendReady();
    const authorization = request.headers.get('authorization') || '';
    const user = authorization.startsWith('Bearer ') ? await verify(authorization.slice(7)) : null;
    // Keep the public setup status available without exposing any account data.
    if (pathname === `${root}/status` && method === 'GET') {
      return json({ ...(user && ready ? await getStatus(user.id) : { connected: false, writable: false }), ready });
    }
    if (!user) return json({ error: 'Not authenticated' }, 401);
    if (!ready) return json({ error: 'Google Calendar is not configured on the server.' }, 503);
    if (pathname === `${root}/connect` && method === 'POST') {
      const redirect = googleRedirectUri();
      if (redirect.hostname !== url.hostname) return json({ error: 'Open CTRLpanel on the hostname registered for its Google Calendar callback.' }, 400);
      // A successful state exchange will also need working per-user token storage.
      await getStatus(user.id);
      const state = signState(user.id);
      return json({ url: authUrl(state) }, 200, { 'Set-Cookie': cookie(state, redirect.protocol === 'https:') });
    }
    if (pathname === `${root}/disconnect` && method === 'POST') {
      await disconnect(user.id);
      return json({ ok: true });
    }
    if (pathname === `${root}/calendars` && method === 'GET') return json(await listCalendars(user.id));
    if (pathname === `${root}/events` && method === 'GET') return json(await listEvents(user.id, Object.fromEntries(url.searchParams)));
    if (pathname === `${root}/events` && method === 'POST') {
      const body = await eventBody(request);
      return json(await createEvent(user.id, body, body.cal_id || 'primary'));
    }
    const match = pathname.match(/^\/api\/calendar\/events\/([^/]+)$/);
    if (match && method === 'PATCH') {
      const body = await eventBody(request);
      return json(await updateEvent(user.id, decodeURIComponent(match[1]), body, url.searchParams.get('calendarId') || body.cal_id || 'primary'));
    }
    if (match && method === 'DELETE') {
      return json(await deleteEvent(user.id, decodeURIComponent(match[1]), url.searchParams.get('calendarId') || 'primary', request.headers.get('if-match')));
    }
    return json({ error: 'Not found' }, 404);
  } catch (e) {
    return json({ error: e.status ? e.message : 'Google Calendar request failed.' }, e.status || 502);
  }
}
