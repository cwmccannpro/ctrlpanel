// ============================================================
// CTRLpanel — Google Calendar (multi-user OAuth + two-way CRUD)
//
// One app-level OAuth client (GOOGLE_CLIENT_ID/SECRET) authenticates every
// user; each user's tokens are stored per-account in Supabase (google_tokens)
// and only ever touched server-side with the service_role key. The browser
// never sees Google tokens.
//
// Implemented with plain REST `fetch` (no googleapis) so the exact same
// module runs in local Express dev AND the Cloudflare Worker in production.
// ============================================================
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const OAUTH_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const OAUTH_TOKEN = 'https://oauth2.googleapis.com/token';
const USERINFO = 'https://www.googleapis.com/oauth2/v2/userinfo';
const CAL_API = 'https://www.googleapis.com/calendar/v3';

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar';
const SCOPES = [CALENDAR_SCOPE, 'https://www.googleapis.com/auth/userinfo.email'].join(' ');
const hasWriteScope = (scope) => !scope || scope.split(/\s+/).includes(CALENDAR_SCOPE);
export const CALENDAR_CALLBACK = '/api/calendar/callback';
export const googleRedirectUri = () => {
  try {
    const uri = new URL(process.env.GOOGLE_REDIRECT_URI);
    if (uri.pathname === CALENDAR_CALLBACK && !uri.search && !uri.hash && !uri.username && !uri.password &&
      (uri.protocol === 'https:' || (uri.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(uri.hostname)))) return uri;
  } catch { /* missing or malformed */ }
  try {
    const frontend = new URL(process.env.FRONTEND_URL);
    if (frontend.protocol === 'https:') return new URL(CALENDAR_CALLBACK, frontend.origin);
  } catch { /* local development uses an explicitly registered redirect */ }
  return null;
};
const failure = (message, status) => Object.assign(new Error(message), { status });

// Lazily created so process.env is read at call time (Workers populate it on
// first request via the nodejs_compat flag).
let _admin = null;
let _anon = null;
function admin() {
  if (_admin) return _admin;
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) _admin = createClient(url, key, { auth: { persistSession: false } });
  return _admin;
}
function anon() {
  if (_anon) return _anon;
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (url && key) _anon = createClient(url, key, { auth: { persistSession: false } });
  return _anon;
}

export function backendReady() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && googleRedirectUri() && admin() && anon());
}

/* ---- Color mapping -------------------------------------------------------
   Google calendars come with arbitrary hex colors that clash with the app's
   dark theme. Remap every Google color to the nearest hue in the app's
   curated palette so calendars keep their identity but look at home. */
const PALETTE = ['#e11d48', '#f97316', '#f59e0b', '#10b981', '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899'];

function hsl(hex) {
  const s6 = String(hex || '').replace('#', '');
  if (s6.length !== 6) return null;
  const r = parseInt(s6.slice(0, 2), 16) / 255;
  const g = parseInt(s6.slice(2, 4), 16) / 255;
  const b = parseInt(s6.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h, s, l };
}

export function mapCalendarColor(googleHex) {
  const c = hsl(googleHex);
  if (!c) return '#3b82f6';
  if (c.s < 0.12) return '#8a7070';
  let best = PALETTE[0];
  let bestD = Infinity;
  for (const p of PALETTE) {
    const ph = hsl(p).h;
    const d = Math.min(Math.abs(c.h - ph), 360 - Math.abs(c.h - ph));
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

const GOOGLE_EVENT_COLORS = {
  1: '#7986cb', 2: '#33b679', 3: '#8e24aa', 4: '#e67c73', 5: '#f6bf26',
  6: '#f4511e', 7: '#039be5', 8: '#616161', 9: '#3f51b5', 10: '#0b8043', 11: '#d50000',
};
const COLOR_BY_ID = Object.fromEntries(
  Object.entries(GOOGLE_EVENT_COLORS).map(([id, hex]) => [id, mapCalendarColor(hex)])
);
const ID_BY_COLOR = { '#e11d48': '11', '#f97316': '6', '#f59e0b': '5', '#10b981': '10', '#14b8a6': '7', '#3b82f6': '9', '#8b5cf6': '3', '#ec4899': '4' };

/* ---- Stateless signed OAuth state (carries the user id round-trip) ---- */
const sign = (body) => createHmac('sha256', process.env.GOOGLE_CLIENT_SECRET).update(body).digest();
export function signState(userId) {
  const body = `${userId}.${Date.now() + 10 * 60 * 1000}.${randomBytes(24).toString('base64url')}`;
  const sig = sign(body).toString('base64url');
  return Buffer.from(`${body}.${sig}`).toString('base64url');
}
export function verifyState(state) {
  const [userId, exp, nonce, sig] = Buffer.from(String(state), 'base64url').toString().split('.');
  const received = Buffer.from(sig || '', 'base64url');
  const expect = sign(`${userId}.${exp}.${nonce}`);
  if (received.length !== expect.length || !timingSafeEqual(received, expect) || !(Number(exp) > Date.now())) {
    throw new Error('This Google sign-in attempt expired. Please connect again.');
  }
  return userId;
}

export function authUrl(state) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri().href,
    response_type: 'code',
    scope: SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return `${OAUTH_AUTH}?${q.toString()}`;
}

/* ---- Supabase auth: token → user ---- */
export async function verifyUserToken(token) {
  if (!token || !anon()) return null;
  const { data, error } = await anon().auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}
// Express-shaped convenience (Bearer header or ?token=)
export async function verifyUser(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : req.query.token || '';
  return verifyUserToken(token);
}

/* ---- Token storage + refresh ---- */
async function saveTokens(userId, tokens, { email, refreshing } = {}) {
  const row = { user_id: userId, updated_at: new Date().toISOString() };
  if (tokens.access_token) row.access_token = tokens.access_token;
  if (tokens.refresh_token) row.refresh_token = tokens.refresh_token; // absent on refresh — keep existing
  if (tokens.scope) row.scope = tokens.scope;
  if (tokens.token_type) row.token_type = tokens.token_type;
  if (tokens.expires_in) row.expiry_date = Date.now() + Number(tokens.expires_in) * 1000;
  if (tokens.expiry_date) row.expiry_date = tokens.expiry_date;
  if (email !== undefined) row.google_email = email;
  const table = admin().from('google_tokens');
  const { error } = refreshing
    ? await table.update(row).eq('user_id', userId).eq('refresh_token', refreshing)
    : await table.upsert(row, { onConflict: 'user_id' });
  if (error) throw failure('Google Calendar connection storage is unavailable.', 503);
}

async function tokenRow(userId) {
  const { data, error } = await admin().from('google_tokens').select('*').eq('user_id', userId).maybeSingle();
  if (error) throw failure('Google Calendar connection storage is unavailable.', 503);
  return data || null;
}

async function refreshAccessToken(userId, refreshToken) {
  const res = await fetch(OAUTH_TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) {
    if ((await res.json().catch(() => ({}))).error === 'invalid_grant') return null;
    throw failure('Google Calendar could not refresh access. Try again shortly.', 502);
  }
  const tokens = await res.json();
  await saveTokens(userId, tokens, { refreshing: refreshToken });
  return tokens.access_token;
}

// Valid access token for the user, refreshing if expired. Null → not connected.
async function getAccessToken(userId, force = false) {
  const row = await tokenRow(userId);
  if (!row?.refresh_token) return null;
  const fresh = !force && row.access_token && Number(row.expiry_date || 0) - Date.now() > 60000;
  if (fresh) return row.access_token;
  return refreshAccessToken(userId, row.refresh_token);
}

// Share the token and any forced refresh across the calendar reads in one request.
function googleApi(userId) {
  const access = getAccessToken(userId);
  let refreshed;
  return async (url, init = {}) => {
    const call = (token) => {
      if (!token) throw failure('Reconnect Google Calendar to restore access.', 422);
      return fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
    };
    let res = await call(await (refreshed || access));
    if (res.status === 401) res = await call(await (refreshed ||= getAccessToken(userId, true)));
    if (res.status === 401) throw failure('Reconnect Google Calendar to restore access.', 422);
    if (res.status === 412) throw failure('This event changed in Google Calendar. Refresh and reopen it.', 409);
    if (res.status === 404 || res.status === 410) throw failure('This calendar or event is no longer available.', 404);
    if (res.status === 403) throw failure('Google Calendar denied access. Check your calendar permissions and try again.', 403);
    if (!res.ok) throw failure('Google Calendar could not complete the request.', 502);
    return res.status === 204 ? null : res.json();
  };
}

/* ---- OAuth flow ---- */
export async function exchangeCode(userId, code) {
  const res = await fetch(OAUTH_TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
      redirect_uri: googleRedirectUri().href,
    }),
  });
  if (!res.ok) throw new Error('Google could not complete sign-in. Please connect again.');
  const tokens = await res.json();
  if (!tokens.access_token || !tokens.refresh_token) throw new Error('Google did not grant offline access. Please connect again.');
  if (!tokens.scope || !hasWriteScope(tokens.scope)) throw new Error('Approve read and write access to Google Calendar when connecting.');
  const calendars = await fetch(`${CAL_API}/users/me/calendarList?maxResults=1`, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!calendars.ok) throw new Error('Google Calendar could not be accessed. Check that the Calendar API is enabled for CTRLpanel.');

  let email = null;
  try {
    const me = await fetch(USERINFO, { headers: { Authorization: `Bearer ${tokens.access_token}` } });
    if (me.ok) email = (await me.json()).email;
  } catch { /* email optional */ }

  await saveTokens(userId, tokens, { email });
  return email;
}

export async function getStatus(userId) {
  if (!admin()) return { connected: false };
  const row = await tokenRow(userId);
  return { connected: Boolean(row?.refresh_token), writable: Boolean(row?.refresh_token) && hasWriteScope(row?.scope), email: row?.google_email || null };
}

export async function disconnect(userId) {
  // Keep separate Google integrations using the same OAuth client connected.
  const { error } = await admin().from('google_tokens').delete().eq('user_id', userId);
  if (error) throw failure('Could not disconnect Google Calendar. Please try again.', 503);
}

/* ---- Calendars + events ---- */
function mapEvent(e, ctx = {}) {
  return {
    id: e.id,
    uid: e.iCalUID,
    source: 'google',
    cal_id: ctx.calId || 'primary',
    title: e.summary || '(no title)',
    starts_at: e.start?.dateTime || e.start?.date,
    ends_at: e.end?.dateTime || e.end?.date,
    all_day: !e.start?.dateTime,
    calendar: ctx.calName || 'Google',
    color: (e.colorId && COLOR_BY_ID[e.colorId]) || ctx.calColor || '#3b82f6',
    html_link: e.htmlLink,
    notes: e.description,
    location: e.location,
    start_zone: e.start?.timeZone,
    end_zone: e.end?.timeZone,
    etag: e.etag,
    recurring: Boolean(e.recurringEventId),
    editable: Boolean(ctx.writable) && !e.locked && (!e.eventType || e.eventType === 'default'),
  };
}

async function readCalendars(api) {
  const items = [];
  const query = new URLSearchParams({ maxResults: '250', minAccessRole: 'reader' });
  do {
    const data = await api(`${CAL_API}/users/me/calendarList?${query}`);
    items.push(...(data.items || []));
    if (!data.nextPageToken) break;
    query.set('pageToken', data.nextPageToken);
  } while (true);
  const calendars = items.map((c) => ({
    id: c.id,
    name: c.summaryOverride || c.summary || c.id,
    color: mapCalendarColor(c.backgroundColor),
    primary: !!c.primary,
    writable: c.accessRole === 'owner' || c.accessRole === 'writer',
  }));
  calendars.sort((a, b) => (b.primary - a.primary) || (b.writable - a.writable) || a.name.localeCompare(b.name));
  return calendars;
}

export async function listCalendars(userId) {
  return { connected: true, calendars: await readCalendars(googleApi(userId)) };
}

async function fetchCalendarEvents(api, calendarId, timeMin, timeMax) {
  const items = [];
  const q = new URLSearchParams({ timeMin, timeMax, singleEvents: 'true', orderBy: 'startTime', maxResults: '2500' });
  do {
    const data = await api(`${CAL_API}/calendars/${encodeURIComponent(calendarId)}/events?${q}`);
    items.push(...(data.items || []));
    if (!data.nextPageToken) break;
    q.set('pageToken', data.nextPageToken);
  } while (true);
  return items;
}

// Events across ALL of the user's calendars, tagged with name + mapped color.
export async function listEvents(userId, { timeMin, timeMax } = {}) {
  const tMin = timeMin || new Date(Date.now() - 365 * 86400000).toISOString();
  const tMax = timeMax || new Date(Date.now() + 730 * 86400000).toISOString();
  if (!(Date.parse(tMin) < Date.parse(tMax))) throw failure('Choose a valid calendar date range.', 400);
  const api = googleApi(userId);
  const calendars = await readCalendars(api);
  const events = [];
  const errors = [];
  // Bound concurrency when an account has many subscribed calendars.
  for (let i = 0; i < calendars.length; i += 6) {
    const batch = calendars.slice(i, i + 6);
    const results = await Promise.allSettled(batch.map(async (c) => {
      const items = await fetchCalendarEvents(api, c.id, tMin, tMax);
      const ctx = { calId: c.id, calName: c.name, calColor: c.color, writable: c.writable };
      return items.filter((e) => e.start && e.status !== 'cancelled').map((e) => mapEvent(e, ctx));
    }));
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') events.push(...result.value);
      else errors.push({ calendar: batch[index].name, error: result.reason.message });
    });
    const expired = results.find((r) => r.status === 'rejected' && r.reason.status === 422);
    if (expired) throw expired.reason;
  }
  return { connected: true, events: events.sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at)), errors };
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
function eventTime(value, allDay, timeZone) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw failure('Choose a valid event date and time.', 400);
  if (allDay) {
    if (!DATE_ONLY.test(value) || new Date(value).toISOString().slice(0, 10) !== value) throw failure('Choose a valid all-day date.', 400);
    return { date: value };
  }
  return { dateTime: new Date(value).toISOString(), ...(timeZone ? { timeZone } : {}) };
}

// Partial patch — only send the fields provided (safe for title-only edits).
function patchBody({ title, starts_at, ends_at, all_day, location, notes, color, start_zone, end_zone }) {
  const b = {};
  if (title != null) b.summary = title;
  if (location != null) b.location = location;
  if (notes != null) b.description = notes;
  if (starts_at != null) b.start = eventTime(starts_at, all_day ?? DATE_ONLY.test(starts_at), start_zone);
  if (ends_at != null) b.end = eventTime(ends_at, all_day ?? DATE_ONLY.test(ends_at), end_zone);
  if (b.start && b.end && !(Date.parse(ends_at) > Date.parse(starts_at))) throw failure('The event must end after it starts.', 400);
  if (Object.hasOwn(ID_BY_COLOR, color)) b.colorId = ID_BY_COLOR[color];
  return b;
}

const jsonInit = (method, body, etag) => ({
  method,
  headers: { 'Content-Type': 'application/json', ...(etag ? { 'If-Match': etag } : {}) },
  body: JSON.stringify(body),
});

export async function createEvent(userId, ev, calendarId = 'primary') {
  if (!ev.starts_at || typeof ev.title !== 'string' || !ev.title.trim()) throw failure('Give the event a title and a start date.', 400);
  const start = eventTime(ev.starts_at, ev.all_day ?? DATE_ONLY.test(ev.starts_at));
  const ends_at = ev.ends_at ?? (start.date
    ? new Date(Date.parse(start.date) + 86400000).toISOString().slice(0, 10)
    : new Date(Date.parse(start.dateTime) + 3600000).toISOString());
  const body = patchBody({ ...ev, ends_at });
  const data = await googleApi(userId)(`${CAL_API}/calendars/${encodeURIComponent(calendarId)}/events`, jsonInit('POST', body));
  return mapEvent(data, { calId: calendarId, writable: true });
}

export async function updateEvent(userId, id, ev, calendarId = 'primary') {
  const data = await googleApi(userId)(
    `${CAL_API}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(id)}?conferenceDataVersion=1&supportsAttachments=true`,
    jsonInit('PATCH', patchBody(ev), ev.etag)
  );
  return mapEvent(data, { calId: calendarId, writable: true });
}

export async function deleteEvent(userId, id, calendarId = 'primary', etag) {
  await googleApi(userId)(`${CAL_API}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(id)}`, {
    method: 'DELETE', headers: etag ? { 'If-Match': etag } : {},
  });
  return { ok: true };
}
