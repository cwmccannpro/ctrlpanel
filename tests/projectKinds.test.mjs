import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, KIND_LIST, PROJECT_ICONS, channelDefaults, channelSetupTasks, channelSlug, contentFactoryPrompt, iconOf, isProjectIcon, kindCounts, kindOf } from '../src/lib/projectKinds.js';
import { PAGES } from '../src/lib/commandPalette.js';
import { TOP_LINKS, sidebarNavigation } from '../src/lib/sidebarNavigation.js';

test('a project is a business when it has a businesses row, even before the kind column exists', () => {
  const businesses = new Set(['b']);
  assert.equal(kindOf({ id: 'a' }, businesses), 'project');
  assert.equal(kindOf({ id: 'b' }, businesses), 'business');
  assert.equal(kindOf({ id: 'c', kind: 'business' }), 'business');
  assert.equal(kindOf({ id: 'b', kind: 'channel' }, businesses), 'channel');
  assert.deepEqual(kindCounts([{ id: 'a' }, { id: 'b' }, { id: 'c', kind: 'channel' }], businesses), { all: 3, project: 1, business: 1, channel: 1 });
});

test('channel slugs match Content Factory folder names', () => {
  assert.equal(channelSlug('Stock to Stupid!'), 'stocktostupid');
  assert.equal(channelSlug('Café Ñoño'), 'cafenono');
  assert.equal(channelSlug(''), '');
});

test('channel defaults clamp input and keep at least one platform', () => {
  const c = channelDefaults({ name: 'Dark Fables', engine: 'nope', platforms: ['myspace'], perDay: 40 });
  assert.deepEqual(c, { slug: 'darkfables', niche: '', engine: 'stickman', platforms: ['youtube'], perDay: 6, autopilot: true });
});

test('setup tasks follow the autopilot checklist and the engine', () => {
  const stickman = channelSetupTasks('Dark Fables', { platforms: ['youtube', 'tiktok'] }).map((t) => t.title);
  assert.ok(stickman.some((t) => t.includes('Channels\\darkfables')));
  assert.ok(stickman.some((t) => t.includes('pose bank')));
  assert.ok(stickman.some((t) => t.includes('YouTube, TikTok')));
  assert.ok(stickman.some((t) => t.startsWith('Turn on autopilot')));
  const clipping = channelSetupTasks('Clips', { engine: 'clipping', autopilot: false }).map((t) => t.title);
  assert.ok(!clipping.some((t) => t.includes('pose bank') || t.startsWith('Turn on autopilot')));
});

test('the Content Factory prompt names the folder, template and publisher command', () => {
  const prompt = contentFactoryPrompt('Dark Fables', { niche: 'Folk horror', platforms: ['youtube'] });
  assert.match(prompt, /Slug: darkfables/);
  assert.match(prompt, /stickman-video-director-main\\templates\\channel/);
  assert.match(prompt, /publisher\.mjs" add darkfables/);
  assert.match(prompt, /Niche: Folk horror/);
  assert.match(contentFactoryPrompt('X', { autopilot: false }), /activity\.active false/);
});

test('businesses have their own section, apart from projects and channels', () => {
  assert.ok(!TOP_LINKS.some((link) => link.to === '/agency'));
  const { folders } = sidebarNavigation({ projects: [{ id: 'p', name: 'Site' }, { id: 'b', name: 'Acme', kind: 'business' }, { id: 'c', name: 'Shorts', kind: 'channel' }] });
  const folder = (id) => folders.find((f) => f.id === id);
  assert.equal(folder('folder:businesses').indexTo, '/businesses');
  assert.deepEqual(folder('folder:businesses').items.map((i) => i.to), ['/businesses/b']);
  assert.deepEqual(folder('folder:projects').items.map((i) => i.to), ['/projects/p', '/projects/c']);
  assert.ok(!PAGES.some((page) => page.to === '/agency'));
  for (const to of ['/businesses', '/businesses?new=1', '/projects?new=project', '/projects?new=channel']) assert.ok(PAGES.some((page) => page.to === to), to);
});

test('each kind has its own default icon, and a chosen icon wins only if it is a known one', () => {
  assert.equal(new Set(KIND_LIST.map((kind) => kind.icon)).size, 3);
  for (const kind of KIND_LIST) {
    assert.ok(isProjectIcon(kind.icon), kind.id);
    assert.equal(iconOf({ kind: kind.id }), kind.icon);
  }
  assert.equal(iconOf({ kind: 'business', icon: 'ti-rocket' }), 'ti-rocket');
  assert.equal(iconOf({ kind: 'channel' }, 'ti-flame'), 'ti-flame');
  for (const bad of [null, '', 'ti-nope', 'x" onload="', {}, 5]) assert.equal(iconOf({ kind: 'business' }, bad), KINDS.business.icon);
  assert.equal(new Set(PROJECT_ICONS.map((icon) => icon.id)).size, PROJECT_ICONS.length);
  const { folders } = sidebarNavigation({ projects: [{ id: 'b', name: 'Acme', kind: 'business', icon: 'ti-coffee' }, { id: 'p', name: 'Site' }] });
  assert.equal(folders[0].items[0].icon, 'ti-coffee');
  assert.equal(folders[1].items[0].icon, 'ti-folder');
});
