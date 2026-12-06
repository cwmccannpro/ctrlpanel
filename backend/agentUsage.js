import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { verifyUserToken } from './google.js';

const json = (value, status = 200) => Response.json(value, { status, headers: { 'cache-control': 'no-store' } });
const PUBLISHER_KEY = /^ctpu_[a-f0-9]{64}$/;
const PROVIDERS = ['codex', 'claude'];
const STALE_MS = 15 * 60_000;
const MAX_REQUEST_BYTES = 4096;

function admin(env) {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

async function readReport(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing report');
  const decoder = new TextDecoder();
  let size = 0;
  let raw = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) throw new Error('Report too large');
      raw += decoder.decode(value, { stream: true });
    }
    return JSON.parse(raw + decoder.decode());
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function normalizeReports(body, now) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid report');
  const reports = {};
  for (const provider of PROVIDERS) {
    const sample = body[provider];
    if (sample === undefined) continue;
    if (!Number.isSafeInteger(sample?.sampledAt) || sample.sampledAt <= 0 || sample.sampledAt > now + 60_000 ||
        !Array.isArray(sample.windows) || sample.windows.length < 1 || sample.windows.length > 2) throw new Error('Invalid sample');
    const windows = sample.windows.map((window) => {
      if (typeof window?.label !== 'string' || !/^[1-9][0-9]{0,5}[mhd]$/.test(window.label) || !Number.isFinite(window.used) || window.used < 0 || window.used > 100 ||
          (window.resetAt !== null && (!Number.isSafeInteger(window.resetAt) || window.resetAt <= 0 || window.resetAt > 8.64e15))) {
        throw new Error('Invalid limit window');
      }
      return { label: window.label, used: window.used, resetAt: window.resetAt };
    });
    if (new Set(windows.map(({ label }) => label)).size !== windows.length) throw new Error('Duplicate limit window');
    reports[provider] = { windows, sampledAt: sample.sampledAt };
  }
  return reports;
}

function displayReading(sample, status, now, desktopStale) {
  if (!sample) return { status };
  const stale = desktopStale || now - sample.sampledAt > STALE_MS ||
    sample.windows.some(({ resetAt }) => resetAt && resetAt <= now);
  return { ...sample, status, stale };
}

export async function handleAgentUsage(request, {
  readDesktop,
  verify = verifyUserToken,
  env = process.env,
  db,
  now = Date.now,
} = {}) {
  const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') || '')?.[1];
  if (!token) return json({ error: 'Sign in to view your coding usage.' }, 401);
  if (request.method === 'POST') {
    if (!PUBLISHER_KEY.test(token)) return json({ error: 'Desktop usage key required.' }, 401);
    let reports;
    try { reports = normalizeReports(await readReport(request), now()); }
    catch { return json({ error: 'Invalid usage report.' }, 400); }
    const service = db ?? admin(env);
    if (!service) return json({ error: 'Usage sync unavailable.' }, 503);
    const hash = createHash('sha256').update(token).digest('hex');
    const { data, error } = await service.rpc('publish_agent_usage', { p_key_hash: hash, p_reports: reports });
    if (error) return json({ error: 'Usage sync unavailable.' }, 503);
    return data === true ? json({ ok: true }) : json({ error: 'Desktop usage key rejected.' }, 401);
  }
  if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405);
  if (PUBLISHER_KEY.test(token)) return json({ error: 'Sign in to view your coding usage.' }, 401);
  const user = await verify(token).catch(() => null);
  if (!user?.id) return json({ error: 'Sign in to view your coding usage.' }, 401);

  if (readDesktop && user.id === env.AGENT_USAGE_OWNER_ID) {
    const readings = await readDesktop();
    const status = 'Desktop sync unavailable';
    return json({ codex: { status, ...readings.codex }, claude: { status, ...readings.claude } });
  }
  const service = db ?? admin(env);
  const { data, error } = service ? await service.from('agent_usage_desktops')
    .select('reports,last_seen_at').eq('user_id', user.id).maybeSingle() : {};
  if (error) return json({ error: 'Usage sync unavailable.' }, 503);
  if (!data) return json({ codex: { status: 'Desktop sync not connected' }, claude: { status: 'Desktop sync not connected' } });
  const timestamp = now();
  const desktopStale = !data.last_seen_at || timestamp - Date.parse(data.last_seen_at) > STALE_MS;
  return json({
    codex: displayReading(data.reports.codex, desktopStale ? 'Desktop offline' : 'Awaiting Codex', timestamp, desktopStale),
    claude: displayReading(data.reports.claude, desktopStale ? 'Desktop offline' : 'Awaiting Claude Code', timestamp, desktopStale),
  });
}
