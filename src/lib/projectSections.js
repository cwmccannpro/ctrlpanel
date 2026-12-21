// ============================================================
// CTRLpanel — a project page's sections
// One flat list per project: Dashboard, then what the project is (a business's pipeline,
// contacts, reviews and automations, or a channel), then CRM, Excalidraw and Context,
// with business setup last. Import-free so `node --test` can load it.
// ============================================================

export const BUSINESS_VIEWS = [
  { id: 'pipeline', label: 'Pipeline', icon: 'ti-layout-kanban' },
  { id: 'contacts', label: 'Contacts', icon: 'ti-users' },
  { id: 'reviews', label: 'Reviews', icon: 'ti-star' },
  { id: 'automations', label: 'Automations', icon: 'ti-bolt' },
];
export const BUSINESS_SETUP = { id: 'setup', label: 'Business setup', icon: 'ti-building-cog' };
export const BUSINESS_TABS = new Set([...BUSINESS_VIEWS.map((v) => v.id), BUSINESS_SETUP.id]);

const DASHBOARD = { id: '', label: 'Dashboard', icon: 'ti-layout-dashboard' };
const CHANNEL = { id: 'channel', label: 'Channel', icon: 'ti-brand-youtube' };
const CRM = { id: 'crm', label: 'CRM', icon: 'ti-address-book' };
const CANVAS = { id: 'excalidraw', label: 'Excalidraw', icon: 'ti-pencil' };
const CONTEXT = { id: 'context', label: 'Context', icon: 'ti-notebook' };

/** Every route segment a project page answers to ('business' redirects or offers to switch on). */
export const PROJECT_TABS = new Set(['', 'business', CHANNEL.id, CRM.id, CANVAS.id, CONTEXT.id, ...BUSINESS_TABS]);

export function projectSections(project) {
  const kind = project?.kind;
  return [
    DASHBOARD,
    ...(kind === 'business' ? BUSINESS_VIEWS : []),
    ...(kind === 'channel' ? [CHANNEL] : []),
    ...(project?.crm_board_id ? [CRM] : []),
    CANVAS,
    CONTEXT,
    ...(kind === 'business' ? [BUSINESS_SETUP] : []),
  ];
}

/** Old links: /business and /business?view=settings land on the matching section. */
export function businessRedirect(view) {
  if (view === 'settings') return BUSINESS_SETUP.id;
  return BUSINESS_VIEWS.some((v) => v.id === view) ? view : 'pipeline';
}

/** Sections stack down the side when the main navigation runs across the top, and the other way round. */
export const sectionsVertical = (navigation, mobile) => !mobile && navigation?.layout === 'bubbles';
