import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contextText, copyChanges, findVenture, knownFields, ventureFields, withSuggestion } from '../src/lib/ventureContext.js';
import { needsSetup, setupProgress, starterCards } from '../src/lib/velvetSetup.js';
import { ventureRows } from '../src/lib/ventureRows.js';
import { channelGrid } from '../src/lib/channelGrid.js';
import { approvalTimes, dueText, morningPlan, todayActions } from '../src/lib/todayActions.js';
import { defaultProjectTabs, normalizeTabs, projectTabTypes } from '../src/lib/businessTabs.js';
import { projectSections } from '../src/lib/projectSections.js';
import { senderParts } from '../src/lib/senderParts.js';
import { ventureRequest } from '../backend/knowledge.js';

const channel = { id: 'c', name: 'Dark Fables', kind: 'channel', channel: { slug: 'darkfables', platforms: ['youtube', 'x'], perDay: 2, niche: 'Farm horror' } };
const acme = { id: 'a', name: 'Acme', kind: 'business', description: 'Boilers', goal: '' };
const pages = [
  { scope: 'you', project_id: null, fields: { style: 'Short.' } },
  { scope: 'all', project_id: null, fields: { rules: 'Never invent numbers.' } },
  { scope: 'channels', project_id: null, fields: { voice: 'Open fast.', rules: 'No real names.', look: 'Big captions.' } },
  { scope: 'venture', project_id: 'c', fields: { look: 'Ink.', audience: ' ' } },
  { scope: 'venture', project_id: 'a', fields: { offer: 'Fixed in a day.' } },
];

test('a channel uses its own rule, then its settings, then the shared rule', () => {
  const by = Object.fromEntries(ventureFields(channel, pages).map((f) => [f.id, f]));
  assert.deepEqual([by.look.value, by.look.source, by.look.shared], ['Ink.', 'own', 'Big captions.']);
  assert.deepEqual([by.voice.value, by.voice.source], ['Open fast.', 'shared']);
  assert.deepEqual([by.topics.value, by.topics.source], ['Farm horror', 'settings']);
  assert.equal(by.schedule.value, 'YouTube, X. 2 a day.');
  assert.equal(by.audience.source, '', 'blank stays blank');
  assert.equal(knownFields({ ...channel, channel: { ...channel.channel, guessed: true } }).schedule, '', 'defaults are never presented as facts');
});

test('AI reads you, the shared rules and one venture, and never another venture', () => {
  const text = contextText({ pages, project: channel, name: 'Sam' });
  for (const part of ['# You: Sam', 'Never invent numbers.', 'No real names.', '# Channel: Dark Fables', 'Ink.', 'Open fast.']) assert.ok(text.includes(part), part);
  assert.ok(!text.includes('Big captions.'), 'an overridden rule is not sent as well');
  assert.ok(!text.includes('Fixed in a day.') && !text.includes('Boilers'));
  const business = contextText({ pages, project: acme });
  assert.ok(business.includes('Fixed in a day.') && !business.includes('No real names.'));
  assert.equal(contextText({}), '');
});

test('suggestions replace a field, but decisions add up with their date', () => {
  assert.equal(withSuggestion('Old', { field: 'voice', value: ' New ' }, '2026-12-29'), 'New');
  assert.equal(withSuggestion('2026-12-01: A', { field: 'decisions', value: 'B' }, '2026-12-29'), '2026-12-01: A\n2026-12-29: B');
  assert.deepEqual(copyChanges({ voice: 'V', look: 'L', decisions: 'D' }, { look: 'Mine' }), { voice: { from: '', to: 'V' } });
});

test('a venture is found by id, folder or exact name, never by a guess', () => {
  const list = [channel, acme, { ...acme, id: 'b' }];
  assert.equal(findVenture(list, 'DarkFables').project, channel);
  assert.equal(findVenture(list, 'dark').project, null);
  assert.equal(findVenture(list, 'acme').matches.length, 2);
  assert.equal(findVenture(list, 'b').project.id, 'b');
});

/** The few query shapes ventureRequest uses, with the owner filter really applied. */
function fakeDb(rows) {
  const from = (table) => {
    const where = [];
    const list = () => (rows[table] || []).filter((r) => where.every(([k, v]) => r[k] === v));
    const q = { select: () => q, order: () => q, limit: () => q, eq: (k, v) => { where.push([k, v]); return q; },
      maybeSingle: async () => ({ data: list()[0] || null }), insert: async (row) => { rows[table].push(row); return {}; }, then: (done) => done({ data: list() }) };
    return q;
  };
  return { from };
}

test('Claude or Codex can read one venture and suggest a rule, only inside the key owner’s account', async () => {
  const key = 'ctpk_' + 'a'.repeat(48);
  const { createHash } = await import('node:crypto');
  const own = (r) => ({ ...r, user_id: 'me' });
  const rows = { knowledge_api_keys: [{ key_hash: createHash('sha256').update(key).digest('hex'), user_id: 'me' }], projects: [own(channel), { ...acme, user_id: 'other' }],
    context_pages: [...pages.slice(0, 4).map(own), { ...pages[4], user_id: 'other' }], profiles: [{ id: 'me', full_name: 'Sam' }], context_suggestions: [] };
  const call = (method, query, body, auth = key) => ventureRequest(method, new URL('https://x.test/api/knowledge/venture' + query), new Headers({ authorization: 'Bearer ' + auth }), body, fakeDb(rows));
  const read = await call('GET', '?venture=darkfables');
  assert.equal(read.context, contextText({ pages, project: channel, name: 'Sam' }), 'the same text the preview shows');
  assert.deepEqual((await call('GET', '')).ventures.map((v) => v.name), ['Dark Fables']);
  await assert.rejects(call('GET', '?venture=Acme'), { status: 404 });
  await assert.rejects(call('GET', '', undefined, 'ctpk_' + 'b'.repeat(48)), { status: 401 });
  assert.equal((await call('POST', '', { venture: 'Dark Fables', field: 'voice', value: 'Whisper' })).status, 'waiting');
  await call('POST', '', { venture: 'Dark Fables', field: 'voice', value: 'Whisper' });
  assert.deepEqual(rows.context_suggestions, [{ user_id: 'me', project_id: 'c', field: 'voice', value: 'Whisper' }]);
  assert.equal(rows.context_pages[3].fields.voice, undefined, 'nothing changes until it is saved in Today');
  for (const bad of [{ field: 'offer', value: 'x' }, { field: 'voice', value: ' ' }, { field: 'voice', value: 'x'.repeat(6001) }]) await assert.rejects(call('POST', '', { venture: 'Dark Fables', ...bad }), { status: 400 });
});

test('setup runs once for new accounts and never traps someone who reopens it', () => {
  const fresh = { user_metadata: { velvet_setup: true } };
  const old = { app_metadata: { provider: 'email' }, user_metadata: {} };
  assert.equal(needsSetup(fresh, undefined), true);
  assert.equal(needsSetup(old, undefined), false);
  assert.deepEqual(setupProgress(fresh, {}, 1, 4), { step: 1, finished: false });
  assert.deepEqual(setupProgress(fresh, { step: 3 }, 4, 4), { step: 0, finished: true, starter: true });
  for (const [user, saved] of [[old, {}], [fresh, { finished: true, step: 0 }]]) {
    const next = setupProgress(user, saved, 2, 4);
    assert.equal(needsSetup(user, next), false);
    assert.equal(next.starter, undefined, 'no first steps for an account already in use');
  }
});

test('a new account starts with a few real first steps, each gone once done', () => {
  const input = { setup: { starter: true }, projects: [channel], businesses: [{ id: 'z' }] };
  assert.deepEqual(starterCards(input).map((c) => c.start), ['task', 'lead', 'video']);
  assert.deepEqual(starterCards({ ...input, tasks: [{}], contacts: [{}], videos: [{}] }).map((c) => c.start), ['profile']);
  assert.deepEqual(starterCards({ ...input, tasks: [{}], contacts: [{}], videos: [{}], pages: [{ project_id: 'c' }] }), []);
  assert.deepEqual(starterCards({ ...input, setup: {} }), []);
});

test('Today weighs priority, names the delay and spaces approvals a day apart', () => {
  const day = '2026-12-29';
  const now = +new Date(2026, 11, 29, 12);
  assert.deepEqual([dueText(day, day), dueText('2026-12-28', day), dueText('2026-12-20', day), dueText('2026-12-30', day)], ['Due today', '1 day late', '9 days late', 'Due tomorrow']);
  const cards = todayActions({ day, now, projects: [channel], pages, suggestions: [{ id: 's', project_id: 'c', field: 'look', value: 'Woodcut.', created_at: day }, { id: 'gone', project_id: 'zz', field: 'look', value: 'x' }],
    tasks: [{ id: '1', title: 'Normal', due_date: day }, { id: '2', title: 'Urgent', due_date: day, priority: 'Urgent' }, { id: '3', title: 'Someday' }, { id: '4', title: 'Big one', priority: 'High' }],
    deals: [{ id: 'd', title: 'Refit', stage: 'Quoted', next_step_date: '2027-01-09' }], documents: [{ id: 'q', deal_id: 'd', kind: 'Proposal', recipient: 'Lee', opened_at: new Date(now - 3 * 86400000).toISOString() }],
    videos: [{ id: 'v', project_id: 'c', title: 'Late one', stage: 'Scheduled', scheduled_at: new Date(now - 3600000).toISOString() }], schedule: { updated: new Date(now - 5 * 86400000).toISOString(), byChannel: { c: { late: 4 } } } });
  assert.deepEqual(cards.map((c) => c.id.split(':').slice(0, 2).join(':')), ['late:v', 'document:q', 'task:2', 'task:1', 'rule:s', 'task:4']);
  assert.deepEqual([cards[4].current, cards[4].next], ['Ink.', 'Woodcut.']);
  assert.deepEqual(morningPlan(cards, { 2: true }).map((t) => t.id), ['1', '4']);
  const start = new Date(2026, 11, 30, 9);
  const times = approvalTimes([{ id: 'x', project_id: 'c' }, { id: 'y', project_id: 'c' }, { id: 'z', project_id: 'a' }], start, now);
  assert.deepEqual([times.x, times.y, times.z].map((t) => new Date(t).getDate()), [30, 31, 30]);
});

test('Ventures puts what needs you first and Studio shows gaps', () => {
  const signals = { c: { health: 'open', open: 1, overdue: 0, dueSoon: 0 }, a: { health: 'overdue', open: 2, overdue: 1, dueSoon: 0, nextTask: { title: 'Call', due_date: '2026-12-28' } } };
  const rows = ventureRows({ projects: [channel, acme], signals, videos: [{ project_id: 'c', stage: 'Needs approval' }], day: '2026-12-29' });
  assert.deepEqual(rows.map((r) => r.project.id), ['a', 'c']);
  assert.equal(rows[0].next, 'Call · 1 day late');
  assert.deepEqual(rows[1].figures.map((f) => `${f.value} ${f.label}`), ['1 to approve', '1 open']);
  const now = Date.now();
  const linked = { ...channel, channel: { ...channel.channel, accounts: { youtube: ['y1'] } } };
  const [row] = channelGrid({ projects: [linked, acme], now, accounts: [{ id: 'y1', platform: 'youtube' }, { id: 'y2', platform: 'youtube' }], videos: [{ project_id: 'c', title: 'Next', stage: 'Scheduled', scheduled_at: new Date(now + 9e6).toISOString() }], schedule: { updated: new Date(now - 9 * 86400000).toISOString(), byChannel: { c: { late: 3 } } } });
  assert.equal(row.next.title, 'Next');
  assert.equal(row.late, 0, 'an old schedule file is not evidence');
  assert.deepEqual(row.platforms.map((p) => [p.id, p.used, p.accounts.length]), [['youtube', true, 1], ['tiktok', false, 0], ['instagram', false, 0], ['x', true, 0]]);
});

test('channels and projects choose their own tabs, and inbox senders become leads', () => {
  const ids = (kind, tabs) => projectSections({ kind }, tabs).map((s) => s.id);
  assert.deepEqual(ids('channel', [{ id: 'marketing', label: 'Growth' }, { id: 'channel' }, { id: 'reviews' }]), ['', 'marketing', 'channel']);
  assert.deepEqual(ids('project', [{ id: 'channel' }, { id: 'tasks' }]), ['', 'tasks'], 'the channel tab only fits a channel');
  assert.equal(projectSections({ kind: 'channel' }, [{ id: 'marketing', label: 'Growth' }])[1].label, 'Growth');
  assert.equal(projectSections({ kind: 'business' }, [{ id: 'crm' }, { id: 'context' }])[2].label, 'Knowledge');
  assert.deepEqual(normalizeTabs(undefined, defaultProjectTabs('project'), projectTabTypes('project')).map((t) => t.id), ['contacts', 'excalidraw', 'context']);
  assert.deepEqual(senderParts('"Pat Moss" <pat@example.com>'), { name: 'Pat Moss', reach: 'pat@example.com' });
  assert.deepEqual(senderParts('+1 518 555 0142'), { name: '+1 518 555 0142', reach: '+1 518 555 0142' });
  assert.deepEqual(senderParts('pat.moss'), { name: 'pat.moss', reach: '' });
});
