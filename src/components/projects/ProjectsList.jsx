import { timeAgo } from '../../lib/helpers.js';
import { PROJECT_STATUSES, projectColor, signalOf, statusOf } from '../../lib/projectsOverview.js';
import ProjectHealthDot from './ProjectHealthDot.jsx';
import ProjectMenu from './ProjectMenu.jsx';
import ProjectNextTask from './ProjectNextTask.jsx';
import ProjectSignalChips from './ProjectSignalChips.jsx';
import { KINDS } from '../../lib/projectKinds.js';

/** Table view: one row per project with inline status, task signals, next task and last activity. */
export default function ProjectsList({ projects, signals, pinned, drag, onOpen, onStatus, menuItems }) {
  return (
    <div className="plist" role="table" aria-label="Projects">
      <div className="plist-row plist-head" role="row">
        <span role="columnheader">Project</span>
        <span role="columnheader">Status</span>
        <span role="columnheader" className="plist-hide-sm">Tasks</span>
        <span role="columnheader" className="plist-hide-md">Next up</span>
        <span role="columnheader" className="plist-hide-md">Activity</span>
        <span role="columnheader"><span className="sr-only">Actions</span></span>
      </div>
      {projects.map((project) => {
        const signal = signalOf(signals, project.id);
        return (
          <div key={project.id} role="row" tabIndex={0}
            className={`plist-row plist-item${drag.dragging === project.id ? ' is-dragging' : ''}`}
            style={{ '--pcolor': projectColor(project.color) }}
            {...drag.source(project.id)} data-drag-label={project.name}
            onClick={() => onOpen(project.id)}
            onKeyDown={(event) => { if (event.key === 'Enter' && event.target === event.currentTarget) onOpen(project.id); }}>
            <span role="cell" className="plist-name">
              <span className="pcolor-bar" aria-hidden="true" />
              <span className="plist-name-text">
                <span className="plist-title">
                  {pinned.includes(project.id) && <i className="ti ti-pin-filled plist-pin" aria-label="Pinned" />}
                  {KINDS[project.kind] && project.kind !== 'project' && <i className={`ti ${KINDS[project.kind].icon} plist-kind`} aria-label={KINDS[project.kind].label} title={KINDS[project.kind].label} />}
                  {project.name}
                </span>
                {(project.description || project.goal) && <span className="plist-desc">{project.description || project.goal}</span>}
              </span>
            </span>
            <span role="cell" onClick={(event) => event.stopPropagation()}>
              <select className={`select pstatus pstatus--${statusOf(project).toLowerCase()}`} value={statusOf(project)}
                aria-label={`Status of ${project.name}`} onChange={(event) => onStatus(project.id, event.target.value)}>
                {PROJECT_STATUSES.map((status) => <option key={status}>{status}</option>)}
              </select>
            </span>
            <span role="cell" className="plist-hide-sm plist-signals"><ProjectHealthDot signal={signal} /><ProjectSignalChips signal={signal} compact /></span>
            <span role="cell" className="plist-hide-md"><ProjectNextTask signal={signal} /></span>
            <span role="cell" className="plist-hide-md plist-muted">{timeAgo(signal.lastActivity || project.created_at)}</span>
            <span role="cell" className="plist-actions"><ProjectMenu items={menuItems(project)} label={`Actions for ${project.name}`} /></span>
          </div>
        );
      })}
    </div>
  );
}
