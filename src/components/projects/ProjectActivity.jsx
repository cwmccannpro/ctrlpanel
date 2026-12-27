import { Link } from 'react-router-dom';
import { timeAgo } from '../../lib/helpers.js';
import { todoColumnPath } from '../../lib/links.js';
import { projectActivity } from '../../lib/projectsOverview.js';
import { workspacePath } from '../../lib/projectRoutes.js';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import { useProjectSignals } from '../../lib/useProjectSignals.js';

const ICON = { project: 'ti-flag', task: 'ti-checkbox', note: 'ti-notebook' };

/** Activity timeline widget: tasks added to the project's column, notes edited, project created. */
export default function ProjectActivity({ project }) {
  const { todoBoards } = useWorkspace();
  const { tasks, notes, loading, error } = useProjectSignals([project]);
  const items = projectActivity({ project, tasks, notes, boards: todoBoards.rows, limit: 10 });
  const href = (item) => item.kind === 'task' ? todoColumnPath(project.todo_board_id, project.todo_column_name, item.taskId)
    : item.kind === 'note' ? `${workspacePath(project, 'context')}?note=${item.noteId}` : null;
  if (loading) return <p className="project-widget-empty" role="status">Loading activity…</p>;
  if (error) return <p className="project-error" role="alert">{error.message || 'Could not load activity.'}</p>;
  return (
    <ol className="pactivity">
      {items.map((item) => {
        const to = href(item);
        return (
          <li key={item.id} className={`pactivity-item pactivity-item--${item.kind}`}>
            <span className="pactivity-icon" aria-hidden="true"><i className={`ti ${ICON[item.kind]}`} /></span>
            <span className="pactivity-text">{to ? <Link to={to}>{item.text}</Link> : item.text}</span>
            <time className="pactivity-at" dateTime={item.at}>{timeAgo(item.at)}</time>
          </li>
        );
      })}
    </ol>
  );
}
