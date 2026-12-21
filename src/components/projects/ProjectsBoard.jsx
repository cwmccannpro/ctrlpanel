import { PROJECT_STATUSES, statusOf } from '../../lib/projectsOverview.js';
import ProjectCard from './ProjectCard.jsx';

/** Kanban by status. Drag a card to another column to change its status. */
export default function ProjectsBoard({ projects, statusFilter, onAdd, ...cardProps }) {
  const statuses = statusFilter === 'all' ? PROJECT_STATUSES.filter((s) => s !== 'Complete') : [statusFilter];
  const { drag } = cardProps;
  return (
    <div className="pboard">
      {statuses.map((status) => {
        const items = projects.filter((project) => statusOf(project) === status);
        return (
          <section key={status} className={`pboard-col${drag.over === status ? ' is-over' : ''}`} aria-label={`${status} projects`} {...drag.target(status)}>
            <header className="pboard-col-head">
              <h2><span className={`pboard-dot pboard-dot--${status.toLowerCase()}`} aria-hidden="true" />{status}</h2>
              <span className="pboard-count">{items.length}</span>
            </header>
            <div className="pboard-cards">
              {items.map((project) => <ProjectCard key={project.id} project={project} compact {...cardProps} />)}
              {!items.length && <p className="pboard-empty">{drag.dragging ? 'Drop here' : `No ${status.toLowerCase()} projects`}</p>}
            </div>
            <button type="button" className="btn btn--ghost pboard-add" onClick={() => onAdd(status)}><i className="ti ti-plus" aria-hidden="true" /> New {status.toLowerCase()} project</button>
          </section>
        );
      })}
      {statusFilter === 'all' && (
        <section className={`pboard-col pboard-col--drop${drag.over === 'Complete' ? ' is-over' : ''}${drag.dragging ? ' is-visible' : ''}`} aria-label="Mark complete" {...drag.target('Complete')}>
          <i className="ti ti-circle-check" aria-hidden="true" />
          <span>Drop to complete</span>
        </section>
      )}
    </div>
  );
}
