import test from 'node:test';
import assert from 'node:assert/strict';
import { taskSources, taskLayout, taskLists, OTHER } from '../src/lib/calendarTasks.js';
import { calendarDays, dateKey, moveCalendar } from '../src/lib/calendarView.js';

const boards = [
  { id: 'work', columns: ['Site', 'Video', 'Done'] },
  { id: 'home', columns: ['Site', 'Finished'] },
];
const project = (id, column, board = 'work') => ({
  id, name: id, status: 'Active', todo_board_id: board, todo_column_name: column,
});
const sources = taskSources([project('a', 'Site'), project('b', 'Video'), project('c', 'Site', 'home'),
  project('old', 'Missing'), project('closed', 'Finished', 'home'), project('none', null)], boards);
const tasks = [
  { id: 1, board_id: 'work', column_name: 'Site', title: 'Publish', due_date: '2026-12-25' },
  { id: 2, board_id: 'work', column_name: 'Video', title: 'Film', due_date: '2026-12-26' },
  { id: 3, board_id: 'home', column_name: 'Site', title: 'Edit' },
  { id: 4, board_id: 'work', column_name: 'Site', title: 'Review', due_date: '2026-12-12' },
  { id: 5, title: 'General' },
];
const lists = (widgets, scope = 'open', query = '') =>
  taskLists(widgets, sources, tasks, { 4: { mins: 30 } }, scope, query, new Date(2026, 11, 18, 23))
    .map(list => list.rows.map(t => t.id));

test('default lists show active projects and leave no open task behind', () => {
  const { widgets } = taskLayout(null, sources);
  assert.deepEqual(widgets, [{ id: 'a' }, { id: 'b' }, { id: OTHER }]);
  assert.deepEqual(lists(widgets), [[4, 1], [2], [3, 5]]);
  assert.deepEqual(taskLayout(null, []).widgets, [{ id: OTHER }]);
});

test('layout reload preserves order, sanitizes sizes and drops missing, duplicate or completed sources', () => {
  const saved = { width: 50, widgets: [null, { id: 'c', width: 500, height: 222 }, { id: 'c' },
    { id: 'a', height: 2000, width: 'bad' }, { id: 'old' }, { id: 'none' }, { id: 'closed' }, { id: 'deleted' }] };
  const layout = taskLayout(saved, sources);
  assert.deepEqual(layout, { width: 292, widgets: [{ id: 'c', width: 500, height: 222 }, { id: 'a', height: 900 }] });
  assert.deepEqual(lists(layout.widgets), [[3], [4, 1]]);
  assert.deepEqual(taskLayout(layout, []).widgets, [{ id: OTHER }]);
  assert.deepEqual(taskLayout(layout, taskSources([project('a', 'Video')], boards)).widgets, [{ id: 'a', height: 900 }]);
  assert.deepEqual(lists([{ id: OTHER }, { id: 'a' }]), [[2, 3, 5], [4, 1]]);
});

test('there is no fixed widget cap and layout updates exclude row data', () => {
  const many = taskSources(Array.from({ length: 80 }, (_, i) => project(String(i), 'Video')), boards);
  const { widgets } = taskLayout({ widgets: many }, many);
  assert.deepEqual(widgets, many.map(({ id }) => ({ id })));
});

test('due soon includes overdue through the seventh local day and unscheduled omits planned work', () => {
  const widgets = [{ id: 'a' }, { id: OTHER }];
  assert.deepEqual(lists(widgets, 'soon'), [[4, 1], []]);
  assert.deepEqual(lists(widgets, 'unplanned'), [[1], [2, 3, 5]]);
  assert.deepEqual(lists(widgets, 'open', ' REv '), [[4], []]);
});

test('day mode stays on the selected local date and crosses month boundaries', () => {
  const date = new Date(2026, 11, 31, 23, 50);
  assert.deepEqual(calendarDays(date, 'Day').map(dateKey), ['2026-12-31']);
  assert.equal(dateKey(moveCalendar(date, 1, 'Day')), '2027-01-01');
  assert.equal(dateKey(moveCalendar(date, -1, 'Day')), '2026-12-30');
});
