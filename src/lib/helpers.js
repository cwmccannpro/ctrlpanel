// ============================================================
// CTRLpanel — date / number / string / theme helpers
// ============================================================

/* ---- Accent color theming ---- */
export const DEFAULT_ACCENT = '#f52229';

// Existing settings rows store the previous Red swatch even when never customized.
export function resolveAccent(value) {
  return !value || value === '#e11d48' ? DEFAULT_ACCENT : value;
}

export const ACCENT_OPTIONS = [
  { name: 'Racing Red', value: DEFAULT_ACCENT },
  { name: 'Blue', value: '#3b82f6' },
  { name: 'Green', value: '#10b981' },
  { name: 'Purple', value: '#8b5cf6' },
  { name: 'Gold', value: '#f59e0b' },
  { name: 'Teal', value: '#14b8a6' },
  { name: 'Orange', value: '#f97316' },
  { name: 'Pink', value: '#ec4899' },
];

const ACCENT_KEY = 'ctrlpanel-accent';

// Convert #rrggbb to "r, g, b"
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

const luminance = (channels) => {
  const [r, g, b] = channels.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * The fill for buttons and other solid accent areas, with the text colour to put on it.
 * A deep accent is darkened slightly so white reads on it; a bright one keeps its hue and takes dark ink.
 */
export function accentFill(hex) {
  let channels = hexToRgb(hex).split(', ').map(Number);
  const onWhite = () => 1.05 / (luminance(channels) + 0.05);
  if (onWhite() < 3.3) return { fill: hex, ink: '#0b0d10' };
  while (onWhite() < 4.8) channels = channels.map((c) => Math.floor(c * 0.98));
  return { fill: `#${channels.map((c) => c.toString(16).padStart(2, '0')).join('')}`, ink: '#ffffff' };
}

// Apply an accent color to :root, updating accent + dim + glow + the solid fill pair.
export function applyAccent(hex) {
  const root = document.documentElement;
  const rgb = hexToRgb(hex);
  root.style.setProperty('--accent', hex);
  root.style.setProperty('--accent-dim', `rgba(${rgb}, 0.12)`);
  root.style.setProperty('--accent-glow', `rgba(${rgb}, 0.25)`);
  const { fill, ink } = accentFill(hex);
  root.style.setProperty('--accent-fill', fill);
  root.style.setProperty('--on-accent', ink);
}

export function getSavedAccent() {
  return resolveAccent(localStorage.getItem(ACCENT_KEY));
}

export function saveAccent(hex) {
  localStorage.setItem(ACCENT_KEY, hex);
  applyAccent(hex);
}

// Load the saved accent on app start and apply it to :root.
export function loadAccent() {
  applyAccent(getSavedAccent());
}

/* ---- Display preferences ---- */
export const FONT_SIZES = { Small: '15px', Medium: '16px', Large: '18px' };

// Apply the saved font size on app start.
export function loadDisplayPrefs() {
  const font = localStorage.getItem('ctrlpanel-font') || 'Medium';
  document.documentElement.style.setProperty('--font-scale', FONT_SIZES[font] || '16px');
}

/* ---- Greeting / time ---- */
export function profileHeading(name) {
  const parts = String(name || '').trim().split(/\s+/);
  return parts.map((part, index) => index && index < parts.length - 1
    ? Array.from(part)[0].toUpperCase() + '.'
    : part).join(' ');
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function formatClock(date = new Date()) {
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatLongDate(date = new Date()) {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Date-only strings ("2026-10-02" — due dates, transaction dates) are calendar
 * days, not instants: `new Date('2026-10-02')` is UTC midnight, which lands on
 * the previous evening in US timezones. Read them as local midnight instead.
 */
export function parseLocalDate(value) {
  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  return new Date(value);
}

/**
 * Local-time YYYY-MM-DD. `toISOString()` is UTC, so after ~8pm in the US it
 * names tomorrow; every "today" / per-day key in the app goes through this.
 */
export function dayKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = typeof dateStr === 'string' ? parseLocalDate(dateStr) : dateStr;
  if (isNaN(d)) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function relativeDay(dateStr) {
  if (!dateStr) return '';
  const d = parseLocalDate(dateStr);
  const today = new Date();
  const diff = Math.round((d.setHours(0, 0, 0, 0) - today.setHours(0, 0, 0, 0)) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return `In ${diff} days`;
  if (diff < 0) return `${Math.abs(diff)}d overdue`;
  return formatDate(dateStr);
}

// "just now" / "5m ago" / "3h ago" / "2d ago" for a timestamp.
export function timeAgo(ts) {
  if (!ts) return 'never';
  const diff = (Date.now() - new Date(ts).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

/* ---- Numbers / currency ---- */
export function currency(n, opts = {}) {
  const value = Number(n) || 0;
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: opts.cents ? 2 : 0,
    maximumFractionDigits: opts.cents ? 2 : 0,
  });
}

export function compactCurrency(n) {
  const value = Number(n) || 0;
  if (Math.abs(value) >= 1000) {
    return '$' + (value / 1000).toFixed(1) + 'k';
  }
  return currency(value);
}

export function percent(n, digits = 1) {
  return `${(Number(n) || 0).toFixed(digits)}%`;
}

export function number(n) {
  return (Number(n) || 0).toLocaleString('en-US');
}

// Short, human form for very large counts (e.g. 2.6B heartbeats).
export function compactNumber(n) {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(
    Number(n) || 0
  );
}

export function clamp(n, min, max) {
  return Math.min(Math.max(n, min), max);
}

/* ---- Life View ---- */
const DAYS_PER_YEAR = 365.25;

// Derive lived/remaining stats from a birthdate (YYYY-MM-DD) and a lifespan.
export function lifeStats(birthdate, expectancyYears = 90) {
  if (!birthdate) return null;
  const birth = new Date(`${birthdate}T00:00:00`);
  if (isNaN(birth)) return null;

  const msPerDay = 86400000;
  const now = new Date();
  const daysLived = Math.max(0, Math.floor((now - birth) / msPerDay));
  const totalDays = Math.round(expectancyYears * DAYS_PER_YEAR);
  const daysRemaining = Math.max(0, totalDays - daysLived);
  const ageYears = Math.floor(daysLived / DAYS_PER_YEAR);
  const pctLived = Math.min(100, (daysLived / totalDays) * 100);
  const weeksLived = Math.floor(daysLived / 7);
  const totalWeeks = Math.floor(totalDays / 7);

  return { daysLived, totalDays, daysRemaining, ageYears, pctLived, weeksLived, totalWeeks };
}

// Convert an age in years to an approximate birthdate (used when the user
// gives an age instead of an exact date).
export function ageToBirthdate(age) {
  const yrs = Number(age);
  if (!yrs || yrs < 0) return '';
  const d = new Date();
  d.setFullYear(d.getFullYear() - Math.floor(yrs));
  return d.toISOString().slice(0, 10);
}

/* ---- Strings ---- */
export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const selected = parts.length > 2 ? [parts[0], parts[1], parts.at(-1)] : parts;
  return selected
    .map((w) => w[0].toUpperCase())
    .join('');
}

export function truncate(str = '', len = 60) {
  return str.length > len ? str.slice(0, len - 1) + '…' : str;
}

// Socials sections are renameable: `label` is the user's own name for a
// connected channel, the real channel title is the fallback.
export function channelLabel(channel) {
  return channel?.label?.trim() || channel?.title || 'Channel';
}
