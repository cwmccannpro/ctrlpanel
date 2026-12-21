import { PROJECT_STATUSES } from '../../lib/projectsOverview.js';

const LABEL = { all: 'All open', Active: 'Active', Paused: 'Paused', Complete: 'Complete' };
const ICON = { all: 'ti-stack-2', Active: 'ti-player-play', Paused: 'ti-player-pause', Complete: 'ti-circle-check' };

/**
 * Status filter pills with live counts. While a project is being dragged, each status pill
 * is also a drop target that moves the project to that status.
 */
export default function ProjectStatusStrip({ value, counts, onChange, drag }) {
  return (
    <div className="pstrip" role="tablist" aria-label="Filter projects by status">
      {['all', ...PROJECT_STATUSES].map((status) => {
        const droppable = status !== 'all' && drag.dragging;
        return (
          <button key={status} type="button" role="tab" aria-selected={value === status}
            className={`pstrip-pill pstrip-pill--${status.toLowerCase()}${value === status ? ' is-on' : ''}${droppable ? ' is-target' : ''}${drag.over === status ? ' is-over' : ''}`}
            onClick={() => onChange(status)} {...(status === 'all' ? {} : drag.target(status))}>
            <span className="pstrip-count">{counts[status]}</span>
            <span className="pstrip-label"><i className={`ti ${ICON[status]}`} aria-hidden="true" />{LABEL[status]}</span>
          </button>
        );
      })}
    </div>
  );
}
