// ============================================================
// CTRLpanel — fetch helpers for the Express backend (/api/*)
// In dev, Vite proxies /api → http://localhost:3001 (see vite.config.js).
// ============================================================
import { supabase } from './supabase.js';

const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`API ${res.status}: ${text}`);
  }
  return res.json();
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
};

/**
 * Stream a Master Controller chat turn from the backend.
 * The backend forwards Claude's stream as newline-delimited JSON events:
 *   { type: 'text', text }            — incremental assistant text
 *   { type: 'tool_use', name, input } — a tool the frontend should execute
 *   { type: 'done' }                  — turn finished
 *   { type: 'error', message }        — failure
 *
 * onEvent(event) is called for each parsed event.
 */
export async function streamChat({ messages, context, apiKey }, onEvent, signal) {
  const res = await fetch(`${BASE}/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ messages, context, apiKey }),
    signal,
  });

  if (!res.ok || !res.body) {
    // The server explains limits and sign-in problems as { error }.
    const body = await res.json().catch(() => null);
    onEvent({ type: 'error', message: body?.error || `API ${res.status}` });
    return;
  }
  await readNdjson(res, onEvent);
}

// Parse a newline-delimited JSON response body, calling onEvent per line.
async function readNdjson(res, onEvent) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        onEvent(JSON.parse(trimmed));
      } catch {
        /* ignore partial / malformed lines */
      }
    }
  }
  if (buffer.trim()) {
    try {
      onEvent(JSON.parse(buffer.trim()));
    } catch {
      /* ignore */
    }
  }
}

// Convenience wrappers for backend routes used across pages.
export const finance = {
  prices: (tickers) => api.get(`/finance/prices?tickers=${encodeURIComponent(tickers.join(','))}`),
  // One symbol's historical chart series (for a holding's detail view).
  history: (ticker, scale) => api.get(`/finance/history?ticker=${encodeURIComponent(ticker)}&scale=${encodeURIComponent(scale)}`),
  // The portfolio's real value over time, reconstructed from holdings' history.
  portfolioHistory: (holdings, scale) => api.post('/finance/portfolio-history', { holdings, scale }),
};

// Session-authenticated requests. The backend verifies the Supabase access
// token to know which private workspace is making the request.
async function authRequest(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()), ...(options.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    // `code` / `status` let callers tell "sheet not shared" from "API down" without parsing text.
    const err = new Error(body?.error || `API ${res.status}`);
    err.code = body?.code;
    err.status = res.status;
    if (body?.setup) err.setup = body.setup;
    throw err;
  }
  return body;
}

export const authApi = {
  get: (path, options) => authRequest(path, options),
  post: (path, body, options) => authRequest(path, { ...options, method: 'POST', body: JSON.stringify(body || {}) }),
  del: (path) => authRequest(path, { method: 'DELETE' }),
};

export const financeSheets = {
  status: () => authApi.get('/finance/sheets/status'),
  workbook: () => authApi.get('/finance/sheets/workbook'),
  connect: (spreadsheetId) => authApi.post('/finance/sheets/connect', { spreadsheetId }),
  disconnect: () => authApi.post('/finance/sheets/disconnect'),
  save: (record) => authApi.post('/finance/sheets/record', record),
  snapshot: (date) => authApi.post('/finance/sheets/snapshot', { date }),
};

// Google Calendar — authenticated with the current Supabase session so the
// backend knows which user's calendar to act on.
async function authHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
async function gfetch(path, options = {}) {
  return authRequest(`/calendar${path}`, options);
}

async function openSocialSignIn(platform) {
  // Open synchronously while the browser still has the click's user activation.
  const tab = window.open('about:blank', '_blank');
  if (!tab) throw new Error('Allow pop-ups for CTRLpanel, then try signing in again.');
  try {
    tab.opener = null;
    tab.document.title = 'Opening sign-in';
    tab.document.body.textContent = 'Opening sign-in…';
    const { url } = await authApi.post(`/${platform}/connect`);
    if (!tab.closed) tab.location.replace(url);
  } catch (error) {
    tab.close();
    throw error;
  }
}

// YouTube analytics — per-user OAuth managed server-side (tokens never reach
// the browser). Channel metadata + analytics come back through these calls.
export const youtube = {
  status: () => authApi.get('/youtube/status'),
  connect: () => openSocialSignIn('youtube'),
  analytics: (id, range) => authApi.get(`/youtube/analytics?id=${encodeURIComponent(id)}&range=${encodeURIComponent(range)}`),
  rename: (id, label) => authApi.post('/youtube/rename', { id, label }),
  disconnect: (id) => authApi.post('/youtube/disconnect', { id }),
};

// Instagram analytics — same shape as `youtube`: OAuth and the 60-day token
// live server-side; the browser only sees account metadata + analytics.
export const instagram = {
  status: () => authApi.get('/instagram/status'),
  connect: () => openSocialSignIn('instagram'),
  analytics: (id, range) => authApi.get(`/instagram/analytics?id=${encodeURIComponent(id)}&range=${encodeURIComponent(range)}`),
  rename: (id, label) => authApi.post('/instagram/rename', { id, label }),
  disconnect: (id) => authApi.post('/instagram/disconnect', { id }),
};

export const x = {
  status: () => authApi.get('/x/status'),
  connect: () => openSocialSignIn('x'),
  analytics: (id, range) => authApi.get(`/x/analytics?id=${encodeURIComponent(id)}&range=${encodeURIComponent(range)}`),
  rename: (id, label) => authApi.post('/x/rename', { id, label }),
  disconnect: id => authApi.post('/x/disconnect', { id }),
};
export const tiktok = {
  status: () => authApi.get('/tiktok/status'),
  connect: () => openSocialSignIn('tiktok'),
  analytics: (id, range) => authApi.get(`/tiktok/analytics?id=${encodeURIComponent(id)}&range=${encodeURIComponent(range)}`),
  rename: (id, label) => authApi.post('/tiktok/rename', { id, label }),
  disconnect: id => authApi.post('/tiktok/disconnect', { id }),
};
export const socialApi = { youtube, instagram, x, tiktok };

// Google Sheets-backed CRM. The server authenticates with a service account,
// so there's no user OAuth — the user shares their spreadsheet with the
// service account address that /status returns.
export const sheets = {
  status: () => authApi.get('/sheets/status'),
  check: () => authApi.get('/sheets/check'),
  meta: (id) => authApi.get(`/sheets/meta?id=${encodeURIComponent(id)}`),
  values: (id, sheet) => authApi.get(`/sheets/values?id=${encodeURIComponent(id)}&sheet=${encodeURIComponent(sheet)}`),
  setCell: (id, sheet, row, col, value) => authApi.post('/sheets/cell', { id, sheet, row, col, value }),
  callOutcome: (id, sheet, row, version, outcome) => authApi.post('/sheets/call-outcome', { id, sheet, row, version, outcome }),
  append: (id, sheet, values) => authApi.post('/sheets/append', { id, sheet, values }),
  deleteRows: (id, sheetId, rows) => authApi.post('/sheets/delete-rows', { id, sheetId, rows }),
};

// AI helpers other than the streaming chat. Signed-in only; the server limits
// spend on its own Anthropic key per user (calls with the user's own key aren't counted).
export const aiApi = {
  usage: () => authApi.get('/ai/usage'),
  workspaceReview: (options) => authApi.get('/ai/workspace-review', options),
  refreshWorkspaceReview: () => authApi.post('/ai/workspace-review'),
  supplementAnalyze: (supplements, apiKey) => authApi.post('/ai/supplement-analyze', { supplements, apiKey }),
  interactionCheck: (a, b, apiKey) => authApi.post('/ai/interaction-check', { a, b, apiKey }),
};

// Read-only .ics feeds (iCloud public calendars etc.). The backend fetches and
// parses them; `feeds` is the user's saved list, `tz` resolves floating times.
export const ical = {
  events: (feeds, { timeMin, timeMax } = {}) =>
    authApi.post('/ical/events', {
      feeds: feeds.map(({ id, label, url, color }) => ({ id, label, url, color })),
      timeMin,
      timeMax,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
};

// iCloud Calendar, read + write over CalDAV (backend/caldav.js). The Apple ID
// and app-specific password go to the server once, on connect, and are stored
// encrypted there; the browser only ever sees events and calendar names.
let icloudCalendars = null; // { at, list } — new-event pickers open often
export const icloud = {
  status: () => authApi.get('/caldav/status'),
  connect: async (username, password) => {
    icloudCalendars = null;
    return authApi.post('/caldav/connect', { username, password });
  },
  disconnect: async () => {
    icloudCalendars = null;
    return authApi.post('/caldav/disconnect');
  },
  calendars: async ({ fresh = false } = {}) => {
    if (!fresh && icloudCalendars && Date.now() - icloudCalendars.at < 5 * 60000) return icloudCalendars.list;
    const { calendars } = await authApi.post('/caldav/calendars');
    icloudCalendars = { at: Date.now(), list: calendars || [] };
    return icloudCalendars.list;
  },
  list: async ({ timeMin, timeMax } = {}) => {
    const res = await authApi.post('/caldav/list', { timeMin, timeMax, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    if (res.calendars) icloudCalendars = { at: Date.now(), list: res.calendars };
    return res;
  },
  create: (event) => authApi.post('/caldav/create', { event }),
  update: (event) => authApi.post('/caldav/update', { event }),
  remove: ({ href, etag }) => authApi.post('/caldav/delete', { href, etag }),
};

export const gcal = {
  status: () => gfetch('/status'),
  connect: async () => {
    const { url } = await gfetch('/connect', { method: 'POST' });
    window.location.assign(url);
  },
  disconnect: () => gfetch('/disconnect', { method: 'POST' }),
  calendars: () => gfetch('/calendars'),
  list: (params = {}) => gfetch(`/events?${new URLSearchParams(params).toString()}`),
  create: (ev) => gfetch('/events', { method: 'POST', body: JSON.stringify(ev) }),
  update: (id, ev) => gfetch(`/events/${encodeURIComponent(id)}?calendarId=${encodeURIComponent(ev.cal_id || 'primary')}`, { method: 'PATCH', body: JSON.stringify(ev) }),
  remove: (id, calId = 'primary', etag) => gfetch(`/events/${encodeURIComponent(id)}?calendarId=${encodeURIComponent(calId)}`, {
    method: 'DELETE', headers: etag ? { 'If-Match': etag } : {},
  }),
};
