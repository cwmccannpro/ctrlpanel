// Projects overview: per-project productivity signals plus the filter / sort / view rules
// behind /projects. Pure (no React, no Supabase) so `node --test` can load it.
//
// Signals come only from relations the database already stores (see links.js):
//   tasks   → the project's linked To Do column (todo_board_id + todo_column_name)
//   notes   → knowledge_notes.project_id
// Nothing here is invented: a project without a linked column simply reports `linked: false`.
import { projectDigest } from './links.js';

export const PROJECT_STATUSES = ['Active', 'Paused', 'Complete'];
export const PROJECT_VIEWS = ['list', 'board', 'grid'];
export const PROJECT_SORTS = {
  attention: 'Needs attention',
  activity: 'Recent activity',
  created: 'Newest first',
  name: 'Name',
  open: 'Most open tasks',
};
/** Curated swatches for a project's own colour (user data, stored on the row). */
export const PROJECT_COLORS = ['#e11d48', '#f97316', '#f59e0b', '#10b981', '#14b8a6', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#64748b'];

export const statusOf = (project) => (PROJECT_STATUSES.includes(project?.status) ? project.status : 'Active');
const isOpen = (project) => statusOf(project) !== 'Complete';

/** Counts for the status strip. `all` is every project that is not Complete. */
export function statusCounts(projects = []) {
  const counts = { all: 0, Active: 0, Paused: 0, Complete: 0 };
  for (const project of projects) {
    const status = statusOf(project);
    counts[status] += 1;
    if (status !== 'Complete') counts.all += 1;
  }
  return counts;
}

const latest = (...values) => values.filter(Boolean).map(String).sort().at(-1) || null;

/**
 * Signals per project id: open/overdue/due-soon task counts, the next task to do, linked
 * note count and the most recent thing that happened (task added, note edited, project created).
 */
export function projectSignals({ projects = [], tasks = [], boards = [], notes = [], today, soonDays = 7 }) {
  const out = {};
  for (const project of projects) {
    const digest = projectDigest({ project, tasks, boards, notes, today, soonDays });
    const linked = Boolean(project.todo_board_id && project.todo_column_name);
    const mine = linked ? tasks.filter((t) => t.board_id === project.todo_board_id && t.column_name === project.todo_column_name) : [];
    const nextTask = digest.overdue[0] || digest.dueSoon[0] || null;
    const health = !linked && !digest.notes.length ? 'idle'
      : digest.overdue.length ? 'overdue'
        : digest.dueSoon.length ? 'due'
          : digest.open ? 'open' : 'clear';
    out[project.id] = {
      linked,
      open: digest.open,
      overdue: digest.overdue.length,
      dueSoon: digest.dueSoon.length,
      nextTask,
      notes: digest.notes.length,
      lastActivity: latest(project.created_at, ...mine.map((t) => t.created_at), ...digest.notes.map((n) => n.updated_at)),
      health,
    };
  }
  return out;
}

const EMPTY_SIGNAL = { linked: false, open: 0, overdue: 0, dueSoon: 0, nextTask: null, notes: 0, lastActivity: null, health: 'idle' };
export const signalOf = (signals, id) => signals?.[id] || EMPTY_SIGNAL;

/** Overview totals across the projects that are still open. */
export function overviewTotals(projects = [], signals = {}) {
  const live = projects.filter(isOpen);
  const sum = (key) => live.reduce((total, p) => total + signalOf(signals, p.id)[key], 0);
  return {
    active: live.filter((p) => statusOf(p) === 'Active').length,
    open: sum('open'),
    overdue: sum('overdue'),
    dueSoon: sum('dueSoon'),
    atRisk: live.filter((p) => signalOf(signals, p.id).overdue > 0).length,
  };
}

/** `status` is 'all' (everything not Complete) or one status. Search matches name, description and goal. */
export function filterProjects(projects = [], { status = 'all', query = '' } = {}) {
  const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  return projects.filter((project) => {
    if (status === 'all' ? !isOpen(project) : statusOf(project) !== status) return false;
    if (!words.length) return true;
    const text = `${project.name || ''} ${project.description || ''} ${project.goal || ''} ${statusOf(project)}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' });
const desc = (a, b) => String(b || '').localeCompare(String(a || ''));
const HEALTH_RANK = { overdue: 0, due: 1, open: 2, clear: 3, idle: 4 };

/** Sorts a copy; pinned projects always come first, in the order they were pinned. */
export function sortProjects(projects = [], sort = 'attention', signals = {}, pinned = []) {
  const s = (p) => signalOf(signals, p.id);
  const compare = {
    attention: (a, b) => (HEALTH_RANK[s(a).health] - HEALTH_RANK[s(b).health]) || (s(b).overdue - s(a).overdue)
      || (s(b).dueSoon - s(a).dueSoon) || (s(b).open - s(a).open) || byName(a, b),
    activity: (a, b) => desc(s(a).lastActivity, s(b).lastActivity) || byName(a, b),
    created: (a, b) => desc(a.created_at, b.created_at) || byName(a, b),
    name: byName,
    open: (a, b) => (s(b).open - s(a).open) || byName(a, b),
  }[sort] || byName;
  const pinIndex = (p) => { const i = pinned.indexOf(p.id); return i < 0 ? Infinity : i; };
  return [...projects].sort((a, b) => {
    const pa = pinIndex(a);
    const pb = pinIndex(b);
    if (pa !== pb) return pa === Infinity ? 1 : pb === Infinity ? -1 : pa - pb;
    return compare(a, b);
  });
}

/** Normalises `ui_preferences.projects` → { view, sort, pinned }. */
export function projectsPreferences(saved) {
  const value = saved && typeof saved === 'object' ? saved : {};
  return {
    view: PROJECT_VIEWS.includes(value.view) ? value.view : 'list',
    sort: Object.hasOwn(PROJECT_SORTS, value.sort) ? value.sort : 'attention',
    pinned: Array.isArray(value.pinned) ? [...new Set(value.pinned.filter((id) => typeof id === 'string' && id))].slice(0, 50) : [],
  };
}

export function togglePinned(pinned = [], id) {
  return pinned.includes(id) ? pinned.filter((item) => item !== id) : [...pinned, id];
}

/** Valid #rrggbb or the default accent-ish swatch. */
export const projectColor = (value) => (/^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : PROJECT_COLORS[0]);

/**
 * A project's recent history, newest first, built from what is stored: tasks added to its
 * column, notes edited, and the project's own creation.
 */
export function projectActivity({ project, tasks = [], notes = [], limit = 12 }) {
  const items = [];
  if (project?.created_at) items.push({ id: `project:${project.id}`, kind: 'project', at: project.created_at, text: 'Project created' });
  const linked = project?.todo_board_id && project?.todo_column_name;
  for (const task of linked ? tasks : []) {
    if (task.board_id !== project.todo_board_id || task.column_name !== project.todo_column_name || !task.created_at) continue;
    items.push({ id: `task:${task.id}`, kind: 'task', at: task.created_at, text: `Task added: ${task.title}`, taskId: task.id });
  }
  for (const note of notes) {
    if (note.project_id !== project?.id || !note.updated_at) continue;
    const created = note.created_at && note.created_at === note.updated_at;
    items.push({ id: `note:${note.id}`, kind: 'note', at: note.updated_at, text: `${created ? 'Note created' : 'Note edited'}: ${note.title}`, noteId: note.id });
  }
  return items.sort((a, b) => desc(a.at, b.at)).slice(0, limit);
}
