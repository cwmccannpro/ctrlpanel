import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  filterProjects, overviewTotals, projectActivity, projectColor, projectSignals, projectsPreferences,
  signalOf, sortProjects, statusCounts, togglePinned,
} from '../src/lib/projectsOverview.js';

const today = '2026-12-06';
const boards = [{ id: 'b1', columns: ['Launch', 'Ops', 'Done'] }];
const projects = [
  { id: 'p1', name: 'Launch', status: 'Active', todo_board_id: 'b1', todo_column_name: 'Launch', created_at: '2026-11-01T00:00:00Z', description: 'Website relaunch' },
  { id: 'p2', name: 'Ops', status: 'Paused', todo_board_id: 'b1', todo_column_name: 'Ops', created_at: '2026-11-05T00:00:00Z' },
  { id: 'p3', name: 'Archive', status: 'Complete', created_at: '2026-10-01T00:00:00Z' },
  { id: 'p4', name: 'Idea', status: 'weird', created_at: '2026-11-20T00:00:00Z', goal: 'Find a niche' },
];
const tasks = [
  { id: 't1', title: 'Fix DNS', board_id: 'b1', column_name: 'Launch', due_date: '2026-12-01', created_at: '2026-11-02T00:00:00Z' },
  { id: 't2', title: 'Write copy', board_id: 'b1', column_name: 'Launch', due_date: '2026-12-09', created_at: '2026-11-03T00:00:00Z' },
  { id: 't3', title: 'Invoice', board_id: 'b1', column_name: 'Ops', created_at: '2026-11-06T00:00:00Z' },
  { id: 't4', title: 'Shipped', board_id: 'b1', column_name: 'Done', created_at: '2026-11-07T00:00:00Z' },
];
const notes = [{ id: 'n1', title: 'Plan', project_id: 'p1', created_at: '2026-11-10T00:00:00Z', updated_at: '2026-12-04T00:00:00Z' }];

test('signals count open, overdue and due-this-week tasks from the linked column only', () => {
  const s = projectSignals({ projects, tasks, boards, notes, today });
  assert.deepEqual([s.p1.open, s.p1.overdue, s.p1.dueSoon, s.p1.notes, s.p1.health], [2, 1, 1, 1, 'overdue']);
  assert.equal(s.p1.nextTask.id, 't1');
  assert.equal(s.p1.lastActivity, '2026-12-04T00:00:00Z');
  assert.deepEqual([s.p2.open, s.p2.health, s.p2.nextTask], [1, 'open', null]);
  assert.deepEqual([s.p3.linked, s.p3.health], [false, 'idle']);
  assert.equal(signalOf(s, 'missing').health, 'idle');
});

test('status counts treat unknown statuses as Active and "all" as everything not complete', () => {
  assert.deepEqual(statusCounts(projects), { all: 3, Active: 2, Paused: 1, Complete: 1 });
  assert.deepEqual(filterProjects(projects).map((p) => p.id), ['p1', 'p2', 'p4']);
  assert.deepEqual(filterProjects(projects, { status: 'Complete' }).map((p) => p.id), ['p3']);
  assert.deepEqual(filterProjects(projects, { query: 'relaunch web' }).map((p) => p.id), ['p1']);
  assert.deepEqual(filterProjects(projects, { query: 'niche' }).map((p) => p.id), ['p4']);
});

test('sorting puts pinned first, then follows the chosen order', () => {
  const s = projectSignals({ projects, tasks, boards, notes, today });
  const open = filterProjects(projects);
  assert.deepEqual(sortProjects(open, 'attention', s).map((p) => p.id), ['p1', 'p2', 'p4']);
  assert.deepEqual(sortProjects(open, 'name', s, ['p4']).map((p) => p.id), ['p4', 'p1', 'p2']);
  assert.deepEqual(sortProjects(open, 'created', s).map((p) => p.id), ['p4', 'p2', 'p1']);
  assert.deepEqual(sortProjects(open, 'activity', s).map((p) => p.id), ['p1', 'p4', 'p2']);
  assert.deepEqual(sortProjects(open, 'open', s).map((p) => p.id), ['p1', 'p2', 'p4']);
});

test('overview totals skip complete projects', () => {
  const s = projectSignals({ projects, tasks, boards, notes, today });
  assert.deepEqual(overviewTotals(projects, s), { active: 2, open: 3, overdue: 1, dueSoon: 1, atRisk: 1 });
});

test('preferences are normalised and pins toggle', () => {
  assert.deepEqual(projectsPreferences(null), { view: 'list', sort: 'attention', pinned: [] });
  assert.deepEqual(projectsPreferences({ view: 'board', sort: 'bogus', pinned: ['a', 'a', 3, ''] }), { view: 'board', sort: 'attention', pinned: ['a'] });
  assert.deepEqual(togglePinned(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(togglePinned(['a', 'b'], 'a'), ['b']);
  assert.equal(projectColor('#10B981'), '#10B981');
  assert.equal(projectColor('red; background:url(x)'), '#e11d48');
});

test('activity lists stored events newest first', () => {
  const items = projectActivity({ project: projects[0], tasks, notes });
  assert.deepEqual(items.map((i) => i.id), ['note:n1', 'task:t2', 'task:t1', 'project:p1']);
  assert.match(items[0].text, /Note edited: Plan/);
  assert.deepEqual(projectActivity({ project: projects[2], tasks, notes }).map((i) => i.kind), ['project']);
});
