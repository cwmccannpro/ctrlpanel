import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectCrmPath } from '../src/lib/projectRoutes.js';
import { contextFolderCatalog, contextFolderTarget, contextTreePath, projectFolderPath } from '../src/lib/contextFolders.js';
import { buildKnowledgeTree } from '../src/lib/knowledgeTree.js';
import {
  addProjectColumn, addProjectWidget, availableProjectWidgets, defaultProjectLayout, moveProjectWidget, projectLayout,
  removeProjectColumn, resolveProjectLayout, serializeProjectLayout, setProjectWidth, widgetFits,
} from '../src/lib/projectDashboard.js';
import { businessRedirect, projectSections, sectionsVertical } from '../src/lib/projectSections.js';
import { sheetCrmPriorities } from '../src/lib/projectCrmPriority.js';

test('contextual CRM links lead to the linked project or the standalone CRM page', () => {
  const projects = [{ id: 'one', crm_board_id: 'linked' }];
  assert.equal(projectCrmPath(projects, 'linked'), '/projects/one/contacts');
  assert.equal(projectCrmPath([{ ...projects[0], kind: 'business' }], 'linked'), '/businesses/one/crm?view=sheet');
  assert.equal(projectCrmPath(projects, 'loose'), '/crm/loose');
});

test('Context keeps one folder per project, including empty projects and duplicate names', () => {
  const projects = [{ id: 'first', name: 'Launch' }, { id: 'second', name: 'Launch' }];
  const note = { id: 'note', title: 'Draft', folder: 'Marketing', project_id: 'first' };
  const preferences = { 'contextFolders-second': { Plans: true } };
  const catalog = contextFolderCatalog(projects, preferences);
  const tree = buildKnowledgeTree([{ ...note, folder: contextTreePath(note) }], catalog.paths, catalog.names);
  const [first, second] = tree.folders[0].folders;
  assert.deepEqual([first.name, first.count, second.name, second.count], ['Launch', 1, 'Launch', 0]);
  assert.equal(second.folders[0].name, 'Plans');
  assert.deepEqual(contextFolderTarget(second.folders[0].path), { project_id: 'second', folder: 'Plans' });
  assert.deepEqual(contextFolderTarget('', 'first'), { project_id: 'first', folder: '' });
  assert.deepEqual(contextFolderCatalog(projects, preferences, 'first').paths, [projectFolderPath('first')]);
  assert.equal(note.folder, 'Marketing');
});

const ids = (layout) => layout.columns.map((col) => col.map((it) => it.id));

test('older project layouts carry over: ids, renamed widgets, heights and the side width', () => {
  const layout = projectLayout({ columns: [['crm', 'upcoming', 'unknown'], ['crm', 'services', 'business']], sideWidth: 33, heights: { upcoming: 280.6, services: 30 } });
  assert.deepEqual(ids(layout), [['crm', 'tasks'], ['services', 'needs']]);
  assert.equal(layout.columns[0][1].h, 281);
  assert.equal(layout.columns[1][0].h, 124);
  assert.deepEqual(layout.widths, [2, 1]);
  assert.deepEqual(ids(projectLayout(undefined, 'business')), ids(defaultProjectLayout('business')));
});

test('project widgets move between up to four columns, and removing a column keeps its widgets', () => {
  let layout = defaultProjectLayout('project');
  layout = addProjectColumn(addProjectColumn(addProjectColumn(layout)));
  assert.equal(layout.columns.length, 4);
  layout = moveProjectWidget(layout, 'charter', 3);
  layout = moveProjectWidget(layout, 'coming', 0, 'tasks');
  assert.deepEqual(ids(layout)[0], ['coming', 'tasks']);
  layout = removeProjectColumn(layout, 3);
  assert.deepEqual(ids(layout)[2], ['charter']);
  layout = moveProjectWidget(layout, 'activity', null);
  assert.ok(!layout.columns.flat().some((it) => it.id === 'activity'));
  assert.deepEqual(setProjectWidth(layout, 0, 9).widths[0], 4);
});

test('main-dashboard widgets can sit on a project dashboard, more than once, with their own settings', () => {
  let layout = addProjectWidget(defaultProjectLayout('project'), 'main:schedule', 1, { timelineH: 300 });
  layout = addProjectWidget(layout, 'main:schedule', 0);
  const saved = projectLayout(serializeProjectLayout(layout));
  const main = saved.columns.flat().filter((it) => it.id === 'main:schedule');
  assert.equal(main.length, 2);
  assert.deepEqual(main.find((it) => it.cfg.timelineH).cfg, { timelineH: 300 });
});

test('business and channel widgets only fit their kind; CRM needs a linked page', () => {
  assert.ok(widgetFits('pipeline', { kind: 'business' }));
  assert.ok(!widgetFits('pipeline', { kind: 'project' }));
  assert.ok(!widgetFits('channel', { kind: 'business' }));
  assert.ok(!widgetFits('crm', { kind: 'project' }));
  assert.ok(widgetFits('crm', { kind: 'project', crm_board_id: 'x' }));
  const open = availableProjectWidgets(defaultProjectLayout('business'), { kind: 'business' });
  assert.ok(open.includes('automations') && !open.includes('pipeline') && !open.includes('channel'));
});

test('a project uses its own layout, else the template for its kind, else the default', () => {
  const template = serializeProjectLayout(defaultProjectLayout('project'));
  template.columns = [[{ uid: 'needs', id: 'needs' }]];
  const prefs = { 'projectDashboard-default-business': template, 'projectDashboard-mine': { columns: [['charter']] } };
  assert.equal(resolveProjectLayout(prefs, { id: 'other', kind: 'business' }).source, 'template');
  assert.deepEqual(ids(resolveProjectLayout(prefs, { id: 'mine', kind: 'business' }).layout), [['charter']]);
  assert.equal(resolveProjectLayout(prefs, { id: 'x', kind: 'channel' }).source, 'default');
});

test('a business page lists the tabs it chose in one flat list, opposite to the main navigation', () => {
  const ids = (project, tabs) => projectSections(project, tabs).map((s) => s.id);
  assert.deepEqual(ids({ kind: 'business' }), ['', 'crm', 'tasks', 'marketing', 'reviews', 'automations', 'context', 'excalidraw', 'setup']);
  assert.deepEqual(ids({ kind: 'business' }, [{ id: 'tasks' }, { id: 'crm' }]), ['', 'tasks', 'crm', 'setup']);
  assert.deepEqual(ids({ kind: 'business' }, []), ['', 'setup']);
  assert.deepEqual(ids({ kind: 'business' }, null), ['', 'setup'], 'nothing is guessed while tabs load');
  assert.deepEqual(ids({ kind: 'channel', crm_board_id: 'c' }), ['', 'contacts', 'channel', 'excalidraw', 'context']);
  assert.deepEqual(ids({ kind: 'project' }), ['', 'contacts', 'excalidraw', 'context']);
  // Every link from the older layouts still lands somewhere sensible.
  assert.equal(businessRedirect('pipeline'), 'crm');
  assert.equal(businessRedirect('contacts'), 'crm?view=contacts');
  assert.equal(businessRedirect('business'), '');
  assert.equal(businessRedirect('business', 'settings'), 'setup');
  assert.equal(businessRedirect('business', 'reviews'), 'reviews');
  assert.equal(businessRedirect('nope'), '');
  for (const tab of ['', 'crm', 'tasks', 'marketing', 'reviews', 'automations', 'context', 'excalidraw', 'setup']) assert.equal(businessRedirect(tab), null, tab);
  assert.equal(sectionsVertical({ layout: 'bubbles' }, false), true);
  assert.equal(sectionsVertical({ layout: 'sidebar' }, false), false);
  assert.equal(sectionsVertical({ layout: 'bubbles' }, true), false);
});

test('a business dashboard leaves out widgets for tabs it does not use', () => {
  const business = (tabs) => ({ id: 'b', kind: 'business', tabs });
  assert.equal(widgetFits('pipeline', business(['tasks'])), false);
  assert.equal(widgetFits('pipeline', business(['crm'])), true);
  assert.equal(widgetFits('needs', business(['reviews'])), true);
  assert.equal(widgetFits('tasks', business([])), true);
  assert.equal(widgetFits('pipeline', { id: 'b', kind: 'business' }), true, 'unknown tabs hide nothing');
});

test('project CRM priorities use dates, urgency, lead temperature, and open status', () => {
  const headers = ['Company Name', 'Next Follow-up Date', 'Priority', 'Stage', 'Lead Temperature', 'Last Contacted'];
  const rows = [
    ['Today', '11/25/2026', 'High', 'Open', '', ''],
    ['Late', '2026-11-23', 'Urgent', 'Open', '', ''],
    ['Future', '11/26/2026', 'Urgent', 'Open', '', ''],
    ['Closed', '11/24/2026', 'Urgent', 'Closed Won', '', ''],
    ['Cadence', '', '', 'Open', 'Hot', 'Nov 20, 2026'],
    ['Recent', '', '', 'Open', 'Hot', 'Nov 24, 2026'],
    ['Undated', '', 'High', 'Open', '', ''],
    ['Invalid date', '2026-11-31', 'High', 'Open', '', ''],
  ].map((cells, index) => ({ row: index + 2, cells }));
  const now = new Date(2026, 10, 25);
  const result = sheetCrmPriorities({ headers, rows }, now);
  assert.deepEqual(result.rows.map(({ name, label }) => [name, label]), [
    ['Late', 'Overdue'], ['Today', 'Due today'], ['Undated', 'High priority'], ['Cadence', '5d since contact'],
  ]);
  assert.equal(result.total, 4);
  assert.equal(sheetCrmPriorities({ headers: ['Contact Name'], rows }, now).hasSignals, false);
});
