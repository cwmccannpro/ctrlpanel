import { timeAgo } from '../../lib/helpers.js';
import { PROJECT_STATUSES, projectColor, signalOf, statusOf } from '../../lib/projectsOverview.js';
import ProjectHealthDot from './ProjectHealthDot.jsx';
import ProjectMenu from './ProjectMenu.jsx';
import ProjectNextTask from './ProjectNextTask.jsx';
import ProjectSignalChips from './ProjectSignalChips.jsx';
import ProjectIcon from './ProjectIcon.jsx';
import SelectBox, { SelectAll } from './SelectBox.jsx';

/** Table view: one row per project with inline status, task signals, next task and last activity. */
export default function ProjectsList({ projects, signals, pinned, drag, onOpen, onStatus, onDelete, selected, onSelect, menuItems }) {
  return (
    <div className="plist" role="table" aria-label="Projects">
      <div className="plist-row plist-head" role="row">
        <SelectAll rows={projects} selected={selected} onSelect={onSelect} label="Select all projects" />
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
            className={`plist-row plist-item${drag.dragging === project.id ? ' is-dragging' : ''}${selected.includes(project.id) ? ' is-selected' : ''}`}
            style={{ '--pcolor': projectColor(project.color) }}
            {...drag.source(project.id)} data-drag-label={project.name}
            onClick={() => onOpen(project.id)}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              if (event.key === 'Enter') onOpen(project.id);
              else if (event.key === 'Delete') onDelete(project);
            }}>
            <SelectBox project={project} selected={selected} onSelect={onSelect} />
            <span role="cell" className="plist-name">
              <ProjectIcon project={project} />
              <span className="plist-name-text">
                <span className="plist-title">
                  {pinned.includes(project.id) && <i className="ti ti-pin-filled plist-pin" aria-label="Pinned" />}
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
            <span role="cell" className="plist-actions" onClick={(event) => event.stopPropagation()}>
              <button type="button" className="btn btn--ghost btn--icon row-delete" title="Delete" aria-label={`Delete ${project.name}`} onClick={() => onDelete(project)}><i className="ti ti-trash" aria-hidden="true" /></button>
              <ProjectMenu items={menuItems(project)} label={`Actions for ${project.name}`} />
            </span>
          </div>
        );
      })}
    </div>
  );
}
