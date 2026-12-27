import assert from 'node:assert/strict';
import { test } from 'node:test';
import { call, fixture, OTHER_KEY } from './helpers/widgetFixture.mjs';

const body = (r) => r.json();
const ID = '11111111-2222-4333-8444-555555555555';

test('lists open tasks on the main board only, newest first, without the Done list', async () => {
  const r = await body(await call(fixture(), 'GET', 'tasks'));
  assert.equal(r.board.name, 'CWM');
  assert.deepEqual(r.columns, ['General', 'Content Engine', 'Future']);
  assert.deepEqual(r.tasks.map((t) => t.title), ['Episode idea', 'Fix the garage light', 'Renew passport']);
});

test('an idea lands in the first list by default, or the chosen one, and always belongs to the key owner', async () => {
  const db = fixture();
  const a = await body(await call(db, 'POST', 'tasks', { text: 'Learn to sail', user_id: 'other', board_id: 'theirs' }));
  assert.equal(a.task.column, 'General');
  const saved = db.tables.tasks.find((t) => t.id === a.task.id);
  assert.equal(saved.user_id, 'me'); assert.equal(saved.board_id, 'life');
  assert.equal((await body(await call(db, 'POST', 'tasks', { text: 'Short', column: 'Future' }))).task.column, 'Future');
  const theirs = await body(await call(db, 'POST', 'tasks', { text: 'Mine' }, OTHER_KEY));
  assert.equal(theirs.task.column, 'Backlog');
  assert.equal(db.tables.tasks.find((t) => t.id === theirs.task.id).user_id, 'other');
});

test('@dates use the device’s day and !priority is understood', async () => {
  const r = await body(await call(fixture(), 'POST', 'tasks', { text: 'Call dentist @tomorrow !high', today: '2026-12-31' }));
  assert.equal(r.task.title, 'Call dentist'); assert.equal(r.task.due, '2027-01-01'); assert.equal(r.task.priority, 'High');
});

test('retrying with the same id never saves an idea twice, and never reveals someone else’s task', async () => {
  const db = fixture();
  await call(db, 'POST', 'tasks', { text: 'Once', id: ID });
  const again = await body(await call(db, 'POST', 'tasks', { text: 'Once', id: ID }));
  assert.equal(again.replayed, true); assert.equal(db.writes, 1);
  const other = await call(db, 'POST', 'tasks', { text: 'Once', id: ID }, OTHER_KEY);
  assert.equal(other.status, 409); assert.doesNotMatch(await other.text(), /Once/);
});

test('ticking off moves to Done and can be undone; tasks outside the board are untouchable', async () => {
  const db = fixture();
  const id = db.tables.tasks[0].id;
  assert.equal((await body(await call(db, 'POST', 'move', { id }))).task.column, 'Done');
  assert.equal((await body(await call(db, 'POST', 'move', { id, column: 'General' }))).task.column, 'General');
  for (const i of [4, 5]) assert.equal((await call(db, 'POST', 'move', { id: db.tables.tasks[i].id })).status, 404);
  assert.equal(db.tables.tasks[4].column_name, 'Onyx'); assert.equal(db.tables.tasks[5].column_name, 'Backlog');
});

test('wrong, revoked and nutrition keys are refused before any write', async () => {
  const db = fixture();
  for (const key of ['', 'nope', `ctp_${'a'.repeat(48)}`, `ctpw_${'c'.repeat(48)}`]) {
    assert.equal((await call(db, 'POST', 'tasks', { text: 'x' }, key)).status, 401);
  }
  assert.equal(db.writes, 0);
});

test('bad input is rejected clearly', async () => {
  const db = fixture();
  for (const [b, status] of [[{ text: '  ' }, 400], [{ text: '@today !high' }, 400], [{}, 400], ['nope', 400], ['[]', 400], [{ text: 'x'.repeat(501) }, 400],
    [{ text: 'x'.repeat(9000) }, 413], [{ text: 'x', column: 'Gone' }, 409], [{ text: 'x', id: 'abc' }, 400]]) {
    assert.equal((await call(db, 'POST', 'tasks', b)).status, status);
  }
  assert.equal((await call(db, 'GET', 'other')).status, 404);
  assert.equal(db.writes, 0);
});

test('a database failure is a 503 that leaks no details', async () => {
  const db = fixture(); db.down = true;
  const r = await call(db, 'POST', 'tasks', { text: 'x' });
  assert.equal(r.status, 503); assert.doesNotMatch(await r.text(), /private/);
});
