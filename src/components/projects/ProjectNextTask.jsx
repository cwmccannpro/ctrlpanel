import { relativeDay } from '../../lib/helpers.js';

/** The next task to do for a project (earliest overdue, else earliest due this week). */
export default function ProjectNextTask({ signal }) {
  const task = signal.nextTask;
  if (!task) return <span className="pnext pnext--empty">{signal.linked ? (signal.open ? 'Nothing due soon' : 'All clear') : '—'}</span>;
  return (
    <span className="pnext" title={task.title}>
      <span className="pnext-title">{task.title}</span>
      <span className={`pnext-due${signal.overdue ? ' is-late' : ''}`}>{relativeDay(task.due_date)}</span>
    </span>
  );
}
