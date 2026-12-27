import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import {
  DEFAULT_STAGES, STEP_TYPES, TRIGGERS, businessDay, businessStats, isEmail, matchesTrigger, needsAttention, newFormSlug,
  newReviewToken, normalizePhone, outsideQuietHours, renderTemplate, staleDeals, starterAutomations, validateSubmission, waitMs,
} from '../src/lib/business.js';
import { createBusinessHandler, signBusinessState, verifyBusinessState } from '../backend/business.js';

/* ---------------- pure rules ---------------- */

test('starter automations only use triggers and steps the engine knows', () => {
  const keys = new Set();
  for (const a of starterAutomations()) {
    assert.ok(TRIGGERS[a.trigger.type], a.trigger.type);
    for (const step of a.steps) assert.ok(STEP_TYPES[step.type], step.type);
    assert.ok(!keys.has(a.key));
    keys.add(a.key);
  }
  const reviewStep = starterAutomations().find((a) => a.key === 'review_request').steps.find((s) => s.type === 'send_review_request');
  assert.match(reviewStep.body, /\{\{review_link\}\}/);
});

test('templates fill merge fields and drop unknown ones', () => {
  const out = renderTemplate('Hi {{contact.first_name}} from {{ business.name }} {{nope}}{{review_link}}', {
    contact: { name: 'Dana Smith' }, business: { name: 'Acme Plumbing' }, links: { review: 'https://x/r/abc' },
  });
  assert.equal(out, 'Hi Dana from Acme Plumbing https://x/r/abc');
  assert.equal(renderTemplate('Hi {{contact.first_name}}', { contact: {} }), 'Hi there');
});

test('phones normalise to E.164 and emails are checked', () => {
  assert.equal(normalizePhone('(555) 123-4567'), '+15551234567');
  assert.equal(normalizePhone('1 555 123 4567'), '+15551234567');
  assert.equal(normalizePhone('+44 20 7946 0958'), '+442079460958');
  assert.equal(normalizePhone('12345'), null);
  assert.ok(isEmail('a@b.co'));
  assert.ok(!isEmail('a@b'));
});

test('form submissions need a name and a way to reply', () => {
  assert.equal(validateSubmission(undefined, { name: 'Dana' }).ok, false);
  const ok = validateSubmission(undefined, { name: ' Dana ', phone: '555-123-4567', email: 'Dana@Example.com' });
  assert.equal(ok.ok, true);
  assert.equal(ok.values.phone, '+15551234567');
  assert.equal(ok.values.email, 'dana@example.com');
  assert.equal(validateSubmission(undefined, { name: 'D', email: 'bad' }).errors.email, 'Enter a valid email.');
});

test('stage triggers can name one stage; disabled automations never match', () => {
  assert.ok(matchesTrigger({ enabled: true, trigger: { type: 'deal_stage_changed', stage: 'Booked' } }, { type: 'deal_stage_changed', stage: 'Booked' }));
  assert.ok(!matchesTrigger({ enabled: true, trigger: { type: 'deal_stage_changed', stage: 'Booked' } }, { type: 'deal_stage_changed', stage: 'Quoted' }));
  assert.ok(matchesTrigger({ enabled: true, trigger: { type: 'deal_stage_changed' } }, { type: 'deal_stage_changed', stage: 'Quoted' }));
  assert.ok(!matchesTrigger({ enabled: false, trigger: { type: 'form_submitted' } }, { type: 'form_submitted' }));
  assert.equal(waitMs({ days: 1, hours: 2 }), 26 * 3600000);
});

test('texts wait for the end of quiet hours in the business time zone', () => {
  // 11 PM in New York (04:00 UTC) → 8 AM New York (13:00 UTC)
  const at = outsideQuietHours(Date.parse('2026-12-21T04:00:00Z'), 'America/New_York');
  assert.equal(at.toISOString(), '2026-12-21T13:00:00.000Z');
  const day = Date.parse('2026-12-21T18:00:00Z');
  assert.equal(outsideQuietHours(day, 'America/New_York').getTime(), day);
  assert.equal(businessDay(Date.parse('2026-12-22T02:00:00Z'), 'America/New_York'), '2026-12-21');
  assert.equal(businessDay(Date.parse('2026-12-22T02:00:00Z'), 'America/New_York', 1), '2026-12-22');
});

test('needs-you ranks bad reviews and new leads first, and stats add up', () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  const b = { id: 'b1', project_id: 'p1', settings: { stages: DEFAULT_STAGES } };
  const data = {
    businesses: [b],
    contacts: [{ id: 'c1', business_id: 'b1', name: 'Dana' }, { id: 'c2', business_id: 'b1', name: 'Lee' }],
    deals: [
      { id: 'd1', business_id: 'b1', contact_id: 'c1', stage: 'New lead', value: 500, created_at: '2026-12-20T00:00:00Z', stage_changed_at: '2026-12-20T00:00:00Z' },
      { id: 'd2', business_id: 'b1', contact_id: 'c2', stage: 'Quoted', value: 1000, created_at: '2026-11-01T00:00:00Z', stage_changed_at: '2026-12-01T00:00:00Z' },
      { id: 'd3', business_id: 'b1', contact_id: 'c2', stage: 'Won', value: 800, created_at: '2026-11-01T00:00:00Z', won_at: '2026-12-15T00:00:00Z' },
    ],
    activities: [],
    reviews: [{ id: 'r1', business_id: 'b1', rating: 2, author: 'Sam', reply_status: 'none' }, { id: 'r2', business_id: 'b1', rating: 5, reply_status: 'posted', reply: 'Thanks' }],
    requests: [], messages: [],
  };
  const items = needsAttention(data, now);
  assert.deepEqual(items.map((i) => i.kind), ['review', 'lead', 'stale']);
  assert.equal(staleDeals(data.deals, now).length, 1);
  const stats = businessStats(data, { now });
  assert.equal(stats.pipeline, 1500);
  assert.equal(stats.won, 800);
  assert.equal(stats.rating, 3.5);
  assert.equal(stats.unanswered, 1);
});

test('public slugs and tokens fit the database checks', () => {
  assert.match(newFormSlug('Acme Plumbing & Heating'), /^[a-z0-9-]{6,64}$/);
  assert.match(newReviewToken(), /^[A-Za-z0-9_-]{20,64}$/);
});

/* ---------------- a small in-memory Supabase ---------------- */

function fakeDb(seed = {}) {
  const tables = new Map(Object.entries(seed).map(([k, v]) => [k, v.map((r) => ({ ...r }))]));
  const rows = (t) => { if (!tables.has(t)) tables.set(t, []); return tables.get(t); };
  const defaults = { id: () => randomUUID(), created_at: () => new Date().toISOString() };
  function builder(table) {
    const filters = [];
    let op = 'select';
    let payload;
    let returning = false;
    let single = null;
    let limitN = Infinity;
    let offset = 0;
    let includeAutomation = false;
    let order = null;
    let conflict = null;
    const matches = (r) => filters.every((f) => f(r));
    const api = {
      select(fields) {
        if (op !== 'select') returning = true;
        includeAutomation = fields?.includes('business_automations(steps)');
        return api;
      },
      range(start, end) { offset = start; limitN = end - start + 1; return api; },
      insert(v) { op = 'insert'; payload = Array.isArray(v) ? v : [v]; return api; },
      update(v) { op = 'update'; payload = v; return api; },
      upsert(v, o) { op = 'upsert'; payload = v; conflict = o?.onConflict; return api; },
      delete() { op = 'delete'; return api; },
      eq(c, v) { filters.push((r) => r[c] === v); return api; },
      neq(c, v) { filters.push((r) => r[c] !== v); return api; },
      lte(c, v) { filters.push((r) => r[c] != null && String(r[c]) <= String(v)); return api; },
      gte(c, v) { filters.push((r) => r[c] != null && String(r[c]) >= String(v)); return api; },
      in(c, v) { filters.push((r) => v.includes(r[c])); return api; },
      not(c, o, v) {
        if (o === 'is') filters.push((r) => r[c] != null);
        else if (o === 'in') { const list = v.replace(/[()"]/g, '').split(','); filters.push((r) => !list.includes(r[c])); }
        return api;
      },
      order(c, o) { order = [c, o?.ascending !== false]; return api; },
      limit(n) { limitN = n; return api; },
      maybeSingle() { single = 'maybe'; return api; },
      single() { single = 'one'; return api; },
      then(resolve, reject) { try { resolve(run()); } catch (e) { reject(e); } },
    };
    function run() {
      const list = rows(table);
      let out;
      if (op === 'insert') {
        out = payload.map((r) => {
          const row = { id: defaults.id(), created_at: defaults.created_at(), ...r };
          if (table === 'business_automations') row.runs ??= 0;
          if (table === 'business_messages') row.attempts ??= 0;
          list.push(row);
          return row;
        });
      } else if (op === 'upsert') {
        const existing = list.find((r) => r[conflict] === payload[conflict]);
        if (existing) Object.assign(existing, payload); else list.push({ ...payload });
        out = [existing || payload];
      } else if (op === 'update') {
        out = list.filter(matches);
        for (const r of out) Object.assign(r, payload);
      } else if (op === 'delete') {
        out = list.filter(matches);
        tables.set(table, list.filter((r) => !matches(r)));
      } else {
        out = list.filter(matches);
        if (order) out = [...out].sort((a, b) => (String(a[order[0]]) < String(b[order[0]]) ? -1 : 1) * (order[1] ? 1 : -1));
        out = out.slice(offset, offset + limitN);
        if (includeAutomation) out = out.map(r => ({ ...r, business_automations: rows('business_automations').find(a => a.id === r.automation_id) }));
      }
      out = out.map((r) => ({ ...r }));
      if (single === 'maybe') return { data: out[0] || null, error: null };
      if (single === 'one') return out.length ? { data: out[0], error: null } : { data: null, error: { message: 'no rows' } };
      return { data: out, error: null };
    }
    return api;
  }
  return {
    tables, rows,
    from: (t) => builder(t),
    auth: { admin: { getUserById: async (id) => ({ data: { user: { id, email: 'owner@example.com' } } }) } },
  };
}

const OWNER = 'u-owner';
const OTHER = 'u-other';
function world() {
  const business = { id: randomUUID(), user_id: OWNER, project_id: 'p1', name: 'Acme Plumbing', timezone: 'America/New_York', settings: { stages: DEFAULT_STAGES }, review_url: 'https://g.page/r/acme/review', phone: '+15550000000' };
  const db = fakeDb({
    businesses: [business],
    projects: [{ id: 'p1', user_id: OWNER, name: 'Acme', todo_board_id: 'board1', todo_column_name: 'Acme Plumbing' }],
    business_forms: [{ id: 'f1', user_id: OWNER, business_id: business.id, slug: 'acme-abc12345', name: 'Contact us', fields: [], active: true }],
    business_automations: starterAutomations().map((a) => ({ ...a, id: randomUUID(), user_id: OWNER, business_id: business.id, runs: 0 })),
  });
  return { business, db };
}
const sent = [];
const fetcher = async (url, init) => {
  sent.push({ url: String(url), init });
  if (String(url).includes('resend')) return new Response(JSON.stringify({ id: 'em_1' }), { status: 200 });
  if (String(url).includes('twilio')) return new Response(JSON.stringify({ sid: 'SM1' }), { status: 201 });
  return new Response('{}', { status: 404 });
};
const daytime = () => Date.parse('2026-12-21T17:00:00Z'); // noon in New York
const verify = async (token) => (token === 'owner' ? { id: OWNER, email: 'owner@example.com' } : token === 'other' ? { id: OTHER } : null);
const req = (path, { method = 'GET', body, token } = {}) => new Request(`https://app.test${path}`, {
  method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
});

function withEnv(t, values) {
  const old = {};
  for (const [k, v] of Object.entries(values)) { old[k] = process.env[k]; if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  t.after(() => { for (const [k, v] of Object.entries(old)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });
}

/* ---------------- engine ---------------- */

test('default release blocks outbound activity, even with provider keys and existing pending work', async (t) => {
  withEnv(t, { RESEND_API_KEY: 'fake', BUSINESS_EMAIL_FROM: 'notify@example.com', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'fake', TWILIO_FROM_NUMBER: '+15551110000' });
  const { business, db } = world();
  const calls = [];
  const handler = createBusinessHandler({ database: db, verify, now: daytime, fetcher: async url => {
    calls.push(url);
    throw new Error('Unexpected outbound request');
  } });
  const post = (path, body) => handler.handle(req('/api/business/' + path, { method: 'POST', token: 'owner', body: { businessId: business.id, ...body } }));
  const setup = await (await handler.handle(req('/api/business/setup', { token: 'owner' }))).json();
  assert.equal(setup.outboundEnabled, false);
  const lead = await handler.handle(req('/api/public/forms/acme-abc12345', {
    method: 'POST', body: { name: 'Dana', email: 'dana@example.com', phone: '555 123 4567', outboundEnabled: true },
  }));
  assert.equal(lead.status, 200);
  const [contact] = db.rows('business_contacts');
  assert.equal(db.rows('business_deals')[0].stage, DEFAULT_STAGES[0]);
  for (const action of ['send', 'review-request', 'google/reply']) {
    const response = await post(action, { contactId: contact.id, channel: 'sms', body: 'Hello', outboundEnabled: true });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, 'outbound_disabled');
  }
  const scope = { business_id: business.id, user_id: OWNER };
  const review = db.rows('business_automations').find(a => a.key === 'review_response');
  review.steps = [{ type: 'draft_review_reply', autoPostMin: 4 }];
  assert.deepEqual(await handler.fire(business, { type: 'review_received' }), []);
  assert.deepEqual(await handler.fire(business, { type: 'deal_won' }, { contact_id: contact.id }), []);
  assert.equal(db.rows('business_automation_runs').length, 0);
  assert.equal(db.rows('business_messages').length, 0);
  const due = new Date(daytime() - 1000).toISOString();
  const pending = { ...scope, id: randomUUID(), automation_id: db.rows('business_automations').find(a => a.key === 'review_request').id,
    contact_id: contact.id, step_index: 1, status: 'waiting', run_at: due };
  db.rows('business_automation_runs').push({ ...pending });
  const queued = { ...scope, id: randomUUID(), status: 'queued', channel: 'email', send_after: due, attempts: 1 };
  db.rows('business_messages').push({ ...queued });
  assert.deepEqual(await (await post('run', {})).json(), { runs: 0, sent: 0 });
  await handler.runScheduled(daytime());
  assert.deepEqual(db.rows('business_messages'), [queued]);
  assert.deepEqual(db.rows('business_automation_runs'), [pending]);
  assert.deepEqual(db.rows('business_review_requests'), []);
  assert.deepEqual(calls, []);
  await handler.fire(business, { type: 'review_low_score' }, { contact_id: contact.id });
  await handler.processRuns({ limit: 1 });
  assert.equal(db.rows('tasks').length, 1, 'internal follow-up tasks still run');
});

test('a lead form creates the contact and deal, texts and emails them, adds a task to the project list and moves the deal', async (t) => {
  withEnv(t, { RESEND_API_KEY: 're_test', BUSINESS_EMAIL_FROM: 'notify@mail.example.com', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM_NUMBER: '+15551110000', FRONTEND_URL: 'https://app.test' });
  sent.length = 0;
  const { business, db } = world();
  const handler = createBusinessHandler({ database: db, fetcher, now: daytime, verify, outboundEnabled: true });
  const res = await handler.handle(req('/api/public/forms/acme-abc12345', { method: 'POST', body: { name: 'Dana Smith', email: 'dana@example.com', phone: '555 123 4567', message: 'Leaky sink' } }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ok, true);

  const [contact] = db.rows('business_contacts');
  assert.equal(contact.phone, '+15551234567');
  const [deal] = db.rows('business_deals');
  assert.equal(deal.stage, 'Contacted', 'Speed to lead moves the deal');
  const task = db.rows('tasks')[0];
  assert.equal(task.board_id, 'board1');
  assert.equal(task.column_name, 'Acme Plumbing');
  assert.equal(task.title, 'Reply to Dana Smith');
  assert.equal(task.priority, 'High');
  assert.equal(task.due_date, '2026-12-21');
  assert.equal(deal.task_id, task.id, 'the deal links its task');
  const messages = db.rows('business_messages');
  assert.deepEqual(messages.map((m) => [m.channel, m.status]).sort(), [['email', 'sent'], ['sms', 'sent']]);
  assert.ok(sent.some((s) => s.url.includes('api.resend.com')));
  assert.ok(sent.some((s) => s.url.includes('api.twilio.com')));
  assert.ok(db.rows('business_activities').some((a) => a.kind === 'form' && a.body.includes('Leaky sink')));
  assert.equal(db.rows('business_automation_runs').every((r) => r.status === 'done'), true);
  assert.equal(business.user_id, OWNER);
});

test('the honeypot swallows bots and unknown slugs are 404', async () => {
  const { db } = world();
  const handler = createBusinessHandler({ database: db, fetcher, now: daytime, verify });
  const bot = await handler.handle(req('/api/public/forms/acme-abc12345', { method: 'POST', body: { name: 'x', email: 'x@y.co', website: 'spam' } }));
  assert.equal(bot.status, 200);
  assert.equal(db.rows('business_contacts').length, 0);
  assert.equal((await handler.handle(req('/api/public/forms/nope-0000000'))).status, 404);
});

test('without provider keys messages are marked skipped, never silently retried', async (t) => {
  withEnv(t, { RESEND_API_KEY: undefined, TWILIO_ACCOUNT_SID: undefined, TWILIO_AUTH_TOKEN: undefined });
  const { db } = world();
  const handler = createBusinessHandler({ database: db, fetcher, now: daytime, verify, outboundEnabled: true });
  await handler.handle(req('/api/public/forms/acme-abc12345', { method: 'POST', body: { name: 'Lee', email: 'lee@example.com' } }));
  const messages = db.rows('business_messages');
  const email = messages.find((m) => m.channel === 'email');
  assert.equal(email.status, 'skipped');
  assert.match(email.error, /not set up/);
  assert.equal(messages.find((m) => m.channel === 'sms').error, 'No mobile number on file');
});

test('winning a deal waits two hours, then sends a review request whose page logs a low score and creates a task', async (t) => {
  withEnv(t, { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM_NUMBER: '+15551110000', FRONTEND_URL: 'https://app.test' });
  const { business, db } = world();
  let clock = daytime();
  const handler = createBusinessHandler({ database: db, fetcher, now: () => clock, verify, outboundEnabled: true });
  const contact = { id: randomUUID(), user_id: OWNER, business_id: business.id, name: 'Sam Lee', phone: '+15552223333' };
  const deal = { id: randomUUID(), user_id: OWNER, business_id: business.id, contact_id: contact.id, stage: 'Won', stage_changed_at: new Date(clock).toISOString() };
  db.rows('business_contacts').push(contact);
  db.rows('business_deals').push(deal);

  const res = await handler.handle(req('/api/business/event', { method: 'POST', token: 'owner', body: { businessId: business.id, type: 'deal_stage_changed', dealId: deal.id } }));
  assert.equal(res.status, 200);
  assert.equal(db.rows('business_review_requests').length, 0, 'waits first');
  clock += 2 * 3600000 + 1000;
  await handler.runScheduled(clock);
  const [request] = db.rows('business_review_requests');
  assert.ok(request, 'request created after the wait');
  const sms = db.rows('business_messages').find((m) => m.channel === 'sms');
  assert.ok(sms.body.includes(`https://app.test/r/${request.token}`));

  const page = await (await handler.handle(req(`/api/public/reviews/${request.token}`))).json();
  assert.equal(page.business, 'Acme Plumbing');
  assert.equal(page.review_url, 'https://g.page/r/acme/review');
  await handler.handle(req(`/api/public/reviews/${request.token}`, { method: 'POST', body: { score: 2, feedback: 'Late and messy' } }));
  const saved = db.rows('business_review_requests')[0];
  assert.equal(saved.score, 2);
  assert.equal(saved.feedback, 'Late and messy');
  assert.ok(db.rows('tasks').some((task) => task.priority === 'Urgent' && task.title === 'Call Sam Lee about their feedback'));
});

test('signed-in routes need a session and never reach another owner\'s business', async () => {
  const { business, db } = world();
  const handler = createBusinessHandler({ database: db, fetcher, now: daytime, verify });
  assert.equal((await handler.handle(req('/api/business/setup'))).status, 401);
  const other = await handler.handle(req('/api/business/event', { method: 'POST', token: 'other', body: { businessId: business.id, type: 'contact_created' } }));
  assert.equal(other.status, 404);
  const badEvent = await handler.handle(req('/api/business/event', { method: 'POST', token: 'owner', body: { businessId: business.id, type: 'review_received' } }));
  assert.equal(badEvent.status, 400, 'the browser cannot fake server-only events');
});

test('Google review sync imports new reviews once and drafts replies through the AI lease', async (t) => {
  withEnv(t, { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', ANTHROPIC_API_KEY: undefined });
  const { business, db } = world();
  db.rows('business_google_tokens').push({ business_id: business.id, user_id: OWNER, access_token: 'at', refresh_token: 'rt', expires_at: daytime() + 3600000, account_name: 'accounts/1', location_name: 'locations/9' });
  const google = async (url) => {
    if (String(url).includes('/accounts/1/locations/9/reviews')) {
      return new Response(JSON.stringify({ reviews: [
        { reviewId: 'g1', reviewer: { displayName: 'Pat' }, starRating: 'FIVE', comment: 'Great work', createTime: '2026-12-20T10:00:00Z' },
        { reviewId: 'g2', reviewer: { displayName: 'Kim' }, starRating: 'FOUR', comment: 'Good', createTime: '2026-12-19T10:00:00Z', reviewReply: { comment: 'Thanks Kim', updateTime: '2026-12-19T12:00:00Z' } },
      ] }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };
  const drafts = [];
  const handler = createBusinessHandler({ database: db, fetcher: google, now: daytime, verify, generate: async (system, prompt) => { drafts.push(prompt); return 'Thanks so much, Pat!'; } });
  const first = await handler.syncReviews(business);
  assert.equal(first.synced, 2);
  await handler.processRuns();
  const reviews = db.rows('business_reviews');
  const pat = reviews.find((r) => r.external_id === 'g1');
  assert.equal(pat.rating, 5);
  assert.equal(pat.draft_reply, 'Thanks so much, Pat!');
  assert.equal(pat.reply_status, 'drafted');
  assert.equal(reviews.find((r) => r.external_id === 'g2').reply_status, 'posted');
  assert.equal(drafts.length, 1, 'only the unanswered review is drafted');
  assert.equal((await handler.syncReviews(business)).synced, 0, 'a second sync adds nothing');
});

test('Google sign-in state is signed and expires', (t) => {
  withEnv(t, { BUSINESS_OAUTH_SECRET: 'secret' });
  const state = signBusinessState({ user: 'u', business: 'b', nonce: 'n', exp: Date.now() + 1000 });
  assert.equal(verifyBusinessState(state).business, 'b');
  assert.throws(() => verifyBusinessState(`${state}x`));
  assert.throws(() => verifyBusinessState(signBusinessState({ user: 'u', business: 'b', nonce: 'n', exp: Date.now() - 1 })));
});
