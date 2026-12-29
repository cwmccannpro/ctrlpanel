// ============================================================
// CTRLpanel — Cloudflare Worker (production API + static assets)
//
// Serves the same /api surface as the local Express server, reusing the
// exact same backend modules (backend/claude.js, backend/google.js,
// backend/finance.js are all plain fetch + Workers-compatible SDKs).
// Static frontend assets are served by the `assets` binding in
// wrangler.jsonc; run_worker_first routes /api/* here.
//
// Requires compatibility flag "nodejs_compat" (node:crypto, Buffer, and
// process.env populated from Worker secrets/vars).
// ============================================================
import { handleAiRequest } from '../backend/ai.js';
import { handleInboxRequest, renewInboxConnections } from '../backend/inbox.js';
import { handleBusinessRequest, runScheduledBusiness } from '../backend/business.js';
import { runScheduledWorkspaceReview } from '../backend/workspaceReview.js';
import { handleAgentUsage } from '../backend/agentUsage.js';
import { contextRequest, ventureRequest } from '../backend/knowledge.js';
import { handleRoomRequest } from '../backend/room.js';
export { RoomCamera } from '../backend/roomCamera.js';
import { getPrices, getHistory, getPortfolioHistory } from '../backend/finance.js';
import { handleFinanceSheetsRequest } from '../backend/financeSheets.js';
import { handleNutritionRequest, MAX_NUTRITION_BODY } from '../backend/nutritionApi.js';
import { handleSocialRequest } from '../backend/socials.js';
import { handleSheetsRequest } from '../backend/sheets.js';
import { icalEvents } from '../backend/ical.js';
import { handleCaldavRequest } from '../backend/caldav.js';
import { handleWidgetRequest } from '../backend/widget.js';
import { handleCalendarRequest } from '../backend/calendar.js';
import { verifyUserToken } from '../backend/google.js';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

async function userFrom(request, url) {
  const h = request.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('token') || '';
  return verifyUserToken(token);
}

export default {
  async scheduled(controller, env) {
    for (const [key, value] of Object.entries(env || {})) {
      if (typeof value === 'string' && process.env[key] === undefined) process.env[key] = value;
    }
    const date = new Date(controller.scheduledTime);
    // The cron ticks every 5 minutes for business automations; the older jobs keep their 15-minute cadence.
    const quarter = date.getUTCMinutes() % 15 === 0;
    const results = await Promise.allSettled([
      quarter ? runScheduledWorkspaceReview(controller.scheduledTime) : Promise.resolve(),
      date.getUTCHours() === 4 && date.getUTCMinutes() === 0 ? renewInboxConnections() : Promise.resolve(),
      runScheduledBusiness(controller.scheduledTime),
    ]);
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
  },

  async fetch(request, env, ctx) {
    // nodejs_compat populates process.env from env on modern compat dates,
    // but assign defensively so module code always sees the bindings.
    for (const [k, v] of Object.entries(env)) {
      if (typeof v === 'string' && process.env[k] === undefined) process.env[k] = v;
    }

    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;

    try {
      if (pathname.startsWith('/api/inbox/')) return handleInboxRequest(request);
      if (pathname.startsWith('/api/business/') || pathname.startsWith('/api/public/')) return handleBusinessRequest(request);
      if (pathname.startsWith('/api/room/')) return handleRoomRequest(request, { cameraBinding: env.ROOM_CAMERA });
      if (pathname.startsWith('/api/caldav/')) return handleCaldavRequest(request);
      if (pathname.startsWith('/api/widget/')) return handleWidgetRequest(request);
      if (pathname === '/api/knowledge/notes' || pathname === '/api/knowledge/venture') {
        try {
          const raw = method === 'POST' ? await request.text() : '';
          if (new TextEncoder().encode(raw).length > 1048576) return json({error:'Request too large.'},413);
          let body;
          try { body = raw ? JSON.parse(raw) : undefined; } catch { return json({error:'Invalid JSON.'},400); }
          return json(await (pathname.endsWith('/venture') ? ventureRequest : contextRequest)(method,url,request.headers,body));
        } catch(e) { return json({error:e.message||'Context sync failed.'},e.status||500); }
      }
      /* ---- health ---- */
      if (pathname === '/api/health') {
        return json({ ok: true, service: 'ctrlpanel-worker', ts: Date.now() });
      }

      /* ---- AI: signed-in users only, with per-user limits (backend/ai.js) ---- */
      if (pathname === '/api/agent-usage') return handleAgentUsage(request);
      if (pathname.startsWith('/api/ai/')) {
        const response = await handleAiRequest(request, { waitUntil: (p) => ctx.waitUntil(p) });
        if (response) return response;
      }

      /* ---- Finance ---- */
      if (pathname.startsWith('/api/finance/sheets/')) {
        const user = await userFrom(request, url);
        const token = (request.headers.get('authorization') || '').replace(/^Bearer /, '');
        const body = method === 'POST' ? await request.json().catch(() => ({})) : {};
        const result = await handleFinanceSheetsRequest(method, pathname.slice('/api/finance/sheets/'.length), { token, user, body });
        return result ? json(result.json, result.status) : json({ error: 'Not found' }, 404);
      }
      if (pathname === '/api/finance/prices' && method === 'GET') {
        const tickers = (url.searchParams.get('tickers') || '').split(',').map((t) => t.trim()).filter(Boolean);
        return json(await getPrices(tickers));
      }
      if (pathname === '/api/finance/history' && method === 'GET') {
        const ticker = (url.searchParams.get('ticker') || '').trim();
        if (!ticker) return json({ error: 'ticker is required' }, 400);
        try {
          return json(await getHistory(ticker, url.searchParams.get('scale') || '1M'));
        } catch (e) {
          return json({ error: e?.message || 'History failed' }, 502);
        }
      }
      if (pathname === '/api/finance/portfolio-history' && method === 'POST') {
        const body = await request.json().catch(() => ({}));
        try {
          return json(await getPortfolioHistory(body.holdings || [], body.scale || '6M'));
        } catch (e) {
          return json({ error: e?.message || 'Portfolio history failed' }, 502);
        }
      }

      /* ---- Nutrition: shared dispatcher for GPT uploads + session photos ---- */
      if (pathname.startsWith('/api/nutrition/')) {
        try {
          const raw = method === 'POST' ? await request.text() : '';
          if (new TextEncoder().encode(raw).length > MAX_NUTRITION_BODY) return json({ error: 'Photo is too large. Choose a smaller image.' }, 413);
          let body;
          try { body = raw ? JSON.parse(raw) : undefined; } catch { return json({ error: 'Invalid JSON.' }, 400); }
          const result = await handleNutritionRequest(method, url, request.headers, body);
          return new Response(JSON.stringify(result), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
        } catch (e) {
          return json({ error: e?.message || 'Nutrition request failed.' }, e.status || 400);
        }
      }

      if (pathname.startsWith('/api/calendar/')) return handleCalendarRequest(request);

      /* ---- iCalendar feeds (read-only; same handler as backend/routes/ical.js) ---- */
      if (pathname === '/api/ical/events' && method === 'POST') {
        const user = await userFrom(request, url);
        if (!user) return json({ error: 'Not authenticated' }, 401);
        return json(await icalEvents(await request.json().catch(() => ({}))));
      }

      /* ---- Google Sheets (CRM backing, service-account auth) ---- */
      if (pathname.startsWith('/api/sheets/')) {
        const header = request.headers.get('authorization') || '';
        const user = await verifyUserToken(header.startsWith('Bearer ') ? header.slice(7) : '');
        if (!user) return json({ error: 'Not authenticated' }, 401);
        const body = method === 'GET' ? {} : await request.json().catch(() => ({}));
        // Same dispatcher as Express (backend/routes/sheets.js) so the surfaces match.
        const action = pathname.slice('/api/sheets/'.length);
        const result = await handleSheetsRequest(method, action, Object.fromEntries(url.searchParams), body, { user });
        if (result) return json(result.json, result.status);
      }

      /* ---- Social connections: identical dispatcher in Express and Worker ---- */
      if (/^\/api\/(youtube|instagram|x|tiktok)(\/|$)/.test(pathname)) return handleSocialRequest(request);

      if (pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);

      // Non-/api paths shouldn't reach the Worker (assets handle them), but
      // fall through gracefully if they do.
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
    } catch (e) {
      return json({ error: e?.message || 'Internal error' }, 500);
    }
  },
};
