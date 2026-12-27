import { Link } from 'react-router-dom';
import { timeAgo } from '../../lib/helpers.js';
import { todoColumnPath } from '../../lib/links.js';
import { workspacePath } from '../../lib/projectRoutes.js';
import ProjectNextTask from './ProjectNextTask.jsx';

/** One-line roll-up under a project's title: open / overdue / due this week / notes / next task. */
export default function ProjectGlance({ project, signal, onLink }) {
  const columnPath = signal.linked ? todoColumnPath(project.todo_board_id, project.todo_column_name) : null;
  const stat = (label, value, tone, to) => {
    const body = <><dd>{value}</dd><dt>{label}</dt></>;
    return <div className={`pglance-stat${tone ? ` is-${tone}` : ''}`}>{to ? <Link to={to}>{body}</Link> : body}</div>;
  };
  return (
    <dl className="pglance" aria-label="Project at a glance">
      {signal.linked ? <>
        {stat('Open tasks', signal.open, null, columnPath)}
        {stat('Overdue', signal.overdue, signal.overdue ? 'danger' : null, columnPath)}
        {stat('Due this week', signal.dueSoon, signal.dueSoon ? 'warn' : null, columnPath)}
      </> : (
        <div className="pglance-stat pglance-link">
          <button type="button" className="btn btn--ghost" onClick={onLink}><i className="ti ti-link" aria-hidden="true" /> Link a task column</button>
        </div>
      )}
      {stat('Notes', signal.notes, null, workspacePath(project, 'context'))}
      <div className="pglance-next">
        <dt>Next up</dt>
        <dd><ProjectNextTask signal={signal} /></dd>
      </div>
      <div className="pglance-ago"><dt>Last activity</dt><dd>{timeAgo(signal.lastActivity || project.created_at)}</dd></div>
    </dl>
  );
}
