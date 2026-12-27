// Website links pinned to the top bar, with optional line separators between them.
// Saved in ui_preferences.topbar as { items: [{id,label,url} | {id,line:true}], names }.
export const MAX_PINS = 40;

export const PIN_PRESETS = [
  ['LinkedIn', 'https://www.linkedin.com'],
  ['GitHub', 'https://github.com'],
  ['Supabase', 'https://supabase.com/dashboard'],
  ['Claude', 'https://claude.ai'],
  ['ChatGPT', 'https://chatgpt.com'],
  ['Gmail', 'https://mail.google.com'],
  ['Google Drive', 'https://drive.google.com'],
  ['Cloudflare', 'https://dash.cloudflare.com'],
  ['YouTube', 'https://www.youtube.com'],
  ['Instagram', 'https://www.instagram.com'],
  ['X', 'https://x.com'],
  ['Notion', 'https://www.notion.so'],
  ['Stripe', 'https://dashboard.stripe.com'],
].map(([label, url]) => ({ label, url }));

// Most specific first: the first host that matches wins. 'claude' is drawn by ClaudeMark.
const SITES = [
  ['mail.google.com', 'Gmail', 'ti-brand-gmail'],
  ['drive.google.com', 'Google Drive', 'ti-brand-google-drive'],
  ['calendar.google.com', 'Google Calendar', 'ti-calendar'],
  ['analytics.google.com', 'Google Analytics', 'ti-brand-google-analytics'],
  ['docs.google.com', 'Google Docs', 'ti-file-text'],
  ['studio.youtube.com', 'YouTube Studio', 'ti-brand-youtube'],
  ['google.com', 'Google', 'ti-brand-google'],
  ['linkedin.com', 'LinkedIn', 'ti-brand-linkedin'],
  ['github.com', 'GitHub', 'ti-brand-github'],
  ['gitlab.com', 'GitLab', 'ti-brand-gitlab'],
  ['supabase.com', 'Supabase', 'ti-brand-supabase'],
  ['claude.ai', 'Claude', 'claude'],
  ['claude.com', 'Claude', 'claude'],
  ['anthropic.com', 'Anthropic', 'claude'],
  ['chatgpt.com', 'ChatGPT', 'ti-brand-openai'],
  ['openai.com', 'OpenAI', 'ti-brand-openai'],
  ['cloudflare.com', 'Cloudflare', 'ti-brand-cloudflare'],
  ['vercel.com', 'Vercel', 'ti-brand-vercel'],
  ['youtube.com', 'YouTube', 'ti-brand-youtube'],
  ['instagram.com', 'Instagram', 'ti-brand-instagram'],
  ['facebook.com', 'Facebook', 'ti-brand-facebook'],
  ['tiktok.com', 'TikTok', 'ti-brand-tiktok'],
  ['x.com', 'X', 'ti-brand-x'],
  ['reddit.com', 'Reddit', 'ti-brand-reddit'],
  ['whatsapp.com', 'WhatsApp', 'ti-brand-whatsapp'],
  ['discord.com', 'Discord', 'ti-brand-discord'],
  ['slack.com', 'Slack', 'ti-brand-slack'],
  ['notion.so', 'Notion', 'ti-brand-notion'],
  ['notion.com', 'Notion', 'ti-brand-notion'],
  ['figma.com', 'Figma', 'ti-brand-figma'],
  ['stripe.com', 'Stripe', 'ti-brand-stripe'],
  ['twilio.com', 'Twilio', 'ti-brand-twilio'],
  ['zapier.com', 'Zapier', 'ti-brand-zapier'],
  ['airtable.com', 'Airtable', 'ti-brand-airtable'],
  ['trello.com', 'Trello', 'ti-brand-trello'],
  ['upwork.com', 'Upwork', 'ti-brand-upwork'],
  ['fiverr.com', 'Fiverr', 'ti-brand-fiverr'],
  ['spotify.com', 'Spotify', 'ti-brand-spotify'],
  ['zoom.us', 'Zoom', 'ti-brand-zoom'],
  ['loom.com', 'Loom', 'ti-brand-loom'],
];

/** Accepts "github.com/me" or a full address. Returns '' for anything that is not a website. */
export function pinUrl(value) {
  const text = String(value || '').trim();
  if (!text || /\s/.test(text)) return '';
  const full = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(full);
    if (url.username || url.password) return '';
    if (url.hostname !== 'localhost' && !/^[^.].*\.[^.]+$/.test(url.hostname)) return '';
    return url.href;
  } catch { return ''; }
}

function siteOf(url) {
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch { return { host: '' }; }
  const site = SITES.find(([name]) => host === name || host.endsWith('.' + name));
  return { host: host.replace(/^www\./, ''), label: site?.[1], icon: site?.[2] };
}

/** The brand icon for a known site, or null (the bar then shows the first letter of its name). */
export const pinIcon = url => siteOf(url).icon || null;

export function pinName(url) {
  const { host, label } = siteOf(url);
  return label || host;
}

/** Validates whatever is stored, so one bad entry can never break the top bar. */
export function pinnedLinks(saved) {
  const seen = new Set();
  const items = (Array.isArray(saved?.items) ? saved.items : []).flatMap(item => {
    const id = typeof item?.id === 'string' ? item.id : '';
    if (!id || seen.has(id)) return [];
    if (item.line === true) { seen.add(id); return [{ id, line: true }]; }
    const url = typeof item.url === 'string' ? pinUrl(item.url) : '';
    if (!url) return [];
    seen.add(id);
    const label = typeof item.label === 'string' ? item.label.trim().slice(0, 60) : '';
    return [{ id, url, label: label || pinName(url) }];
  }).slice(0, MAX_PINS);
  return { items, names: saved?.names === true };
}
