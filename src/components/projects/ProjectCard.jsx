import { timeAgo } from '../../lib/helpers.js';
import { projectColor, signalOf, statusOf } from '../../lib/projectsOverview.js';
import Badge from '../shared/Badge.jsx';
import ProjectHealthDot from './ProjectHealthDot.jsx';
import ProjectMenu from './ProjectMenu.jsx';
import ProjectNextTask from './ProjectNextTask.jsx';
import ProjectSignalChips from './ProjectSignalChips.jsx';
import ProjectIcon from './ProjectIcon.jsx';

const STATUS_VARIANT = { Active: 'green', Paused: 'warm', Complete: 'accent' };

/** A project as a card — used by both the Board (compact) and Grid views. */
export default function ProjectCard({ project, signals, pinned, drag, onOpen, onDelete, menuItems, compact = false }) {
  const signal = signalOf(signals, project.id);
  const status = statusOf(project);
  return (
    <article tabIndex={0} aria-label={project.name}
      className={`pcard${compact ? ' pcard--compact' : ''}${drag.dragging === project.id ? ' is-dragging' : ''}`}
      style={{ '--pcolor': projectColor(project.color) }}
      {...drag.source(project.id)} data-drag-label={project.name}
      onClick={() => onOpen(project.id)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter') onOpen(project.id);
        else if (event.key === 'Delete') onDelete(project);
      }}>
      <header className="pcard-head">
        <ProjectIcon project={project} />
        <h3 className="pcard-title">
          {pinned.includes(project.id) && <i className="ti ti-pin-filled plist-pin" aria-label="Pinned" />}
          {project.name}
        </h3>
        <ProjectHealthDot signal={signal} />
        <button type="button" className="btn btn--ghost btn--icon row-delete" title="Delete" aria-label={`Delete ${project.name}`}
          onClick={(event) => { event.stopPropagation(); onDelete(project); }}><i className="ti ti-trash" aria-hidden="true" /></button>
        <ProjectMenu items={menuItems(project)} label={`Actions for ${project.name}`} />
      </header>
      {!compact && <p className="pcard-desc">{project.description || project.goal || 'No description yet.'}</p>}
      {!compact && project.goal && project.description && <p className="pcard-goal"><i className="ti ti-target-arrow" aria-hidden="true" />{project.goal}</p>}
      <div className="pcard-next"><span className="pcard-label">Next up</span><ProjectNextTask signal={signal} /></div>
      <footer className="pcard-foot">
        <ProjectSignalChips signal={signal} compact={compact} />
        {!compact && <Badge variant={STATUS_VARIANT[status]}>{status}</Badge>}
        <span className="pcard-ago">{timeAgo(signal.lastActivity || project.created_at)}</span>
      </footer>
    </article>
  );
}
