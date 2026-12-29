// ============================================================
// CTRLpanel — the tabs a business's page shows
// Each business picks its own tabs (CRM, Task board, Reviews…), their order and their names,
// saved in `businesses.settings.tabs` as [{ id, label? } | { id: 'link-…', label, url }].
// Dashboard always comes first and Business setup last. A removed tab is only hidden: its
// data stays and old links to it keep working. Import-free so `node --test` can load it.
// ============================================================

export const TAB_TYPES = {
  crm: { id: 'crm', label: 'CRM', icon: 'ti-address-book', blurb: 'Pipeline, contacts and a lead form' },
  tasks: { id: 'tasks', label: 'Task board', icon: 'ti-layout-kanban', blurb: 'A board of its own: To do, In progress, Done' },
  marketing: { id: 'marketing', label: 'Marketing', icon: 'ti-target', blurb: 'Find prospects and track your offer' },
  reviews: { id: 'reviews', label: 'Reviews', icon: 'ti-star', blurb: 'Google reviews and review requests' },
  automations: { id: 'automations', label: 'Automations', icon: 'ti-bolt', blurb: 'Follow-ups that run by themselves' },
  context: { id: 'context', label: 'Knowledge', icon: 'ti-topology-star-3', blurb: 'What it is about, notes and files' },
  excalidraw: { id: 'excalidraw', label: 'Canvas', icon: 'ti-pencil', blurb: 'An Excalidraw board' },
};
/** What a channel or project can show. The channel tab only fits a channel. */
export const PROJECT_TAB_TYPES = {
  contacts: { id: 'contacts', label: 'Contacts', icon: 'ti-users', blurb: 'People, from a linked sheet' },
  channel: { id: 'channel', label: 'Channel', icon: 'ti-brand-youtube', blurb: 'Accounts and Content Factory setup' },
  tasks: { id: 'tasks', label: 'Tasks', icon: 'ti-layout-kanban', blurb: 'Its own list of work' },
  marketing: { id: 'marketing', label: 'Marketing', icon: 'ti-target', blurb: 'A posting goal and how you reach it' },
  excalidraw: { id: 'excalidraw', label: 'Excalidraw', icon: 'ti-pencil', blurb: 'A drawing board' },
  context: { id: 'context', label: 'Knowledge', icon: 'ti-topology-star-3', blurb: 'What it is about, notes and files' },
};
export const projectTabTypes = (kind) => Object.fromEntries(Object.entries(PROJECT_TAB_TYPES).filter(([id]) => id !== 'channel' || kind === 'channel'));
/** The tabs a channel or project starts with. */
export const defaultProjectTabs = (kind) => ['contacts', ...(kind === 'channel' ? ['channel'] : []), 'excalidraw', 'context'].map((id) => ({ id }));

export const TAB_LIST = Object.values(TAB_TYPES);
export const MAX_TABS = 14;
export const MAX_TAB_LABEL = 24;

/** Businesses made before tabs could be chosen keep everything they had, plus the task board. */
export const DEFAULT_TABS = TAB_LIST.map(({ id }) => ({ id }));

export const TAB_PRESETS = [
  { id: 'client', label: 'Client work', tabs: ['crm', 'marketing', 'tasks', 'context'] },
  { id: 'local', label: 'Local service', tabs: ['crm', 'tasks', 'reviews', 'automations', 'context'] },
  { id: 'simple', label: 'Just tasks', tabs: ['tasks', 'context'] },
  { id: 'all', label: 'Everything', tabs: TAB_LIST.map(({ id }) => id) },
];
export const NEW_BUSINESS_TABS = TAB_PRESETS[0].tabs.map((id) => ({ id }));

const LINK = /^link-[a-z0-9]{1,40}$/;
export const isLinkTab = (tab) => LINK.test(tab?.id || '');
export const newLinkId = () => `link-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A web address for a link tab, or '' when it can't be one. "acme.com" becomes https://acme.com/. */
export function tabUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    return ['https:', 'http:'].includes(url.protocol) && url.hostname.includes('.') ? url.href : '';
  } catch {
    return '';
  }
}

const cleanLabel = (value) => (typeof value === 'string' ? value.trim().slice(0, MAX_TAB_LABEL) : '');

/** Any saved value → a clean list. Drops unknown and repeated tabs and links that aren't web addresses. */
export function normalizeTabs(saved, fallback = DEFAULT_TABS, types = TAB_TYPES) {
  if (!Array.isArray(saved)) return fallback.map((tab) => ({ ...tab }));
  const seen = new Set();
  const tabs = [];
  for (const entry of saved) {
    const tab = typeof entry === 'string' ? { id: entry } : entry;
    if (!tab || seen.has(tab.id)) continue;
    const label = cleanLabel(tab.label);
    if (Object.hasOwn(types, tab.id)) tabs.push({ id: tab.id, ...(label && label !== types[tab.id].label ? { label } : {}) });
    else if (isLinkTab(tab) && tabUrl(tab.url)) tabs.push({ id: tab.id, label: label || 'Link', url: tabUrl(tab.url) });
    else continue;
    seen.add(tab.id);
    if (tabs.length >= MAX_TABS) break;
  }
  return tabs;
}

export const tabsOf = (business) => normalizeTabs(business?.settings?.tabs);
export const hasTab = (tabs, id) => tabs.some((tab) => tab.id === id);

/** The parts of the tab strip: label, icon, and `href` for a link tab. */
export function describeTab(tab, types = TAB_TYPES) {
  if (isLinkTab(tab)) return { id: tab.id, label: tab.label, icon: 'ti-external-link', href: tab.url };
  const type = types[tab.id];
  return { id: tab.id, label: tab.label || type.label, icon: type.icon };
}

export function moveTab(tabs, index, by) {
  const to = index + by;
  if (index < 0 || index >= tabs.length || to < 0 || to >= tabs.length) return tabs;
  const next = [...tabs];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Adds or removes a built-in tab. */
export const toggleTab = (tabs, id) => (hasTab(tabs, id) ? tabs.filter((tab) => tab.id !== id) : [...tabs, { id }]);

/** The preset these tabs match exactly (any order, ignoring names and links), or null. */
export function presetOf(tabs) {
  const ids = tabs.filter((tab) => !isLinkTab(tab)).map((tab) => tab.id).sort().join();
  return TAB_PRESETS.find((preset) => [...preset.tabs].sort().join() === ids)?.id || null;
}
