// ============================================================
// CTRLpanel — project dashboard layout (import-free, tested in projectWorkspace.test.mjs)
// Works like the main dashboard: 1–4 columns of widgets, each widget an item
// { uid, id, cfg, h }, column widths as fractions. Saved per project in
// ui_preferences[`projectDashboard-<id>`]; "Use for every business" saves the same shape
// in ui_preferences[`projectDashboard-default-<kind>`], which projects without their own
// layout start from. Widgets from the main dashboard are allowed too: their ids are
// prefixed `main:` and their settings live in `cfg`, like on the main dashboard.
// ============================================================

// `kinds` limits a widget to businesses or channels; no `kinds` means every project.
// `tabs` hides it on a business that uses none of those tabs (project.tabs, when known).
export const PROJECT_WIDGETS = {
  tasks: { title: 'Tasks', icon: 'ti-checkbox', group: 'Work', description: 'Open tasks in this project’s list: overdue first, tick to finish, quick add.' },
  coming: { title: 'Coming up', icon: 'ti-calendar-event', group: 'Work', description: 'Calendar events that mention this project.' },
  activity: { title: 'Activity', icon: 'ti-history', group: 'Work', description: 'What changed lately across tasks and notes.' },
  charter: { title: 'Charter', icon: 'ti-target-arrow', group: 'Work', description: 'Summary, objective and the numbers that define done.' },
  services: { title: 'Services', icon: 'ti-link', group: 'Work', description: 'Quick links to the tools this project runs on.' },
  context: { title: 'Context notes', icon: 'ti-notebook', group: 'Work', description: 'The latest notes written for this project.' },
  canvas: { title: 'Excalidraw preview', icon: 'ti-pencil', group: 'Work', description: 'A preview of the project canvas.' },
  crm: { title: 'CRM priorities', icon: 'ti-address-book', group: 'Work', description: 'Top contacts from the linked CRM page.', needsCrm: true },
  numbers: { tabs: ['crm'], title: 'Numbers', icon: 'ti-chart-bar', group: 'Business', kinds: ['business'], description: 'Leads, pipeline, won, rating and review requests.' },
  needs: { tabs: ['crm', 'reviews'], title: 'Needs you', icon: 'ti-bell', group: 'Business', kinds: ['business'], description: 'New leads, reviews to answer, unhappy customers, stuck deals.' },
  pipeline: { tabs: ['crm'], title: 'Pipeline', icon: 'ti-layout-kanban', group: 'Business', kinds: ['business'], description: 'Deals and value in each stage.' },
  leads: { tabs: ['crm'], title: 'New leads', icon: 'ti-user-plus', group: 'Business', kinds: ['business'], description: 'The newest contacts, one tap to open.' },
  reviews: { tabs: ['reviews'], title: 'Reviews', icon: 'ti-star', group: 'Business', kinds: ['business'], description: 'Rating, replies waiting and the latest reviews.' },
  automations: { tabs: ['automations'], title: 'Automations', icon: 'ti-bolt', group: 'Business', kinds: ['business'], description: 'Which automations ran and any messages that failed.' },
  channel: { title: 'Channel', icon: 'ti-brand-youtube', group: 'Channel', kinds: ['channel'], description: 'Folder, platforms, linked accounts and the setup prompt.' },
};

// Old v1 ids → new ones.
const RENAMED = { upcoming: 'tasks', business: 'needs' };

export const DEFAULT_LAYOUTS = {
  project: [['tasks', 'charter'], ['coming', 'activity', 'services']],
  business: [['numbers', 'needs', 'pipeline'], ['tasks', 'reviews', 'leads']],
  channel: [['channel', 'tasks'], ['coming', 'context']],
};
export const MAX_COLUMNS = 4;
export const MIN_PROJECT_WIDGET_HEIGHT = 124;
export const MAX_PROJECT_WIDGET_HEIGHT = 900;
export const MAIN_PREFIX = 'main:';

export const isMainWidget = (id) => typeof id === 'string' && id.startsWith(MAIN_PREFIX);

/** Can this widget go on this project? Main-dashboard widgets fit everywhere. */
export function widgetFits(id, project) {
  if (isMainWidget(id)) return id.length > MAIN_PREFIX.length;
  const def = PROJECT_WIDGETS[id];
  if (!def) return false;
  if (def.needsCrm && !project?.crm_board_id) return false;
  if (def.tabs && Array.isArray(project?.tabs) && !def.tabs.some((id) => project.tabs.includes(id))) return false;
  return !def.kinds || def.kinds.includes(project?.kind || 'project');
}

export function projectWidgetHeight(value) {
  return Number.isFinite(value)
    ? Math.round(Math.max(MIN_PROJECT_WIDGET_HEIGHT, Math.min(MAX_PROJECT_WIDGET_HEIGHT, value)))
    : null;
}

const width = (value) => (Number.isFinite(value) ? Math.max(1, Math.min(4, Math.round(value * 2) / 2)) : 1);
let counter = 0;
export const newUid = () => `w${Date.now().toString(36)}${(counter++).toString(36)}`;
const item = (id, extra = {}) => ({ uid: extra.uid || newUid(), id, cfg: extra.cfg && typeof extra.cfg === 'object' ? extra.cfg : {}, h: projectWidgetHeight(extra.h) });

export function defaultProjectLayout(kind = 'project') {
  const columns = (DEFAULT_LAYOUTS[kind] || DEFAULT_LAYOUTS.project).map((ids) => ids.map((id) => item(id, { uid: id })));
  return { v: 2, columns, widths: columns.map((_, i) => (i === 0 ? 2 : 1)) };
}

/**
 * Any saved shape → { v:2, columns:[[item]], widths:[n] }. Accepts the v1 shape
 * ({ columns:[[id]], sideWidth, heights }). Drops unknown and duplicate widgets but keeps
 * ones that don't fit this project's kind out of sight rather than losing their settings.
 */
export function projectLayout(saved, kind = 'project') {
  if (!saved || !Array.isArray(saved.columns) || !saved.columns.length || !saved.columns.every(Array.isArray)) {
    return defaultProjectLayout(kind);
  }
  const seen = new Set();
  const columns = saved.columns.slice(0, MAX_COLUMNS).map((column) => column.map((entry) => {
    const raw = typeof entry === 'string' ? { id: entry, uid: entry, h: saved.heights?.[entry] } : entry;
    const id = RENAMED[raw?.id] || raw?.id;
    if (!id || (!PROJECT_WIDGETS[id] && !isMainWidget(id))) return null;
    const uid = String(raw.uid || id);
    const key = isMainWidget(id) ? uid : id; // a main widget can appear more than once
    if (seen.has(key)) return null;
    seen.add(key);
    return item(id, { ...raw, uid });
  }).filter(Boolean));
  const widths = Array.isArray(saved.widths) && saved.widths.length === columns.length
    ? saved.widths.map(width)
    : columns.length === 2 && Number.isFinite(saved.sideWidth)
      ? [width((100 - saved.sideWidth) / saved.sideWidth), 1]
      : columns.map((_, i) => (i === 0 && columns.length > 1 ? 2 : 1));
  return { v: 2, columns, widths };
}

/** The layout a project shows: its own, else the template for its kind, else the built-in default. */
export function resolveProjectLayout(preferences, project) {
  const kind = project?.kind || 'project';
  const own = preferences?.[`projectDashboard-${project?.id}`];
  if (own?.columns) return { layout: projectLayout(own, kind), source: 'own' };
  const template = preferences?.[`projectDashboard-default-${kind}`];
  if (template?.columns) return { layout: projectLayout(template, kind), source: 'template' };
  return { layout: defaultProjectLayout(kind), source: 'default' };
}

/** Moves a widget (by uid) to `column`, before the widget `before` (uid) or at the end. Null column removes it. */
export function moveProjectWidget(layout, uid, column, before) {
  if (uid === before) return layout;
  const moving = layout.columns.flat().find((it) => it.uid === uid);
  const columns = layout.columns.map((col) => col.filter((it) => it.uid !== uid));
  if (column == null || !moving) return { ...layout, columns };
  if (!columns[column]) return layout;
  const at = before ? columns[column].findIndex((it) => it.uid === before) : -1;
  columns[column] = at < 0 ? [...columns[column], moving] : [...columns[column].slice(0, at), moving, ...columns[column].slice(at)];
  return { ...layout, columns };
}

export function addProjectWidget(layout, id, column = 0, cfg = {}) {
  const target = Math.min(Math.max(column, 0), layout.columns.length - 1);
  const columns = layout.columns.map((col, i) => (i === target ? [...col, item(id, { uid: isMainWidget(id) ? undefined : id, cfg })] : col));
  return { ...layout, columns };
}

export function addProjectColumn(layout) {
  if (layout.columns.length >= MAX_COLUMNS) return layout;
  return { ...layout, columns: [...layout.columns, []], widths: [...layout.widths, 1] };
}

/** Removing a column moves its widgets into its neighbour, never loses them. */
export function removeProjectColumn(layout, index) {
  if (layout.columns.length <= 1) return layout;
  const into = index === 0 ? 1 : index - 1;
  const columns = layout.columns.map((col, i) => (i === into ? (into < index ? [...col, ...layout.columns[index]] : [...layout.columns[index], ...col]) : col));
  return { ...layout, columns: columns.filter((_, i) => i !== index), widths: layout.widths.filter((_, i) => i !== index) };
}

export function setProjectWidth(layout, index, value) {
  return { ...layout, widths: layout.widths.map((w, i) => (i === index ? width(value) : w)) };
}

export function updateProjectWidget(layout, uid, patch) {
  return { ...layout, columns: layout.columns.map((col) => col.map((it) => (it.uid === uid ? { ...it, ...patch, h: 'h' in patch ? projectWidgetHeight(patch.h) : it.h } : it))) };
}

/** Project widgets not on the dashboard yet, for the picker. */
export function availableProjectWidgets(layout, project) {
  const used = new Set(layout.columns.flat().map((it) => it.id));
  return Object.keys(PROJECT_WIDGETS).filter((id) => widgetFits(id, project) && !used.has(id));
}

export function serializeProjectLayout(layout) {
  return {
    v: 2,
    widths: layout.widths.map(width),
    columns: layout.columns.map((col) => col.map(({ uid, id, cfg, h }) => ({ uid, id, ...(cfg && Object.keys(cfg).length ? { cfg } : {}), ...(h ? { h } : {}) }))),
  };
}
