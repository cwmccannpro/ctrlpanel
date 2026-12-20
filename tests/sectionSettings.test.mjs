import test from 'node:test';
import assert from 'node:assert/strict';
import { sections, settingsPath } from '../src/lib/sectionSettings.js';
import { TOP_LINKS, sidebarNavigation } from '../src/lib/sidebarNavigation.js';

const byKey = key => sections.find(section => section.key === key);

test('each top-level tab has a distinct settings destination', () => {
  const entries = [...TOP_LINKS, ...sidebarNavigation().folders, { id: 'employees' }];
  assert.equal(new Set(entries.map(entry => settingsPath(entry))).size, entries.length);
  assert.equal(settingsPath(byKey('dashboard')), '/?settings=dashboard');
  assert.equal(settingsPath(byKey('health')), '/settings#health');
  assert.equal(settingsPath(byKey('socials')), '/settings#socials');
});

test('settings retain the selected workspace and discard unrelated page parameters', () => {
  assert.equal(settingsPath(byKey('projects'), { pathname: '/projects/a/context', search: '?note=42' }),
    '/projects/a/context?note=42&settings=project');
  assert.equal(settingsPath(byKey('crm'), { pathname: '/crm/123' }), '/crm/123?settings=crm');
  assert.equal(settingsPath(byKey('calendar'), { pathname: '/calendar/board/b', hash: '#tasks' }), '/calendar/board/b?settings=todo#tasks');
  assert.equal(settingsPath(byKey('calendar'), { pathname: '/context', search: '?note=42' }), '/calendar?settings=calendar');
  assert.equal(settingsPath(byKey('projects'), { pathname: '/projects/' }), '/settings#projects');
});
