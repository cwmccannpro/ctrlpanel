// Theme registry + helpers. Pure apart from touching <html> / localStorage when
// called, so the registry can be unit-tested with `node --test`.
//
// A theme swaps surface / border / text tokens (src/styles/themes.css); the
// accent colour is separate and stays the user's own pick. "system" follows the
// OS: Light when it prefers light, otherwise the default dark.

export const DEFAULT_THEME = 'obsidian';
export const THEME_KEY = 'ctrlpanel-theme';

// `preview` colours drive the little swatch in Settings (they mirror themes.css).
export const THEMES = [
  { id: 'obsidian', label: 'Obsidian Black', scheme: 'dark', note: 'Ice Grey text', preview: { base: '#070809', surface: '#101215', text: '#edf1f5', muted: '#828b97' } },
  { id: 'crimson', label: 'Crimson', scheme: 'dark', note: 'Warm near-black', preview: { base: '#0a0808', surface: '#141010', text: '#f0e8e8', muted: '#968080' } },
  { id: 'midnight', label: 'Midnight', scheme: 'dark', note: 'Deep blue-black', preview: { base: '#070a12', surface: '#0d121c', text: '#e7ecf6', muted: '#7c89a2' } },
  { id: 'graphite', label: 'Graphite', scheme: 'dark', note: 'Neutral charcoal', preview: { base: '#0b0b0d', surface: '#131316', text: '#ededf0', muted: '#88888f' } },
  { id: 'forest', label: 'Forest', scheme: 'dark', note: 'Green-tinted dark', preview: { base: '#070b09', surface: '#0d1411', text: '#e6f0ea', muted: '#758f80' } },
  { id: 'amoled', label: 'AMOLED', scheme: 'dark', note: 'True black', preview: { base: '#000000', surface: '#080808', text: '#f2f2f2', muted: '#828282' } },
  { id: 'nordic', label: 'Nordic', scheme: 'dark', note: 'Soft slate blue', preview: { base: '#1a2028', surface: '#232b35', text: '#e8edf3', muted: '#9fadbc' } },
  { id: 'dusk', label: 'Dusk', scheme: 'dark', note: 'Twilight indigo', preview: { base: '#151829', surface: '#1d2136', text: '#e9ecfa', muted: '#969ec2' } },
  { id: 'lagoon', label: 'Lagoon', scheme: 'dark', note: 'Deep teal', preview: { base: '#061113', surface: '#0b1b1e', text: '#e3f2f2', muted: '#7c9ea1' } },
  { id: 'plum', label: 'Plum', scheme: 'dark', note: 'Velvet violet', preview: { base: '#100a14', surface: '#19101f', text: '#f1e9f5', muted: '#9d89a9' } },
  { id: 'espresso', label: 'Espresso', scheme: 'dark', note: 'Roasted brown', preview: { base: '#120d0a', surface: '#1b1410', text: '#f3ebe3', muted: '#a28e7e' } },
  { id: 'glass', label: 'Glass', scheme: 'light', note: 'Frosted chrome, solid cards', preview: { base: '#e9edf7', surface: '#ffffff', text: '#0f172a', muted: '#576579', glass: true } },
  { id: 'light', label: 'Light', scheme: 'light', note: 'Warm paper', preview: { base: '#f4f1ec', surface: '#ffffff', text: '#1d1816', muted: '#706661' } },
  { id: 'porcelain', label: 'Porcelain', scheme: 'light', note: 'Cool white', preview: { base: '#eef2f7', surface: '#ffffff', text: '#141b26', muted: '#5c6879' } },
  { id: 'sage', label: 'Sage', scheme: 'light', note: 'Soft garden green', preview: { base: '#edf1e9', surface: '#fcfdfa', text: '#182019', muted: '#5b695c' } },
  { id: 'blush', label: 'Blush', scheme: 'light', note: 'Powder rose', preview: { base: '#f8eeec', surface: '#fffdfc', text: '#261817', muted: '#745d5b' } },
  { id: 'system', label: 'System', scheme: 'auto', note: 'Match your device', preview: null },
];

export const THEME_IDS = THEMES.map((t) => t.id);

/** The browser-chrome colour (address bar / installed-app title bar) for a concrete theme. */
export const themeColor = (id) => THEMES.find((t) => t.id === id)?.preview?.base || THEMES[0].preview.base;

export const isTheme = (id) => THEME_IDS.includes(id);

/** The concrete theme to paint: "system" resolves from the OS preference. */
export function resolveTheme(id, prefersLight = false) {
  if (id === 'system') return prefersLight ? 'light' : DEFAULT_THEME;
  return isTheme(id) ? id : DEFAULT_THEME;
}

export function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return isTheme(saved) ? saved : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

const prefersLight = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches;

/** Paint a theme on <html>. Safe to call repeatedly. */
export function applyTheme(id) {
  const resolved = resolveTheme(id, prefersLight());
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themeChoice = isTheme(id) ? id : DEFAULT_THEME;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor(resolved));
}

export function saveTheme(id) {
  const next = isTheme(id) ? id : DEFAULT_THEME;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch { /* private mode: still applies for this session */ }
  applyTheme(next);
}

let watching = false;

/** Apply the saved theme on app start and follow OS changes while on "system". */
export function loadTheme() {
  applyTheme(getSavedTheme());
  if (watching || typeof matchMedia !== 'function') return;
  watching = true;
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => {
    if (getSavedTheme() === 'system') applyTheme('system');
  });
}
