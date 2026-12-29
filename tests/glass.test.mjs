import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { glassBackground, glassClarity, GLASS_BACKGROUNDS, lensMap } from '../src/lib/glass.js';

test('each saved background maps to one of the built-in workspace and picker styles', () => {
  const styles = readFileSync(new URL('../src/styles/glass.css', import.meta.url), 'utf8');
  const ids = GLASS_BACKGROUNDS.map(option => option.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    assert.equal(glassBackground({ theme: 'light', background: id }), id);
    assert.ok(styles.includes(`[data-wallpaper="${id}"]`), id);
  }
  for (const background of [null, 'obsolete', {}, 'url(https://example.com)']) {
    assert.equal(glassBackground({ background }), 'aurora');
  }
  assert.equal(glassBackground(), 'aurora');
});

test('drag lens bends inward on all four sides and leaves the center neutral', () => {
  const map = lensMap(100, 50, 20);
  const at = (x, y) => Array.from(map.slice((y * 100 + x) * 4, (y * 100 + x + 1) * 4));
  assert.equal(map.length, 100 * 50 * 4);
  assert.deepEqual(at(50, 25), [128, 128, 0, 255]);
  assert.ok(at(0, 25)[0] > at(8, 25)[0] && at(8, 25)[0] > 128);
  assert.equal(at(0, 25)[1], 128);
  assert.equal(at(99, 25)[0] + at(0, 25)[0], 256);
  assert.ok(at(50, 0)[1] > 128);
  assert.equal(at(50, 49)[1] + at(50, 0)[1], 256);
  assert.ok(at(6, 6)[0] > 128);
  assert.equal(at(6, 6)[0], at(6, 6)[1]);
});

test('pill radii clamp to the short dimension without stretching the end caps', () => {
  assert.deepEqual(lensMap(180, 36, 999), lensMap(180, 36, 18));
  assert.deepEqual([...lensMap(1, 1, 0)], [128, 128, 0, 255]);
});

test('translucency keeps a saved 0 to 100 and falls back to the original finish', () => {
  for (const value of [0, 50, 100]) assert.equal(glassClarity({ translucency: value }), value);
  for (const value of [undefined, null, -1, 101, NaN, '80', {}]) assert.equal(glassClarity({ translucency: value }), 50);
  assert.equal(glassClarity(), 50);
});
