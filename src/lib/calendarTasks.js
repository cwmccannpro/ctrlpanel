import { columnsOf, compareTaskPriority } from './boards.js';
import { doneColumn } from './commandPalette.js';
import { dayKey } from './helpers.js';
import { hasProjectColumn, tasksOfProject } from './links.js';
import { KANBAN_COLUMNS } from './mockData.js';

export const OTHER = 'other';
export const sizes = {
  width: { min: 292, max: 600, initial: 344 },
  height: { min: 172, max: 900, initial: 300 },
};

export function dimension(axis, value) {
  const { min, max, initial } = sizes[axis];
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : initial;
}

// Resolve the link on every read so a column rename never strands a list.
export function taskSources(projects, boards) {
  const byId = new Map(boards.map(b => [b.id, b]));
  return projects.filter(p => !String(p.id).startsWith('tmp-')).map(project => {
    const board = byId.get(project.todo_board_id);
    const column = project.todo_column_name;
    const linked = hasProjectColumn(project) && board && columnsOf(board, KANBAN_COLUMNS).includes(column);
    return { id: project.id, name: project.name, project, board, column, linked: !!linked, completed: linked && column === doneColumn(board) };
  });
}

export function taskLayout(saved, sources) {
  const available = sources.filter(s => s.linked && !s.completed);
  const valid = new Set([OTHER, ...available.map(s => s.id)]);
  const widgets = [];
  if (Array.isArray(saved?.widgets)) {
    for (const item of saved.widgets) {
      if (!valid.delete(item?.id)) continue;
      const widget = { id: item.id };
      if (Number.isFinite(item.height)) widget.height = dimension('height', item.height);
      if (Number.isFinite(item.width)) widget.width = dimension('width', item.width);
      widgets.push(widget);
    }
  } else {
    widgets.push(...available.filter(s => s.project.status === 'Active').slice(0, 2).map(s => ({ id: s.id })), { id: OTHER });
  }
  if (!widgets.length) widgets.push({ id: OTHER });
  return { width: dimension('width', saved?.width), widgets };
}

export function taskLists(widgets, sources, tasks, blocks, scope, query, now = new Date()) {
  const until = new Date(now);
  until.setDate(until.getDate() + 7);
  const end = dayKey(until);
  const q = query.trim().toLowerCase();
  const filtered = tasks.filter(t =>
    (scope !== 'soon' || (t.due_date && t.due_date <= end)) &&
    (scope !== 'unplanned' || !blocks[t.id]) &&
    (!q || t.title?.toLowerCase().includes(q)));
  const byId = new Map(sources.map(s => [s.id, s]));
  const used = new Set();
  const lists = widgets.map(widget => {
    if (widget.id === OTHER) return { ...widget, name: widgets.length === 1 ? 'All tasks' : 'Other tasks' };
    const source = byId.get(widget.id);
    const rows = tasksOfProject(filtered, source?.project, [source?.board]);
    rows.forEach(t => used.add(t.id));
    return { ...widget, ...source, rows };
  });
  for (const list of lists) {
    if (list.id === OTHER) list.rows = filtered.filter(t => !used.has(t.id));
    list.rows.sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || compareTaskPriority(a, b));
  }
  return lists;
}
