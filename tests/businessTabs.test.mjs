import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TABS, MAX_TABS, NEW_BUSINESS_TABS, TAB_PRESETS, TAB_TYPES, describeTab, moveTab, normalizeTabs, presetOf, tabUrl, tabsOf, toggleTab,
} from '../src/lib/businessTabs.js';
import { setupTasks } from '../src/lib/business.js';
import { ownBoard, tasksOfProject } from '../src/lib/links.js';
import { projectActivity, projectSignals } from '../src/lib/projectsOverview.js';

const ids = (tabs) => tabs.map((tab) => tab.id);

test('a business made before tabs existed shows everything; an empty choice stays empty', () => {
  assert.deepEqual(tabsOf({ settings: { stages: ['New'] } }), DEFAULT_TABS);
  assert.deepEqual(tabsOf(null), DEFAULT_TABS);
  assert.deepEqual(tabsOf({ settings: { tabs: [] } }), []);
});

test('saved tabs keep their order and names, and drop anything unknown, repeated or unsafe', () => {
  const tabs = normalizeTabs([
    { id: 'tasks', label: '  Jobs ' }, 'crm', { id: 'crm', label: 'Again' }, { id: 'constructor' }, null, { id: 'reviews', label: 'Reviews' },
    { id: 'link-a', label: 'Site', url: 'acme.com' }, { id: 'link-b', label: 'Bad', url: 'javascript:alert(1)' }, { id: 'link-c', url: '' },
  ]);
  assert.deepEqual(tabs, [{ id: 'tasks', label: 'Jobs' }, { id: 'crm' }, { id: 'reviews' }, { id: 'link-a', label: 'Site', url: 'https://acme.com/' }]);
  assert.equal(normalizeTabs(Array.from({ length: 40 }, (_, i) => ({ id: `link-${i}`, url: 'a.co' }))).length, MAX_TABS);
});

test('link addresses must be web addresses', () => {
  assert.equal(tabUrl('acme.com/x'), 'https://acme.com/x');
  assert.equal(tabUrl('http://acme.com'), 'http://acme.com/');
  for (const bad of ['', 'acme', 'javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'https://']) assert.equal(tabUrl(bad), '', bad);
});

test('tabs can be shown, renamed, moved and switched', () => {
  assert.deepEqual(describeTab({ id: 'crm' }), { id: 'crm', label: 'CRM', icon: TAB_TYPES.crm.icon });
  assert.equal(describeTab({ id: 'crm', label: 'Leads' }).label, 'Leads');
  assert.equal(describeTab({ id: 'link-a', label: 'Site', url: 'https://acme.com/' }).href, 'https://acme.com/');
  const tabs = [{ id: 'crm' }, { id: 'tasks' }];
  assert.deepEqual(ids(moveTab(tabs, 1, -1)), ['tasks', 'crm']);
  assert.equal(moveTab(tabs, 0, -1), tabs);
  assert.deepEqual(ids(toggleTab(tabs, 'crm')), ['tasks']);
  assert.deepEqual(ids(toggleTab(tabs, 'reviews')), ['crm', 'tasks', 'reviews']);
});

test('presets use real tabs and are recognised in any order', () => {
  for (const preset of TAB_PRESETS) assert.ok(preset.tabs.every((id) => TAB_TYPES[id]), preset.id);
  assert.equal(presetOf(NEW_BUSINESS_TABS), 'client');
  assert.equal(presetOf([{ id: 'context' }, { id: 'link-a' }, { id: 'tasks' }]), 'simple');
  assert.equal(presetOf([{ id: 'crm' }]), null);
});

test('setup steps only cover the tabs a business has', () => {
  assert.equal(setupTasks('Acme').length, 5);
  assert.deepEqual(setupTasks('Acme', ['tasks', 'context']), []);
  assert.ok(!setupTasks('Acme', ['crm']).some((task) => /Google|automations/.test(task.title)));
});

test('a business with its own board counts every column; other projects count only their linked one', () => {
  const boards = [{ id: 'own', project_id: 'b', columns: ['To do', 'In progress', 'Done'] }, { id: 'shared', columns: ['Acme', 'Done'] }];
  const business = { id: 'b', kind: 'business', todo_board_id: 'own', todo_column_name: 'To do' };
  const tasks = [
    { id: 1, title: 'a', board_id: 'own', column_name: 'To do', created_at: '2026-12-01' },
    { id: 2, title: 'b', board_id: 'own', column_name: 'In progress', due_date: '2026-12-01', created_at: '2026-12-02' },
    { id: 3, title: 'c', board_id: 'own', column_name: 'Done', created_at: '2026-12-03' },
    { id: 4, title: 'd', board_id: 'shared', column_name: 'To do', created_at: '2026-12-04' },
  ];
  assert.equal(ownBoard(business, boards).id, 'own');
  assert.equal(ownBoard({ ...business, kind: 'project' }, boards), null);
  assert.equal(ownBoard({ ...business, todo_board_id: 'shared' }, boards), null);
  assert.deepEqual(tasksOfProject(tasks, business, boards).map((t) => t.id), [1, 2, 3]);
  assert.deepEqual(tasksOfProject(tasks, { ...business, kind: 'project' }, boards).map((t) => t.id), [1]);
  const signal = projectSignals({ projects: [business], tasks, boards, today: '2026-12-27' }).b;
  assert.equal(signal.open, 2);
  assert.equal(signal.overdue, 1);
  assert.equal(projectActivity({ project: business, tasks, boards }).length, 3);
});
