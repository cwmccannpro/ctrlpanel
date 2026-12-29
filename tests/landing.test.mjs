import test from 'node:test';
import assert from 'node:assert/strict';
import { BUSINESS_OUTBOUND_ENABLED, hasOutboundSteps, starterAutomations } from '../src/lib/business.js';
import {
  DEALS, EXAMPLES, HOURS, LEAD, MESSAGES, PIPELINE, asItem, dropSlot, minuteOf, newTask, nextSlot, nudge, readTask, replyTitle, sampleEvents, workflows,
} from '../src/lib/landingDemo.js';

const day = new Date(2026, 11, 29);
const place = (tasks, id) => { const start = nextSlot(tasks, id, day); return tasks.map((t) => (t.id === id ? { ...t, start } : t)); };
const overlaps = (a, b) => Date.parse(a.starts_at) < Date.parse(b.ends_at) && Date.parse(b.starts_at) < Date.parse(a.ends_at);

test('the example lines read as tasks with a clean title', () => {
  const [quote, dentist, fittings] = EXAMPLES.map((line) => readTask(line, new Date(2026, 11, 29, 9)));
  assert.deepEqual([quote.title, quote.priority, quote.today], ['Send Marcus the quote', 'High', true]);
  assert.deepEqual([dentist.title, dentist.today], ['Call the dentist', false]);
  assert.deepEqual([fittings.title, fittings.priority, fittings.today], ['Order copper fittings', 'Low', false]);
  assert.equal(readTask('   '), null);
});

test('sent tasks take free gaps, never on top of an event or each other', () => {
  let tasks = MESSAGES.map((message, i) => newTask({ id: `t${i}`, title: replyTitle(message) }));
  for (const { id } of tasks) tasks = place(tasks, id);
  const all = [...sampleEvents(day), ...tasks.filter((t) => t.start).map(asItem)];
  assert.equal(all.length, 10, 'all five fit in the sample day');
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(!overlaps(a, b), `${a.title} overlaps ${b.title}`)));
});

test('dragging and nudging stay inside the visible day', () => {
  const tasks = [newTask({ id: 'a', title: 'A' })];
  for (const raw of [0, 9 * 60 + 7, 24 * 60]) {
    const start = minuteOf(dropSlot(tasks, 'a', day, raw));
    assert.ok(start >= HOURS.start * 60 && start + 30 <= HOURS.end * 60 && start % 15 === 0, String(start));
  }
  const top = nudge(dropSlot(tasks, 'a', day, HOURS.start * 60), -15, day);
  assert.equal(minuteOf(top), HOURS.start * 60);
});

test('a workflow is marked paused exactly when the release gate stops it', () => {
  const shown = workflows();
  assert.equal(shown.length, 6);
  for (const starter of starterAutomations()) {
    const match = shown.find((w) => w.key === starter.key);
    if (match) assert.equal(match.paused, !BUSINESS_OUTBOUND_ENABLED && hasOutboundSteps(starter), starter.key);
  }
  assert.equal(shown.find((w) => w.key === 'quote_follow_up').paused, false);
  assert.ok(!JSON.stringify(shown).includes('{{'), 'every template field is filled in');
});

test('the sample deals sit in real stages and the sample people are not real addresses', () => {
  assert.ok(DEALS.every((deal) => PIPELINE[deal.stage]));
  assert.match(LEAD.email, /@example\.com$/);
});
