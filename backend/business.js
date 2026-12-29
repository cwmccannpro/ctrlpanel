// ============================================================
// CTRLpanel — Business workspaces (agency mode)
//
// One dispatcher for Express (backend/routes/business.js) and the Worker:
//   public, no sign-in:  /api/public/forms/:slug   (GET form, POST submission)
//                        /api/public/reviews/:token (GET page data, POST score/feedback/click)
//   signed-in (Bearer):  /api/business/*           (events, sending, review requests, Google)
// plus runScheduledBusiness(), called by the Worker cron, which runs due automation steps,
// delivers queued email/SMS, flags stale deals and syncs Google reviews.
//
// The browser writes its own rows through RLS. This module uses the service role and
// ALWAYS filters by the owner's user_id; public routes find the owner from the form slug
// or review token and never accept a user or business id from the caller.
// Workers-compatible: plain fetch + node:crypto, env read at call time.
// ============================================================
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { verifyUserToken } from './google.js';
import { draftReviewReply } from './claude.js';
import { reserveAi, spendFromUsage } from './aiGuard.js';
import {
  BUSINESS_OUTBOUND_ENABLED, OUTBOUND_PAUSED, hasOutboundSteps,
  DAILY_CAPS, DEFAULT_FORM_FIELDS, WON, businessDay, firstName, isEmail, matchesTrigger, newReviewToken,
  normalizePhone, outsideQuietHours, renderTemplate, stagesOf, staleDeals, validateSubmission, waitMs,
} from '../src/lib/business.js';

const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO = 'https://www.googleapis.com/oauth2/v2/userinfo';
const GBP_ACCOUNTS = 'https://mybusinessaccountmanagement.googleapis.com/v1/accounts';
const GBP_INFO = 'https://mybusinessbusinessinformation.googleapis.com/v1';
const GBP_V4 = 'https://mybusiness.googleapis.com/v4';
const GBP_SCOPE = 'https://www.googleapis.com/auth/business.manage';
const GOOGLE_CALLBACK = '/api/business/google/callback';
const STARS = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
const MAX_STEPS_PER_RUN = 20;
const MAX_ATTEMPTS = 5;
const PUBLIC_FORM_HOURLY_LIMIT = 30;
const BROWSER_EVENTS = new Set(['contact_created', 'deal_stage_changed', 'deal_won']);

const fail = (message, status = 400, code) => Object.assign(new Error(message), { status, code });
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
});
const iso = (t) => new Date(t).toISOString();
const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const uuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || '')) ? String(value) : null;

export function businessSetup() {
  return {
    email: Boolean(process.env.RESEND_API_KEY && isEmail(process.env.BUSINESS_EMAIL_FROM)),
    sms: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN),
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && googleRedirect()),
    ai: Boolean(process.env.ANTHROPIC_API_KEY),
  };
}

function publicOrigin(request) {
  try {
    const frontend = new URL(process.env.FRONTEND_URL);
    if (frontend.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(frontend.hostname)) return frontend.origin;
  } catch { /* fall back to the request */ }
  return request ? new URL(request.url).origin : '';
}
export const reviewLink = (origin, token) => `${origin}/r/${token}`;
export const formLink = (origin, slug) => `${origin}/f/${slug}`;

export function googleRedirect() {
  try {
    const configured = process.env.BUSINESS_GOOGLE_REDIRECT_URI;
    const uri = new URL(configured || new URL(GOOGLE_CALLBACK, new URL(process.env.FRONTEND_URL).origin).href);
    if (uri.pathname === GOOGLE_CALLBACK && !uri.search && (uri.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(uri.hostname))) return uri.href;
  } catch { /* not configured */ }
  return null;
}
const stateKey = () => process.env.BUSINESS_OAUTH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
export function signBusinessState(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${createHmac('sha256', stateKey()).update(body).digest('base64url')}`;
}
export function verifyBusinessState(state, now = Date.now()) {
  const [body, sig, extra] = String(state || '').split('.');
  const expected = createHmac('sha256', stateKey()).update(body || '').digest();
  const received = Buffer.from(sig || '', 'base64url');
  if (!stateKey() || extra !== undefined || expected.length !== received.length || !timingSafeEqual(expected, received)) throw fail('This connection attempt is invalid.');
  const data = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (!data.user || !data.business || !data.nonce || !(data.exp > now)) throw fail('This connection attempt expired. Try again.');
  return data;
}

/* ---------------- sending ---------------- */

async function sendEmail(message, business, fetcher) {
  const res = await fetcher('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `${(business.from_name || business.name || 'Notifications').replace(/[<>"]/g, '')} <${process.env.BUSINESS_EMAIL_FROM}>`,
      to: [message.to_address],
      subject: message.subject || business.name,
      text: message.body,
      ...(isEmail(business.email) ? { reply_to: business.email } : {}),
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw fail(body?.message || `Email provider returned ${res.status}`, res.status >= 500 || res.status === 429 ? 503 : 400);
  return body.id || null;
}

async function sendSms(message, business, fetcher) {
  const from = normalizePhone(business.sms_from) || normalizePhone(process.env.TWILIO_FROM_NUMBER);
  if (!from) throw fail('No texting number set for this business.', 400);
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const res = await fetcher(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: message.to_address, From: from, Body: message.body }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw fail(body?.message || `Text provider returned ${res.status}`, res.status >= 500 || res.status === 429 ? 503 : 400);
  return body.sid || null;
}

/* ---------------- handler ---------------- */

export function createBusinessHandler({ verify = verifyUserToken, database, fetcher = (...a) => fetch(...a), now = () => Date.now(), generate, outboundEnabled = BUSINESS_OUTBOUND_ENABLED } = {}) {
  // Only the in-memory provider tests opt in. Neither HTTP input nor provider keys control this.
  function requireOutbound() {
    if (!outboundEnabled) throw fail(OUTBOUND_PAUSED, 403, 'outbound_disabled');
  }
  let cached = null;
  function db() {
    if (database) return database;
    if (cached) return cached;
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw fail('Business workspaces are not available right now.', 503);
    cached = createClient(url, key, { auth: { persistSession: false } });
    return cached;
  }
  async function q(promise, message = 'The database did not respond. Try again.') {
    const { data, error } = await promise;
    if (error) throw fail(message, 503);
    return data;
  }

  /* ---- rows ---- */
  const getBusiness = async (userId, id) => {
    if (!uuid(id)) throw fail('Business not found.', 404);
    const row = await q(db().from('businesses').select('*').eq('user_id', userId).eq('id', id).maybeSingle());
    if (!row) throw fail('Business not found.', 404);
    return row;
  };
  const getRow = async (table, business, id) => {
    if (!uuid(id)) return null;
    return q(db().from(table).select('*').eq('user_id', business.user_id).eq('business_id', business.id).eq('id', id).maybeSingle());
  };
  async function logActivity(business, row) {
    await q(db().from('business_activities').insert({ user_id: business.user_id, business_id: business.id, at: iso(now()), ...row }));
    if (row.contact_id && row.direction) {
      await db().from('business_contacts').update({ last_activity_at: iso(now()) }).eq('user_id', business.user_id).eq('id', row.contact_id);
    }
  }

  /* ---- events → runs ---- */
  async function fire(business, event, ids = {}) {
    const automations = await q(db().from('business_automations').select('*').eq('user_id', business.user_id).eq('business_id', business.id).eq('enabled', true));
    const started = [];
    for (const automation of automations || []) {
      if (!matchesTrigger(automation, event)) continue;
      // Skip the whole workflow, including waits and stages that imply contact was made.
      if (!outboundEnabled && hasOutboundSteps(automation)) continue;
      const subject = ids.review_id ? ['review_id', ids.review_id] : ids.deal_id ? ['deal_id', ids.deal_id] : ids.contact_id ? ['contact_id', ids.contact_id] : null;
      if (subject && !automation.trigger?.reentry) {
        let dup = db().from('business_automation_runs').select('id').eq('user_id', business.user_id).eq('automation_id', automation.id).eq(subject[0], subject[1]).neq('status', 'cancelled');
        if (ids.since) dup = dup.gte('created_at', ids.since);
        if ((await q(dup.limit(1))).length) continue;
      }
      const run = await q(db().from('business_automation_runs').insert({
        user_id: business.user_id, business_id: business.id, automation_id: automation.id,
        contact_id: ids.contact_id || null, deal_id: ids.deal_id || null, review_id: ids.review_id || null,
        step_index: 0, run_at: iso(now()), status: 'waiting',
      }).select('*').single());
      await db().from('business_automations').update({ runs: (automation.runs || 0) + 1 }).eq('user_id', business.user_id).eq('id', automation.id);
      started.push(run);
    }
    return started;
  }

  async function queueMessage(business, contact, channel, { subject, body }) {
    requireOutbound();
    const to = channel === 'email' ? (isEmail(contact?.email) ? contact.email.trim() : null) : normalizePhone(contact?.phone);
    const optedIn = channel === 'email' ? contact?.email_opt_in !== false : contact?.sms_opt_in !== false;
    const base = { user_id: business.user_id, business_id: business.id, contact_id: contact?.id || null, channel, subject: subject || null, body };
    if (!to || !optedIn) {
      const reason = !to ? `No ${channel === 'email' ? 'email address' : 'mobile number'} on file` : 'Contact opted out';
      await q(db().from('business_messages').insert({ ...base, to_address: to || '-', status: 'skipped', error: reason }));
      return { skipped: reason };
    }
    const sendAfter = channel === 'sms' ? outsideQuietHours(now(), business.timezone) : new Date(now());
    const row = await q(db().from('business_messages').insert({ ...base, to_address: to, status: 'queued', send_after: iso(sendAfter) }).select('*').single());
    await logActivity(business, { contact_id: contact.id, kind: channel, direction: 'out', summary: channel === 'email' ? (subject || 'Email') : 'Text message', body, meta: { message_id: row.id } });
    return { queued: row };
  }

  async function createTask(business, step, ctx) {
    const project = await q(db().from('projects').select('id,name,todo_board_id,todo_column_name').eq('user_id', business.user_id).eq('id', business.project_id).maybeSingle());
    const title = renderTemplate(step.title || 'Follow up', ctx).slice(0, 200);
    const lines = [];
    if (ctx.contact?.id) lines.push(`Contact: ${ctx.contact.name || ''} ${ctx.contact.phone || ''} ${ctx.contact.email || ''}`.replace(/\s+/g, ' ').trim());
    if (ctx.deal?.id) lines.push(`Deal: ${ctx.deal.title || ctx.deal.stage}`);
    if (step.note) lines.push(renderTemplate(step.note, ctx));
    lines.push(`Business: ${business.name} (/projects/${business.project_id}/business)`);
    const row = {
      user_id: business.user_id, title, description: lines.join('\n'),
      priority: ['Low', 'Medium', 'High', 'Urgent'].includes(step.priority) ? step.priority : 'Medium',
      due_date: businessDay(now(), business.timezone, Number(step.dueInDays) || 0),
      project_id: business.project_id, labels: ['business'],
      ...(project?.todo_board_id && project?.todo_column_name ? { board_id: project.todo_board_id, column_name: project.todo_column_name } : {}),
    };
    const task = await q(db().from('tasks').insert(row).select('id').single(), 'Could not create the task.');
    if (ctx.deal?.id && !ctx.deal.task_id) await db().from('business_deals').update({ task_id: task.id }).eq('user_id', business.user_id).eq('id', ctx.deal.id);
    await logActivity(business, { contact_id: ctx.contact?.id || null, deal_id: ctx.deal?.id || null, kind: 'task', summary: `Task: ${title}`, meta: { task_id: task.id } });
    return task;
  }

  async function requestReview(business, contact, deal, { body, channel, origin } = {}) {
    requireOutbound();
    if (!contact) throw fail('Pick a contact to ask for a review.');
    if (!business.review_url) throw fail('Add the Google review link in Business settings first.');
    const token = newReviewToken();
    const pick = channel || (normalizePhone(contact.phone) && contact.sms_opt_in !== false ? 'sms' : 'email');
    const link = reviewLink(origin || publicOrigin(), token);
    await q(db().from('business_review_requests').insert({
      user_id: business.user_id, business_id: business.id, contact_id: contact.id, deal_id: deal?.id || null,
      token, channel: pick, sent_at: iso(now()),
    }));
    const message = renderTemplate(body || 'Hi {{contact.first_name}}, thanks for choosing {{business.name}}! Would you take 30 seconds to rate us? {{review_link}}', { contact, business, links: { review: link } });
    const result = await queueMessage(business, contact, pick, { subject: `How did we do, ${firstName(contact.name)}?`, body: message });
    await logActivity(business, { contact_id: contact.id, deal_id: deal?.id || null, kind: 'review_request', summary: 'Review requested', meta: { token, channel: pick, skipped: result.skipped || null } });
    return { token, link, ...result };
  }

  async function aiDraft(business, review) {
    const { data: userData } = await db().auth.admin.getUserById(business.user_id);
    const user = userData?.user || { id: business.user_id };
    const lease = await reserveAi({ user, estimateUsd: 0.01 });
    let spend = {};
    try {
      const reply = await draftReviewReply({ business, review }, { onUsage: (usage) => { spend = spendFromUsage(usage); }, generate });
      await lease.settle(spend);
      return reply;
    } catch (error) {
      if (Number.isFinite(spend.usd)) await lease.settle(spend); else await lease.release();
      throw error;
    }
  }

  async function executeStep(business, run, step, ctx) {
    switch (step.type) {
      case 'send_email':
        return queueMessage(business, ctx.contact, 'email', { subject: renderTemplate(step.subject, ctx).slice(0, 200), body: renderTemplate(step.body, ctx) });
      case 'send_sms':
        return queueMessage(business, ctx.contact, 'sms', { body: renderTemplate(step.body, ctx).slice(0, 1200) });
      case 'create_task':
        return createTask(business, step, ctx);
      case 'move_stage': {
        if (!ctx.deal || !stagesOf(business).includes(step.stage) || ctx.deal.stage === step.stage) return null;
        const order = stagesOf(business);
        if (step.forwardOnly !== false && order.indexOf(step.stage) < order.indexOf(ctx.deal.stage)) return null;
        await q(db().from('business_deals').update({ stage: step.stage, stage_changed_at: iso(now()), ...(step.stage === WON ? { won_at: iso(now()) } : {}) })
          .eq('user_id', business.user_id).eq('id', ctx.deal.id));
        await logActivity(business, { contact_id: ctx.contact?.id || null, deal_id: ctx.deal.id, kind: 'stage', summary: `Moved to ${step.stage}` });
        ctx.deal = { ...ctx.deal, stage: step.stage };
        return null;
      }
      case 'add_tag': {
        const tag = text(step.tag, 40);
        if (!ctx.contact || !tag || (ctx.contact.tags || []).includes(tag)) return null;
        const tags = [...(ctx.contact.tags || []), tag];
        await q(db().from('business_contacts').update({ tags }).eq('user_id', business.user_id).eq('id', ctx.contact.id));
        ctx.contact = { ...ctx.contact, tags };
        return null;
      }
      case 'send_review_request':
        if (!ctx.contact) return null;
        return requestReview(business, ctx.contact, ctx.deal, { body: step.body, origin: ctx.origin });
      case 'draft_review_reply': {
        if (!ctx.review || ctx.review.reply || ctx.review.reply_status === 'posted') return null;
        const draft = await aiDraft(business, ctx.review);
        await q(db().from('business_reviews').update({ draft_reply: draft, reply_status: 'drafted' }).eq('user_id', business.user_id).eq('id', ctx.review.id));
        const min = Number(step.autoPostMin) || 0;
        if (min && ctx.review.rating >= min) await postGoogleReply(business, { ...ctx.review, draft_reply: draft }, draft);
        return null;
      }
      default:
        return null;
    }
  }

  /** Runs due steps: each run is claimed (waiting → running) so two ticks never run it twice. */
  async function processRuns({ userId, businessId, limit = 50, origin } = {}) {
    // Filter before claiming so held deliveries don't consume the internal workflow limit.
    // Collect all candidates before changing any statuses, which would shift page offsets.
    const due = [];
    const cutoff = iso(now());
    for (let offset = 0; due.length < limit; offset += limit) {
      let query = db().from('business_automation_runs').select('*,business_automations(steps)')
        .eq('status', 'waiting').lte('run_at', cutoff).order('run_at').order('id').range(offset, offset + limit - 1);
      if (userId) query = query.eq('user_id', userId);
      if (businessId) query = query.eq('business_id', businessId);
      const page = await q(query);
      for (const row of page) {
        if (outboundEnabled || !hasOutboundSteps(row.business_automations)) due.push(row);
        if (due.length === limit) break;
      }
      if (page.length < limit) break;
    }
    let processed = 0;
    for (const candidate of due) {
      const claimed = await q(db().from('business_automation_runs').update({ status: 'running' }).eq('id', candidate.id).eq('status', 'waiting').select('*'));
      if (!claimed?.length) continue;
      const run = claimed[0];
      processed += 1;
      try {
        const business = await getBusiness(run.user_id, run.business_id);
        const automation = await getRow('business_automations', business, run.automation_id);
        if (!outboundEnabled && hasOutboundSteps(automation)) {
          await q(db().from('business_automation_runs').update({ status: 'waiting' }).eq('id', run.id));
          continue;
        }
        if (!automation || !automation.enabled) {
          await db().from('business_automation_runs').update({ status: 'cancelled' }).eq('id', run.id);
          continue;
        }
        const ctx = {
          business, origin,
          contact: run.contact_id ? await getRow('business_contacts', business, run.contact_id) : null,
          deal: run.deal_id ? await getRow('business_deals', business, run.deal_id) : null,
          review: run.review_id ? await getRow('business_reviews', business, run.review_id) : null,
        };
        if (!ctx.contact && ctx.deal?.contact_id) ctx.contact = await getRow('business_contacts', business, ctx.deal.contact_id);
        const steps = Array.isArray(automation.steps) ? automation.steps : [];
        let index = run.step_index;
        let next = null;
        for (let n = 0; index < steps.length && n < MAX_STEPS_PER_RUN; n += 1) {
          const step = steps[index];
          index += 1;
          if (step?.type === 'wait') {
            const ms = waitMs(step);
            if (ms > 0) { next = iso(now() + ms); break; }
            continue;
          }
          await executeStep(business, run, step, ctx);
        }
        await q(db().from('business_automation_runs').update(next
          ? { status: 'waiting', step_index: index, run_at: next }
          : { status: 'done', step_index: index }).eq('id', run.id));
      } catch (error) {
        await db().from('business_automation_runs').update({ status: 'failed', error: String(error.message || error).slice(0, 300) }).eq('id', run.id);
      }
    }
    return processed;
  }

  /** Sends queued email/SMS. Unconfigured channels and caps are recorded, never retried silently. */
  async function deliverMessages({ userId, limit = 50 } = {}) {
    if (!outboundEnabled) return 0;
    let query = db().from('business_messages').select('*').eq('status', 'queued').lte('send_after', iso(now())).order('send_after', { ascending: true }).limit(limit);
    if (userId) query = query.eq('user_id', userId);
    const due = await q(query);
    const setup = businessSetup();
    const businesses = new Map();
    let sent = 0;
    for (const message of due || []) {
      const claimed = await q(db().from('business_messages').update({ attempts: (message.attempts || 0) + 1 })
        .eq('id', message.id).eq('status', 'queued').eq('attempts', message.attempts || 0).select('*'));
      if (!claimed?.length) continue;
      const mark = (patch) => db().from('business_messages').update(patch).eq('id', message.id);
      if (!setup[message.channel]) { await mark({ status: 'skipped', error: message.channel === 'email' ? 'Email sending is not set up yet.' : 'Texting is not set up yet.' }); continue; }
      try {
        if (!businesses.has(message.business_id)) businesses.set(message.business_id, await getBusiness(message.user_id, message.business_id));
        const business = businesses.get(message.business_id);
        const dayStart = `${businessDay(now(), business.timezone)}T00:00:00Z`;
        const today = await q(db().from('business_messages').select('id').eq('user_id', message.user_id).eq('business_id', business.id)
          .eq('channel', message.channel).eq('status', 'sent').gte('sent_at', dayStart).limit(DAILY_CAPS[message.channel] + 1));
        if (today.length >= DAILY_CAPS[message.channel]) { await mark({ status: 'skipped', error: 'Daily sending limit reached.' }); continue; }
        const providerId = message.channel === 'email' ? await sendEmail(message, business, fetcher) : await sendSms(message, business, fetcher);
        await mark({ status: 'sent', provider_id: providerId, sent_at: iso(now()), error: null });
        sent += 1;
      } catch (error) {
        const retry = error.status === 503 && (message.attempts || 0) + 1 < MAX_ATTEMPTS;
        await mark(retry
          ? { send_after: iso(now() + 2 ** ((message.attempts || 0) + 1) * 60000), error: String(error.message).slice(0, 300) }
          : { status: 'failed', error: String(error.message || 'Send failed').slice(0, 300) });
      }
    }
    return sent;
  }

  /** Fires deal_stale once per deal per stage. */
  async function scanStale({ userId } = {}) {
    let query = db().from('business_deals').select('*').not('stage', 'in', '("Won","Lost")').lte('stage_changed_at', iso(now() - 7 * 86400000)).limit(200);
    if (userId) query = query.eq('user_id', userId);
    const deals = staleDeals(await q(query), now());
    const businesses = new Map();
    for (const deal of deals) {
      if (!businesses.has(deal.business_id)) businesses.set(deal.business_id, await getBusiness(deal.user_id, deal.business_id).catch(() => null));
      const business = businesses.get(deal.business_id);
      if (business) await fire(business, { type: 'deal_stale' }, { deal_id: deal.id, contact_id: deal.contact_id, since: deal.stage_changed_at });
    }
  }

  /* ---------------- Google Business Profile ---------------- */

  async function googleJson(url, options = {}, token) {
    const res = await fetcher(url, { ...options, headers: { ...(options.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = body?.error?.message || body?.error_description || `Google returned ${res.status}`;
      throw fail(res.status === 401 ? 'Sign in to Google again for this business.' : message, res.status === 401 ? 401 : res.status === 429 ? 429 : 502, res.status === 401 ? 'reconnect_required' : undefined);
    }
    return body;
  }
  async function googleRow(business) {
    return q(db().from('business_google_tokens').select('*').eq('user_id', business.user_id).eq('business_id', business.id).maybeSingle());
  }
  async function googleAccess(row) {
    if (Number(row.expires_at) > now() + 60000) return row.access_token;
    const tokens = await googleJson(GOOGLE_TOKEN, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: row.refresh_token }),
    });
    if (!tokens.access_token) throw fail('Sign in to Google again for this business.', 401, 'reconnect_required');
    await q(db().from('business_google_tokens').update({ access_token: tokens.access_token, expires_at: now() + Number(tokens.expires_in || 3600) * 1000 })
      .eq('business_id', row.business_id).eq('user_id', row.user_id));
    return tokens.access_token;
  }

  async function syncReviews(business) {
    const row = await googleRow(business);
    if (!row?.account_name || !row?.location_name) return { synced: 0, connected: Boolean(row) };
    const token = await googleAccess(row);
    const locationId = String(row.location_name).split('/').pop();
    const existing = new Map((await q(db().from('business_reviews').select('id,external_id,reply_status').eq('user_id', business.user_id).eq('business_id', business.id)))
      .map((r) => [r.external_id, r]));
    let pageToken = '';
    let added = 0;
    for (let page = 0; page < 5; page += 1) {
      const url = `${GBP_V4}/${row.account_name}/locations/${encodeURIComponent(locationId)}/reviews?pageSize=50${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
      const body = await googleJson(url, {}, token);
      for (const review of body.reviews || []) {
        const id = text(review.reviewId, 200);
        if (!id) continue;
        const fields = {
          rating: STARS[review.starRating] || null, author: text(review.reviewer?.displayName, 120) || null, body: text(review.comment, 4000) || null,
          reviewed_at: review.createTime || null,
          ...(review.reviewReply?.comment ? { reply: text(review.reviewReply.comment, 4000), reply_status: 'posted', replied_at: review.reviewReply.updateTime || null } : {}),
        };
        if (existing.has(id)) {
          await db().from('business_reviews').update(fields).eq('user_id', business.user_id).eq('id', existing.get(id).id);
          continue;
        }
        const saved = await q(db().from('business_reviews').insert({ user_id: business.user_id, business_id: business.id, source: 'google', external_id: id, ...fields }).select('*').single());
        added += 1;
        await logActivity(business, { kind: 'review', summary: `${fields.rating || '?'}★ Google review from ${fields.author || 'a customer'}`, body: fields.body, meta: { review_id: saved.id } });
        if (!fields.reply) await fire(business, { type: 'review_received' }, { review_id: saved.id });
      }
      pageToken = body.nextPageToken;
      if (!pageToken) break;
    }
    await db().from('business_google_tokens').update({ synced_at: iso(now()) }).eq('business_id', business.id).eq('user_id', business.user_id);
    return { synced: added, connected: true };
  }

  async function postGoogleReply(business, review, reply) {
    requireOutbound();
    const comment = text(reply, 4000);
    if (!comment) throw fail('Write a reply first.');
    const row = await googleRow(business);
    if (!row?.account_name || !row?.location_name) throw fail('Connect this business to its Google profile first.', 409);
    const token = await googleAccess(row);
    const locationId = String(row.location_name).split('/').pop();
    await googleJson(`${GBP_V4}/${row.account_name}/locations/${encodeURIComponent(locationId)}/reviews/${encodeURIComponent(review.external_id)}/reply`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ comment }),
    }, token);
    await q(db().from('business_reviews').update({ reply: comment, reply_status: 'posted', replied_at: iso(now()) }).eq('user_id', business.user_id).eq('id', review.id));
    await logActivity(business, { kind: 'review', direction: 'out', summary: `Replied to ${review.author || 'a'} review`, body: comment, meta: { review_id: review.id } });
  }

  /* ---------------- public routes ---------------- */

  async function publicForm(method, slug, body, origin) {
    if (!/^[a-z0-9-]{6,64}$/.test(slug)) throw fail('This form is not available.', 404);
    const form = await q(db().from('business_forms').select('*').eq('slug', slug).eq('active', true).maybeSingle());
    if (!form) throw fail('This form is not available.', 404);
    const business = await getBusiness(form.user_id, form.business_id);
    const fields = Array.isArray(form.fields) && form.fields.length ? form.fields : DEFAULT_FORM_FIELDS;
    if (method === 'GET') return { name: form.name, business: business.name, fields, thank_you: form.thank_you || '' };
    if (method !== 'POST') throw fail('Not found', 404);
    if (text(body?.website, 200)) return { ok: true }; // honeypot: bots fill every field
    const recent = await q(db().from('business_activities').select('id').eq('user_id', business.user_id).eq('business_id', business.id)
      .eq('kind', 'form').gte('at', iso(now() - 3600000)).limit(PUBLIC_FORM_HOURLY_LIMIT));
    if (recent.length >= PUBLIC_FORM_HOURLY_LIMIT) throw fail('Too many messages right now. Please call or try again later.', 429);
    const result = validateSubmission(fields, body || {});
    if (!result.ok) return { ok: false, errors: result.errors };
    const { name, email, phone, ...rest } = result.values;
    let contact = null;
    for (const [col, value] of [['email', email], ['phone', phone]]) {
      if (!value || contact) continue;
      contact = (await q(db().from('business_contacts').select('*').eq('user_id', business.user_id).eq('business_id', business.id).eq(col, value).limit(1)))[0] || null;
    }
    const created = !contact;
    if (created) {
      contact = await q(db().from('business_contacts').insert({ user_id: business.user_id, business_id: business.id, name: name || email || phone, email: email || null, phone: phone || null, source: form.name }).select('*').single());
    } else {
      const patch = { ...(email && !contact.email ? { email } : {}), ...(phone && !contact.phone ? { phone } : {}), ...(name && !contact.name ? { name } : {}) };
      if (Object.keys(patch).length) contact = await q(db().from('business_contacts').update(patch).eq('user_id', business.user_id).eq('id', contact.id).select('*').single());
    }
    const open = await q(db().from('business_deals').select('*').eq('user_id', business.user_id).eq('business_id', business.id).eq('contact_id', contact.id)
      .not('stage', 'in', '("Won","Lost")').limit(1));
    const deal = open[0] || await q(db().from('business_deals').insert({
      user_id: business.user_id, business_id: business.id, contact_id: contact.id, title: contact.name, stage: stagesOf(business)[0], source: form.name,
      stage_changed_at: iso(now()),
    }).select('*').single());
    const details = Object.entries(rest).filter(([, v]) => v).map(([k, v]) => `${fields.find((f) => f.key === k)?.label || k}: ${v}`).join('\n');
    await logActivity(business, { contact_id: contact.id, deal_id: deal.id, kind: 'form', direction: 'in', summary: `Submitted ${form.name}`, body: details || null, meta: { form_id: form.id } });
    if (created) await fire(business, { type: 'contact_created' }, { contact_id: contact.id });
    await fire(business, { type: 'form_submitted' }, { contact_id: contact.id, deal_id: deal.id, since: iso(now() - 1000) });
    await processRuns({ userId: business.user_id, businessId: business.id, origin });
    await deliverMessages({ userId: business.user_id });
    return { ok: true, thank_you: form.thank_you || '' };
  }

  async function publicReview(method, token, body) {
    if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw fail('This link is not valid.', 404);
    const request = await q(db().from('business_review_requests').select('*').eq('token', token).maybeSingle());
    if (!request) throw fail('This link is not valid.', 404);
    const business = await getBusiness(request.user_id, request.business_id);
    const mark = (patch) => q(db().from('business_review_requests').update(patch).eq('id', request.id).eq('user_id', request.user_id));
    if (method === 'GET') {
      if (!request.opened_at) await mark({ opened_at: iso(now()) });
      return { business: business.name, phone: business.phone || '', review_url: business.review_url || '', score: request.score || null, feedback_sent: Boolean(request.feedback) };
    }
    if (method !== 'POST') throw fail('Not found', 404);
    const patch = {};
    const score = Number(body?.score);
    if (Number.isInteger(score) && score >= 1 && score <= 5) patch.score = score;
    const feedback = text(body?.feedback, 2000);
    if (feedback && !request.feedback) patch.feedback = feedback;
    if (body?.clicked === true && !request.clicked_at) patch.clicked_at = iso(now());
    if (!Object.keys(patch).length) return { ok: true };
    await mark(patch);
    if (patch.score && patch.score !== request.score) {
      await logActivity(business, { contact_id: request.contact_id, kind: 'review_request', direction: 'in', summary: `Rated ${patch.score}★` });
    }
    if (patch.feedback) {
      await logActivity(business, { contact_id: request.contact_id, kind: 'review_request', direction: 'in', summary: 'Private feedback', body: patch.feedback });
      if ((patch.score || request.score || 5) <= 3) {
        await fire(business, { type: 'review_low_score' }, { contact_id: request.contact_id });
        await processRuns({ userId: business.user_id, businessId: business.id });
      }
    }
    if (patch.clicked_at) await logActivity(business, { contact_id: request.contact_id, kind: 'review_request', direction: 'in', summary: 'Opened Google reviews' });
    return { ok: true };
  }

  /* ---------------- signed-in routes ---------------- */

  async function signedIn(request, url, action, user) {
    const method = request.method;
    const body = method === 'GET' ? {} : await request.json().catch(() => ({}));
    const origin = publicOrigin(request);
    if (action === 'setup' && method === 'GET') return { ...businessSetup(), outboundEnabled, origin };
    if (action === 'run' && method === 'POST') {
      const runs = await processRuns({ userId: user.id, origin });
      const sent = await deliverMessages({ userId: user.id });
      return { runs, sent };
    }
    const businessId = method === 'GET' ? url.searchParams.get('business') : body.businessId;
    const business = await getBusiness(user.id, businessId);
    if (action === 'enrich' && method === 'POST') {
      const { enrichDomain } = await import('./leadEnrichment.js');
      return enrichDomain(body.website, user.id, fetcher);
    }

    if (method === 'POST' && ['send', 'review-request', 'google/reply'].includes(action)) requireOutbound();

    if (action === 'event' && method === 'POST') {
      if (!BROWSER_EVENTS.has(body.type)) throw fail('Unknown event.');
      const contact = body.contactId ? await getRow('business_contacts', business, body.contactId) : null;
      const deal = body.dealId ? await getRow('business_deals', business, body.dealId) : null;
      if ((body.contactId && !contact) || (body.dealId && !deal)) throw fail('Not found.', 404);
      const event = { type: body.type, stage: deal?.stage };
      const runs = await fire(business, event, { contact_id: contact?.id || deal?.contact_id || null, deal_id: deal?.id || null, since: body.type === 'contact_created' ? undefined : iso(now() - 5000) });
      if (body.type === 'deal_stage_changed' && deal?.stage === WON) runs.push(...await fire(business, { type: 'deal_won' }, { deal_id: deal.id, contact_id: deal.contact_id }));
      await processRuns({ userId: user.id, businessId: business.id, origin });
      await deliverMessages({ userId: user.id });
      return { started: runs.length };
    }
    if (action === 'send' && method === 'POST') {
      const contact = await getRow('business_contacts', business, body.contactId);
      if (!contact) throw fail('Contact not found.', 404);
      const channel = body.channel === 'sms' ? 'sms' : 'email';
      const message = text(body.body, channel === 'sms' ? 1200 : 20000);
      if (!message) throw fail('Write a message first.');
      const result = await queueMessage(business, contact, channel, { subject: text(body.subject, 200), body: message });
      if (result.skipped) throw fail(result.skipped);
      await deliverMessages({ userId: user.id });
      const row = await q(db().from('business_messages').select('status,error').eq('id', result.queued.id).single());
      return { status: row.status, error: row.error };
    }
    if (action === 'review-request' && method === 'POST') {
      const contact = await getRow('business_contacts', business, body.contactId);
      if (!contact) throw fail('Contact not found.', 404);
      const deal = body.dealId ? await getRow('business_deals', business, body.dealId) : null;
      const result = await requestReview(business, contact, deal, { channel: ['sms', 'email'].includes(body.channel) ? body.channel : undefined, origin });
      await deliverMessages({ userId: user.id });
      return { link: result.link, skipped: result.skipped || null };
    }
    if (action === 'reviews/draft' && method === 'POST') {
      const review = await getRow('business_reviews', business, body.reviewId);
      if (!review) throw fail('Review not found.', 404);
      const draft = await aiDraft(business, review);
      await q(db().from('business_reviews').update({ draft_reply: draft, reply_status: review.reply_status === 'posted' ? 'posted' : 'drafted' }).eq('user_id', user.id).eq('id', review.id));
      return { draft };
    }
    if (action === 'google/status' && method === 'GET') {
      const row = await googleRow(business);
      return { configured: businessSetup().google, connected: Boolean(row), email: row?.google_email || null, location: row?.location_title || null, synced_at: row?.synced_at || null };
    }
    if (action === 'google/connect' && method === 'POST') {
      const redirect = googleRedirect();
      if (!process.env.GOOGLE_CLIENT_ID || !redirect) throw fail('Google sign-in is not set up on the server.', 503);
      const nonce = randomBytes(16).toString('base64url');
      const state = signBusinessState({ user: user.id, business: business.id, nonce, exp: now() + 600000 });
      const params = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: redirect, response_type: 'code', access_type: 'offline', prompt: 'consent', scope: `${GBP_SCOPE} https://www.googleapis.com/auth/userinfo.email`, state });
      return { body: { url: `${GOOGLE_AUTH}?${params}` }, headers: { 'Set-Cookie': `ctrlpanel_gbp=${nonce}; Path=${GOOGLE_CALLBACK}; HttpOnly; SameSite=Lax; Max-Age=600${redirect.startsWith('https:') ? '; Secure' : ''}` } };
    }
    if (action === 'google/locations' && method === 'POST') {
      const row = await googleRow(business);
      if (!row) throw fail('Sign in to Google first.', 409);
      const token = await googleAccess(row);
      const accounts = (await googleJson(GBP_ACCOUNTS, {}, token)).accounts || [];
      const locations = [];
      for (const account of accounts.slice(0, 10)) {
        const body2 = await googleJson(`${GBP_INFO}/${account.name}/locations?readMask=name,title,storefrontAddress&pageSize=100`, {}, token);
        for (const location of body2.locations || []) {
          locations.push({ account: account.name, location: location.name, title: location.title || location.name, address: (location.storefrontAddress?.addressLines || []).join(', ') });
        }
      }
      return { locations };
    }
    if (action === 'google/location' && method === 'POST') {
      if (!/^accounts\/[\w-]+$/.test(String(body.account || '')) || !/^locations\/[\w-]+$/.test(String(body.location || ''))) throw fail('Pick a location.');
      await q(db().from('business_google_tokens').update({ account_name: body.account, location_name: body.location, location_title: text(body.title, 200) })
        .eq('user_id', user.id).eq('business_id', business.id));
      return syncReviews(business);
    }
    if (action === 'google/sync' && method === 'POST') {
      const result = await syncReviews(business);
      await processRuns({ userId: user.id, businessId: business.id, origin });
      return result;
    }
    if (action === 'google/reply' && method === 'POST') {
      const review = await getRow('business_reviews', business, body.reviewId);
      if (!review) throw fail('Review not found.', 404);
      await postGoogleReply(business, review, body.text);
      return { ok: true };
    }
    if (action === 'google/disconnect' && method === 'POST') {
      await q(db().from('business_google_tokens').delete().eq('user_id', user.id).eq('business_id', business.id));
      return { ok: true };
    }
    throw fail('Not found', 404);
  }

  async function googleCallback(request, url) {
    const back = (business, status) => new Response(null, {
      status: 302, headers: { Location: business ? `/projects/${business}/reviews?google=${status}` : `/projects?google=${status}`, 'Set-Cookie': `ctrlpanel_gbp=; Path=${GOOGLE_CALLBACK}; HttpOnly; SameSite=Lax; Max-Age=0`, 'Cache-Control': 'no-store' },
    });
    let state;
    try { state = verifyBusinessState(url.searchParams.get('state'), now()); } catch { return back(null, 'error'); }
    const cookie = (request.headers.get('cookie') || '').split(';').map((c) => c.trim()).find((c) => c.startsWith('ctrlpanel_gbp='))?.slice('ctrlpanel_gbp='.length);
    const ok = cookie && cookie.length === state.nonce.length && timingSafeEqual(Buffer.from(cookie), Buffer.from(state.nonce));
    let business;
    try { business = await getBusiness(state.user, state.business); } catch { return back(null, 'error'); }
    if (!ok || url.searchParams.get('error') || !url.searchParams.get('code')) return back(null, 'error');
    try {
      const tokens = await googleJson(GOOGLE_TOKEN, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code: url.searchParams.get('code'), client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: googleRedirect(), grant_type: 'authorization_code' }),
      });
      if (!tokens.access_token || !tokens.refresh_token) return back(business.project_id, 'error');
      const profile = await googleJson(GOOGLE_USERINFO, {}, tokens.access_token).catch(() => ({}));
      await q(db().from('business_google_tokens').upsert({
        business_id: business.id, user_id: business.user_id, google_email: profile.email || null,
        access_token: tokens.access_token, refresh_token: tokens.refresh_token, expires_at: now() + Number(tokens.expires_in || 3600) * 1000,
        account_name: null, location_name: null, location_title: null,
      }, { onConflict: 'business_id' }));
      return back(business.project_id, 'connected');
    } catch {
      return back(business.project_id, 'error');
    }
  }

  async function handle(request) {
    const url = new URL(request.url);
    const { pathname } = url;
    try {
      const form = pathname.match(/^\/api\/public\/forms\/([^/]+)$/);
      if (form) return json(await publicForm(request.method, form[1], request.method === 'POST' ? await request.json().catch(() => ({})) : null, publicOrigin(request)));
      const review = pathname.match(/^\/api\/public\/reviews\/([^/]+)$/);
      if (review) return json(await publicReview(request.method, review[1], request.method === 'POST' ? await request.json().catch(() => ({})) : null));
      if (pathname === GOOGLE_CALLBACK && request.method === 'GET') return googleCallback(request, url);
      if (!pathname.startsWith('/api/business/')) return json({ error: 'Not found' }, 404);
      const header = request.headers.get('authorization') || '';
      const user = header.startsWith('Bearer ') ? await verify(header.slice(7)) : null;
      if (!user?.id) return json({ error: 'Not authenticated' }, 401);
      const result = await signedIn(request, url, pathname.slice('/api/business/'.length), user);
      if (result?.headers) return json(result.body, 200, result.headers);
      return json(result);
    } catch (error) {
      const status = Number(error.status) || 500;
      return json({ error: status === 500 ? 'Something went wrong. Try again.' : error.message, ...(error.code ? { code: error.code } : {}) }, status);
    }
  }

  async function runScheduled(scheduledTime = now()) {
    const minute = new Date(scheduledTime).getUTCMinutes();
    await processRuns({ limit: 100 });
    await deliverMessages({ limit: 100 });
    if (minute < 5) {
      await scanStale();
      const connected = await q(db().from('business_google_tokens').select('business_id,user_id').not('location_name', 'is', null).limit(50));
      for (const row of connected || []) {
        try {
          const business = await getBusiness(row.user_id, row.business_id);
          await syncReviews(business);
        } catch { /* one business failing never stops the others */ }
      }
      await processRuns({ limit: 100 });
    }
  }

  return { handle, runScheduled, processRuns, deliverMessages, fire, syncReviews };
}

let defaultHandler = null;
const handler = () => (defaultHandler ||= createBusinessHandler());
export const handleBusinessRequest = (request) => handler().handle(request);
export async function runScheduledBusiness(scheduledTime) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  await handler().runScheduled(scheduledTime);
}
