import { Link } from 'react-router-dom';
import { businessStats, money } from '../../lib/business.js';
import { describeTab, tabsOf } from '../../lib/businessTabs.js';
import { workspacePath } from '../../lib/projectRoutes.js';
import { PROJECT_STATUSES, projectColor, signalOf, statusOf } from '../../lib/projectsOverview.js';
import ProjectMenu from '../projects/ProjectMenu.jsx';
import ProjectSignalChips from '../projects/ProjectSignalChips.jsx';

/** One row per business: its tabs as shortcuts, status, tasks and the numbers to check first. */
export default function BusinessList({ rows, data, signals, pinned, menuItems, onStatus, selected, onSelect, onDelete }) {
  const businessOf = new Map(data.businesses.map((b) => [b.project_id, b]));
  const all = selected.length === rows.length;
  const toggle = (id) => onSelect(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id]);
  return (
    <div className="plist biz-list" role="table" aria-label="Businesses">
      <div className="plist-row plist-head" role="row">
        <span role="columnheader" className="biz-list-check">
          <input type="checkbox" checked={all} aria-label="Select all businesses" ref={(el) => { if (el) el.indeterminate = selected.length > 0 && !all; }}
            onChange={() => onSelect(all ? [] : rows.map((project) => project.id))} />
        </span>
        <span role="columnheader">Business</span>
        <span role="columnheader">Status</span>
        <span role="columnheader" className="plist-hide-sm">Tasks</span>
        <span role="columnheader" className="plist-hide-md">Leads</span>
        <span role="columnheader" className="plist-hide-md">Pipeline</span>
        <span role="columnheader" className="plist-hide-md">Rating</span>
        <span role="columnheader"><span className="sr-only">Actions</span></span>
      </div>
      {rows.map((project) => {
        const business = businessOf.get(project.id);
        const tabs = business ? tabsOf(business).map(describeTab) : [];
        const uses = (id) => tabs.some((tab) => tab.id === id);
        const stats = business && businessStats(data, { businessId: business.id });
        return (
          <div key={project.id} role="row" className={`plist-row plist-item${selected.includes(project.id) ? ' is-selected' : ''}`} style={{ '--pcolor': projectColor(project.color) }}>
            <span role="cell" className="biz-list-check"><input type="checkbox" checked={selected.includes(project.id)} aria-label={`Select ${project.name}`} onChange={() => toggle(project.id)} /></span>
            <span role="cell" className="plist-name">
              <span className="pcolor-bar" aria-hidden="true" />
              <span className="plist-name-text">
                <Link className="plist-title biz-list-title" to={workspacePath(project)}>
                  {pinned.includes(project.id) && <i className="ti ti-pin-filled plist-pin" aria-label="Pinned" />}
                  {project.name || 'Untitled'}{business?.kind === 'own' && <span className="badge">mine</span>}
                </Link>
                {business ? (
                  <span className="biz-list-tabs">
                    {tabs.map((tab) => tab.href
                      ? <a key={tab.id} href={tab.href} target="_blank" rel="noopener noreferrer" title={tab.label} aria-label={`${tab.label} for ${project.name}`}><i className={`ti ${tab.icon}`} aria-hidden="true" /></a>
                      : <Link key={tab.id} to={workspacePath(project, tab.id)} title={tab.label} aria-label={`${tab.label} for ${project.name}`}><i className={`ti ${tab.icon}`} aria-hidden="true" /></Link>)}
                  </span>
                ) : !data.loading && <Link className="biz-list-finish" to={workspacePath(project, 'setup')}>Finish setup</Link>}
              </span>
            </span>
            <span role="cell">
              <select className={`select pstatus pstatus--${statusOf(project).toLowerCase()}`} value={statusOf(project)}
                aria-label={`Status of ${project.name}`} onChange={(event) => onStatus(project.id, event.target.value)}>
                {PROJECT_STATUSES.map((status) => <option key={status}>{status}</option>)}
              </select>
            </span>
            <span role="cell" className="plist-hide-sm plist-signals"><ProjectSignalChips signal={signalOf(signals, project.id)} compact /></span>
            <span role="cell" className="plist-hide-md plist-muted">{uses('crm') ? stats.leads : '—'}</span>
            <span role="cell" className="plist-hide-md plist-muted">{uses('crm') ? money(stats.pipeline) : '—'}</span>
            <span role="cell" className="plist-hide-md plist-muted">{uses('reviews') && stats.rating ? `${stats.rating}★` : '—'}</span>
            <span role="cell" className="plist-actions">
              <button type="button" className="btn btn--ghost btn--icon biz-list-delete" title="Delete" aria-label={`Delete ${project.name}`} onClick={() => onDelete(project)}><i className="ti ti-trash" aria-hidden="true" /></button>
              <ProjectMenu items={menuItems(project, business)} label={`Actions for ${project.name}`} />
            </span>
          </div>
        );
      })}
    </div>
  );
}
