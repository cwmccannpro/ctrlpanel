// ============================================================
// CTRLpanel — a project page's sections
// One flat list per venture. Dashboard comes first, then the tabs chosen for it
// (lib/businessTabs.js). A business ends with Business setup.
// Pure so `node --test` can load it.
// ============================================================
import { PROJECT_TAB_TYPES, TAB_TYPES, defaultProjectTabs, describeTab, normalizeTabs, projectTabTypes } from './businessTabs.js';

const CONTACTS = { id: 'contacts', label: 'Contacts', icon: 'ti-users' };
export const BUSINESS_SETUP = { id: 'setup', label: 'Business setup', icon: 'ti-settings' };
export const CRM_VIEWS = [
  { id: 'pipeline', label: 'Pipeline', icon: 'ti-layout-kanban' },
  CONTACTS,
  { id: 'sheet', label: 'Sheet', icon: 'ti-table' },
];

const DASHBOARD = { id: '', label: 'Dashboard', icon: 'ti-layout-dashboard' };

/** Route segments a plain project or channel answers to ('business' turns it into one, 'crm' is an old link). */
export const PROJECT_TABS = new Set(['', 'business', 'crm', ...Object.keys(PROJECT_TAB_TYPES)]);
/** Route segments a business answers to. Hidden tabs still open by link. */
export const BUSINESS_TABS = new Set(['', ...Object.keys(TAB_TYPES), BUSINESS_SETUP.id]);

/** `tabs` is the venture's own list. For a business, `null` while it is still loading shows only the fixed ends. */
export function projectSections(project, tabs) {
  if (project?.kind === 'business') {
    const chosen = tabs === null ? [] : normalizeTabs(tabs);
    return [DASHBOARD, ...chosen.map((tab) => describeTab(tab)), BUSINESS_SETUP];
  }
  const types = projectTabTypes(project?.kind);
  return [DASHBOARD, ...normalizeTabs(tabs, defaultProjectTabs(project?.kind), types).map((tab) => describeTab(tab, types))];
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
