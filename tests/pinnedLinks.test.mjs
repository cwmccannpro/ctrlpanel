import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PINS, PIN_PRESETS, pinIcon, pinName, pinUrl, pinnedLinks } from '../src/lib/pinnedLinks.js';

test('pinned addresses accept websites and refuse everything else', () => {
  assert.equal(pinUrl(' github.com/me '), 'https://github.com/me');
  assert.equal(pinUrl('http://localhost:5173/x'), 'http://localhost:5173/x');
  for (const bad of ['', 'hello', 'two words.com', 'javascript:alert(1)', 'data:text/html,x', 'ftp://a.com', 'https://user:pw@site.com', null])
    assert.equal(pinUrl(bad), '', String(bad));
});

test('names and icons come from the site, matching whole domains only', () => {
  assert.equal(pinIcon('https://www.linkedin.com/in/me'), 'ti-brand-linkedin');
  assert.equal(pinIcon('https://mail.google.com/mail'), 'ti-brand-gmail');
  assert.equal(pinIcon('https://netflix.com'), null);
  assert.equal(pinName('https://www.example.com/a'), 'example.com');
  for (const preset of PIN_PRESETS) assert.ok(pinIcon(preset.url), preset.label);
});

test('saved links keep their order and lines, and drop anything malformed', () => {
  const { items, names } = pinnedLinks({ names: true, items: [
    { id: 'a', url: 'https://github.com', label: ' Code ' }, { id: 'l', line: true },
    { id: 'a', url: 'https://x.com' }, { id: 'b', url: 'javascript:alert(1)', label: 'Bad' }, null, { url: 'https://x.com' },
    { id: 'c', url: 'https://claude.ai', label: '' },
  ] });
  assert.equal(names, true);
  assert.deepEqual(items, [{ id: 'a', url: 'https://github.com/', label: 'Code' }, { id: 'l', line: true }, { id: 'c', url: 'https://claude.ai/', label: 'Claude' }]);
  assert.deepEqual(pinnedLinks(undefined), { items: [], names: false });
  assert.deepEqual(pinnedLinks({ items: 'x' }).items, []);
  assert.equal(pinnedLinks({ items: Array.from({ length: 60 }, (_, i) => ({ id: String(i), line: true })) }).items.length, MAX_PINS);
});
