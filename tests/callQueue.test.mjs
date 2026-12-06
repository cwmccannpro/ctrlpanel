import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CALL_OUTCOMES, callDay, callWrite, sheetCalls, withCallOutcome } from '../src/lib/callQueue.js';

const today = '2026-12-06';
const headers = ['Business', 'Phone', 'Next Follow-up Date', 'Priority', 'Last Touch', 'Next Step', 'Call Outcome', 'Do Not Contact'];
const row = (index, name, due = '', priority = '', last = '', step = '', outcome = '', optOut = 'FALSE', phone = '212-555-0123') =>
  ({ row: index, cells: [name, phone, due, priority, last, step, outcome, optOut] });

test('the queue ranks due calls, fills from callable new leads, and skips future, closed and opted-out leads', () => {
  const data = { headers, rows: [
    row(2, 'New'),
    row(3, 'Overdue', '12/1/26', 'Medium', '11/28/2026', 'Ask for owner'),
    row(4, 'Due today', today, 'High'),
    row(5, 'Later', '2026-12-07'),
    row(6, 'Closed', '', '', '', '', 'Not interested'),
    row(7, 'Opt-out', today, 'Urgent', '', '', '', 'TRUE'),
    row(8, 'Already reached', today, 'Urgent', today),
    row(9, 'No telephone', '', '', '', '', '', '', 'n/a'),
    row(10, 'Malformed due date', '2026-02-30'),
  ] };
  const queue = sheetCalls(data, today);
  assert.deepEqual(queue.map((lead) => lead.name), ['Due today', 'Overdue', 'New']);
  assert.equal(queue[1].lastTouch, '11/28/2026');
  assert.equal(queue[1].nextStep, 'Ask for owner');
  assert.equal(queue[1].href, 'tel:2125550123');
  assert.equal(sheetCalls({ headers: ['Notes'], rows: [] }, today), null);
});

test('outcomes reuse existing columns and move leads out of today’s queue', () => {
  const data = { headers, rows: [row(2, 'Ada', today)] };
  assert.deepEqual(CALL_OUTCOMES.map(({ label }) => callWrite(headers, label, today).due), [
    '2026-12-07', '2026-12-08', '2026-12-13', '',
  ]);
  for (const { label } of CALL_OUTCOMES) {
    const write = callWrite(headers, label, today);
    assert.deepEqual(write.additions, []);
    const saved = withCallOutcome(data, 2, write);
    assert.equal(saved.rows[0].cells[6], label);
    assert.equal(saved.rows[0].cells[4], today);
    assert.deepEqual(sheetCalls(saved, today), []);
    assert.equal(sheetCalls(saved, '2026-12-13').length, label === 'Not interested' ? 0 : 1);
  }
  assert.equal(callDay(new Date('2026-12-07T03:59:00Z')), today);
});
