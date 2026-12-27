import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Badge from './shared/Badge.jsx';
import { compareTaskPriority } from '../lib/boards.js';
import { dayKey, relativeDay } from '../lib/helpers.js';
import { doneColumn } from '../lib/commandPalette.js';
import { todoColumnPath } from '../lib/links.js';
import { insert, queryTable, update } from '../lib/supabase.js';
import { saveQuickTask } from '../lib/taskQuickAdd.js';
import { notifyDataChanged } from '../lib/useData.js';

/** Open tasks in a project's column, or across the `whole` board when the project has its own. */
export default function ProjectTasks({ board, column, whole = false }) {
  const [result, setResult] = useState(null);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const boardId = board.id;
  const done = doneColumn(board);
  useEffect(() => {
    let active = true;
    queryTable('tasks', {
      filters: { board_id: boardId, ...(whole ? {} : { column_name: column }) },
      select: 'id,title,priority,due_date,created_at,column_name',
      order: 'created_at',
      ascending: true,
      limit: 1000,
    }).then(({ data, error }) => {
      if (active) setResult({ rows: (data || []).filter((task) => !whole || task.column_name !== done), error: error?.message });
    }).catch((reason) => { if (active) setResult({ rows: [], error: reason.message }); });
    return () => { active = false; };
  }, [boardId, column, whole, done]);

  async function add(event) {
    event.preventDefault();
    if (saving || !text.trim()) return;
    setSaving(true);
    setError('');
    try {
      const saved = await saveQuickTask(text, board, column, insert);
      setResult((current) => ({ ...current, rows: [...(current?.rows || []), saved] }));
      setText('');
      notifyDataChanged('tasks');
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSaving(false);
    }
  }

  // Tick a task to move it to the board's Done column (Undo puts it back).
  async function finish(task) {
    setResult((current) => ({ ...current, rows: current.rows.filter((row) => row.id !== task.id) }));
    const { error: failed } = await update('tasks', task.id, { column_name: done });
    if (failed) {
      setResult((current) => ({ ...current, rows: [...current.rows, task] }));
      setError(failed.message);
    } else notifyDataChanged('tasks');
  }

  // Overdue first, then due soonest, then by priority.
  const today = dayKey(new Date());
  const rank = (task) => (task.due_date && task.due_date < today ? 0 : task.due_date ? 1 : 2);
  const tasks = result?.rows?.slice().sort((a, b) => rank(a) - rank(b)
    || String(a.due_date || '').localeCompare(String(b.due_date || '')) || compareTaskPriority(a, b));
  const overdue = tasks?.filter((task) => rank(task) === 0).length || 0;
  return <>
    {!result ? <p className="project-widget-empty" role="status">Loading tasks…</p>
      : result.error ? <p className="project-error" role="alert">{result.error}</p>
        : tasks.length === 0 ? <p className="project-widget-empty">{whole ? 'No open tasks.' : `No tasks in ${column}.`}</p>
          : <>{overdue > 0 && <p className="project-error">{overdue} overdue</p>}
          <ul className="project-widget-list">
            {tasks.slice(0, 8).map((task) => <li key={task.id} className={`project-task-row${rank(task) === 0 ? ' is-overdue' : ''}`}>
              {column !== done && <button type="button" className="project-task-check" aria-label={`Finish ${task.title}`} title={`Move to ${done}`} onClick={() => finish(task)}><i className="ti ti-circle" aria-hidden="true" /></button>}
              <Link to={todoColumnPath(boardId, task.column_name || column, task.id)}>{task.title}</Link>
              {task.due_date && <span className="list-row-meta">{relativeDay(task.due_date)}</span>}
              {task.priority && <Badge variant={task.priority}>{task.priority}</Badge>}
            </li>)}
          </ul>
          {tasks.length > 8 && <p className="list-row-meta">+{tasks.length - 8} more</p>}</>}
    <form className="project-task-add" onSubmit={add}>
      <input className="input" value={text} onChange={(event) => setText(event.target.value)} aria-label="New project task" placeholder="Add a task… @fri !high" disabled={!result || saving} />
      <button className="btn" disabled={!result || saving || !text.trim()}>{saving ? 'Adding…' : 'Add task'}</button>
    </form>
    {error && <p className="project-error" role="alert">{error}</p>}
    <Link className="project-widget-link" to={todoColumnPath(boardId, column)}>{whole ? 'Open task board' : `Open ${column} on task board`}<i className="ti ti-arrow-right" aria-hidden="true" /></Link>
  </>;
}
