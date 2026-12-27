import { timeAgo } from '../../lib/helpers.js';
import { projectColor, signalOf, statusOf } from '../../lib/projectsOverview.js';
import Badge from '../shared/Badge.jsx';
import ProjectHealthDot from './ProjectHealthDot.jsx';
import ProjectMenu from './ProjectMenu.jsx';
import ProjectNextTask from './ProjectNextTask.jsx';
import ProjectSignalChips from './ProjectSignalChips.jsx';
import { KINDS } from '../../lib/projectKinds.js';

const STATUS_VARIANT = { Active: 'green', Paused: 'warm', Complete: 'accent' };

/** A project as a card — used by both the Board (compact) and Grid views. */
export default function ProjectCard({ project, signals, pinned, drag, onOpen, menuItems, compact = false }) {
  const signal = signalOf(signals, project.id);
  const status = statusOf(project);
  return (
    <article tabIndex={0} aria-label={project.name}
      className={`pcard${compact ? ' pcard--compact' : ''}${drag.dragging === project.id ? ' is-dragging' : ''}`}
      style={{ '--pcolor': projectColor(project.color) }}
      {...drag.source(project.id)} data-drag-label={project.name}
      onClick={() => onOpen(project.id)}
      onKeyDown={(event) => { if (event.key === 'Enter' && event.target === event.currentTarget) onOpen(project.id); }}>
      <header className="pcard-head">
        <ProjectHealthDot signal={signal} />
        <h3 className="pcard-title">
          {pinned.includes(project.id) && <i className="ti ti-pin-filled plist-pin" aria-label="Pinned" />}
          {KINDS[project.kind] && project.kind !== 'project' && <i className={`ti ${KINDS[project.kind].icon} plist-kind`} aria-label={KINDS[project.kind].label} title={KINDS[project.kind].label} />}
          {project.name}
        </h3>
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
