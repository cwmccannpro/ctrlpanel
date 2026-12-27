// ============================================================
// CTRLpanel — a project page's sections
// One flat list per project. A plain project or channel has fixed sections: Dashboard,
// Contacts (its linked CRM sheet), Channel, Excalidraw and Context. A business shows the tabs
// chosen for it (lib/businessTabs.js) between Dashboard and Business setup.
// Pure so `node --test` can load it.
// ============================================================
import { TAB_TYPES, describeTab, normalizeTabs } from './businessTabs.js';

const CONTACTS = { id: 'contacts', label: 'Contacts', icon: 'ti-users' };
export const BUSINESS_SETUP = { id: 'setup', label: 'Business setup', icon: 'ti-settings' };
export const CRM_VIEWS = [
  { id: 'pipeline', label: 'Pipeline', icon: 'ti-layout-kanban' },
  CONTACTS,
  { id: 'sheet', label: 'Sheet', icon: 'ti-table' },
];

const DASHBOARD = { id: '', label: 'Dashboard', icon: 'ti-layout-dashboard' };
const CHANNEL = { id: 'channel', label: 'Channel', icon: 'ti-brand-youtube' };
const CANVAS = { id: 'excalidraw', label: 'Excalidraw', icon: 'ti-pencil' };
const CONTEXT = { id: 'context', label: 'Context', icon: 'ti-notebook' };

/** Route segments a plain project or channel answers to ('business' turns it into one, 'crm' is an old link). */
export const PROJECT_TABS = new Set(['', 'business', 'crm', CONTACTS.id, CHANNEL.id, CANVAS.id, CONTEXT.id]);
/** Route segments a business answers to. Hidden tabs still open by link. */
export const BUSINESS_TABS = new Set(['', ...Object.keys(TAB_TYPES), BUSINESS_SETUP.id]);

/** `tabs` is a business's own list; `null` while it is still loading shows only the fixed ends. */
export function projectSections(project, tabs) {
  if (project?.kind === 'business') {
    const chosen = tabs === null ? [] : normalizeTabs(tabs);
    return [DASHBOARD, ...chosen.map(describeTab), BUSINESS_SETUP];
  }
  return [DASHBOARD, CONTACTS, ...(project?.kind === 'channel' ? [CHANNEL] : []), CANVAS, CONTEXT];
}

/**
 * Where an old business link now lives, or null when `tab` is current. /pipeline and /contacts
 * are views of the CRM tab, and /business?view=x was the first layout of all.
 */
export function businessRedirect(tab, view) {
  if (tab === 'pipeline') return 'crm';
  if (tab === 'contacts') return 'crm?view=contacts';
  if (tab === 'business') {
    if (view === 'settings' || view === 'setup') return BUSINESS_SETUP.id;
    if (view === 'reviews' || view === 'automations') return view;
    if (view === 'contacts') return 'crm?view=contacts';
    return view === 'pipeline' ? 'crm' : '';
  }
  return BUSINESS_TABS.has(tab) ? null : '';
}

/** Sections stack down the side when the main navigation runs across the top, and the other way round. */
export const sectionsVertical = (navigation, mobile) => !mobile && navigation?.layout === 'bubbles';
