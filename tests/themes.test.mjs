import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ACCENT_OPTIONS, DEFAULT_ACCENT, accentFill, resolveAccent } from '../src/lib/helpers.js';
import { DEFAULT_THEME, THEMES, THEME_IDS, isTheme, resolveTheme } from '../src/lib/themes.js';
import { glassBackground } from '../src/lib/glass.js';
import { LOOKS, currentLook } from '../src/lib/looks.js';

const css = readFileSync(new URL('../src/styles/themes.css', import.meta.url), 'utf8');
const globals = readFileSync(new URL('../src/styles/globals.css', import.meta.url), 'utf8');

// Every token a theme must define so no surface falls back to another theme's colour.
const REQUIRED = [
  '--bg-base', '--bg-surface', '--bg-elevated', '--border', '--border-bright',
  '--text-primary', '--text-secondary', '--text-muted', '--tint', '--glass', 'color-scheme',
];

const defaultBlock = globals.match(/:root\s*\{([^}]*)\}/)[1].replace(
  /var\((--[\w-]+)\)/g, (_, key) => globals.match(new RegExp(key + ':\\s*(#[0-9a-f]+)'))[1]
);
const block = (id) => id === DEFAULT_THEME ? defaultBlock : css.match(new RegExp(`:root\\[data-theme='${id}'\\]\\s*\\{([^}]*)\\}`))?.[1];

test('Obsidian and Racing Red are the startup and account defaults', () => {
  assert.equal(DEFAULT_THEME, 'obsidian');
  assert.equal(ACCENT_OPTIONS[0].value, DEFAULT_ACCENT);
  assert.equal(resolveAccent(null), DEFAULT_ACCENT);
  assert.equal(resolveAccent('#e11d48'), DEFAULT_ACCENT);
  assert.equal(resolveAccent('#3b82f6'), '#3b82f6');
  assert.ok(defaultBlock.includes(`--accent: ${DEFAULT_ACCENT}`));
  const schema = readFileSync(new URL('../supabase-schema.sql', import.meta.url), 'utf8');
  assert.ok(schema.includes(`accent_color text default '${DEFAULT_ACCENT}'`));
});

test('theme ids are unique and the default exists', () => {
  assert.equal(new Set(THEME_IDS).size, THEME_IDS.length);
  assert.ok(isTheme(DEFAULT_THEME));
  assert.ok(isTheme('system'));
  assert.equal(isTheme('nope'), false);
});

test('every concrete theme (except the default) has a complete CSS block', () => {
  for (const t of THEMES.filter((x) => x.id !== DEFAULT_THEME && x.id !== 'system')) {
    const body = block(t.id);
    assert.ok(body, `missing :root[data-theme='${t.id}'] block`);
    for (const token of REQUIRED) assert.ok(body.includes(token), `${t.id} is missing ${token}`);
    assert.ok(body.includes(`color-scheme: ${t.scheme}`), `${t.id} color-scheme should be ${t.scheme}`);
  }
});

test('the default theme tokens live in globals.css', () => {
  for (const token of REQUIRED.filter((t) => t !== 'color-scheme')) assert.ok(globals.includes(`${token}:`), `globals.css lacks ${token}`);
});

test('swatch previews match the CSS (so Settings shows the real colours)', () => {
  for (const t of THEMES.filter((x) => x.preview)) {
    const body = block(t.id);
    assert.ok(body.includes(`--bg-base: ${t.preview.base}`), `${t.id} base`);
    assert.ok(body.includes(`--bg-surface: ${t.preview.surface}`), `${t.id} surface`);
    assert.ok(body.includes(`--text-primary: ${t.preview.text}`), `${t.id} text`);
    assert.ok(body.includes(`--text-muted: ${t.preview.muted}`), `${t.id} muted`);
  }
});

test('system resolves from the OS preference; unknown ids fall back', () => {
  assert.equal(resolveTheme('system', true), 'light');
  assert.equal(resolveTheme('system', false), DEFAULT_THEME);
  assert.equal(resolveTheme('midnight', true), 'midnight');
  assert.equal(resolveTheme('bogus'), DEFAULT_THEME);
  assert.equal(resolveTheme(undefined), DEFAULT_THEME);
});

// WCAG contrast of each theme's text tokens on its own surfaces.
const hex = (v) => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
const channel = (c) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const luminance = (v) => { const [r, g, b] = hex(v).map(channel); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const token = (body, name) => body.match(new RegExp(name + ':\\s*(#[0-9a-fA-F]{6})'))[1];

test('themes keep text readable: primary 7:1, secondary and muted 4.5:1 on every surface', () => {
  for (const t of THEMES.filter((x) => x.preview)) {
    const body = block(t.id);
    for (const surface of ['--bg-base', '--bg-surface', '--bg-elevated']) {
      const bg = token(body, surface);
      assert.ok(contrast(token(body, '--text-primary'), bg) >= 7, `${t.id} primary on ${surface}`);
      assert.ok(contrast(token(body, '--text-secondary'), bg) >= 4.5, `${t.id} secondary on ${surface}`);
      assert.ok(contrast(token(body, '--text-muted'), bg) >= 4.5, `${t.id} muted on ${surface}`);
    }
  }
});

test('text on a solid accent fill reads at 4.5:1 for every accent, and globals.css matches the default', () => {
  for (const { name, value } of ACCENT_OPTIONS) {
    const { fill, ink } = accentFill(value);
    assert.ok(contrast(fill, ink) >= 4.5, `${name}: ${ink} on ${fill}`);
  }
  const { fill, ink } = accentFill(DEFAULT_ACCENT);
  assert.ok(globals.includes(`--accent-fill: ${fill}`), `--accent-fill should be ${fill}`);
  assert.ok(globals.includes(`--on-accent: ${ink}`));
});

test('every look is a distinct mix of a real theme, background and accent', () => {
  for (const look of LOOKS) {
    assert.ok(THEMES.some((t) => t.id === look.theme && t.preview), `${look.id} theme`);
    assert.equal(glassBackground({ background: look.background }), look.background, `${look.id} background`);
    assert.ok(ACCENT_OPTIONS.some((a) => a.value === look.accent), `${look.id} accent`);
    assert.equal(currentLook({ ...look, glass: true }), look.id);
    assert.equal(currentLook({ ...look, glass: false }), undefined);
  }
});
