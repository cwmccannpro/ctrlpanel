import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import { useToast } from '../components/Toaster.jsx';
import ProjectSettings from '../components/ProjectSettings.jsx';
import BusinessCreate from '../components/business/BusinessCreate.jsx';
import BusinessDelete from '../components/business/BusinessDelete.jsx';
import BusinessList from '../components/business/BusinessList.jsx';
import BusinessNeeds from '../components/business/BusinessNeeds.jsx';
import BusinessNumbers from '../components/business/BusinessNumbers.jsx';
import BusinessTabsEditor from '../components/business/BusinessTabsEditor.jsx';
import { saveRow, useBusinessData } from '../lib/businessStore.js';
import { businessStats, needsAttention } from '../lib/business.js';
import { workspacePath } from '../lib/projectRoutes.js';
import { PROJECT_STATUSES, filterProjects, projectsPreferences, sortProjects, statusCounts, statusOf, togglePinned } from '../lib/projectsOverview.js';
import { useProjectSignals } from '../lib/useProjectSignals.js';
import '../styles/projects.css';
import '../styles/projectsOverview.css';
import '../styles/business.css';

const FILTERS = [['all', 'Open'], ['Active', 'Active'], ['Paused', 'Paused'], ['Complete', 'Complete']];
const typing = (el) => el?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]');

/** Every business in one list: what needs you, how each is doing, and everything to manage them. */
export default function Businesses() {
  const { projects } = useWorkspace();
  const { settings, updateUiPreferences } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [tabsFor, setTabsFor] = useState(null); // { project, business }
  const [selected, setSelected] = useState([]); // project ids
  const [deleting, setDeleting] = useState(null); // projects to confirm
  const search = useRef(null);
  const data = useBusinessData();
  const rows = useMemo(() => projects.rows.filter((project) => project.kind === 'business'), [projects.rows]);
  const { signals } = useProjectSignals(rows);
  const needs = useMemo(() => needsAttention(data), [data]);
  const { pinned } = projectsPreferences(settings?.ui_preferences?.projects);
  const status = PROJECT_STATUSES.includes(params.get('status')) ? params.get('status') : 'all';
  const counts = statusCounts(rows);
  const visible = sortProjects(filterProjects(rows, { status, query }), 'name', signals, pinned);
  // Only what is on screen can be acted on, so a filter never hides something about to be deleted.
  const chosen = visible.filter((project) => selected.includes(project.id));

  // ?new=1 (command palette, dashboard) opens the dialog once.
  useEffect(() => {
    if (!params.get('new')) return;
    setCreating(true);
    const next = new URLSearchParams(params);
    next.delete('new');
    setParams(next, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return;
      if (event.key === '/' && search.current) { event.preventDefault(); search.current.focus(); }
      else if (event.key === 'n' || event.key === 'N') { event.preventDefault(); setCreating(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const setStatusFilter = (value) => {
    const next = new URLSearchParams(params);
    if (value === 'all') next.delete('status'); else next.set('status', value);
    setParams(next, { replace: true });
  };
  async function changeStatus(id, next) {
    const project = rows.find((row) => row.id === id);
    if (!project || statusOf(project) === next) return;
    const previous = statusOf(project);
    const { error } = await projects.patch(id, { status: next });
    if (!error) toast({ message: `“${project.name}” moved to ${next}`, action: { label: 'Undo', onClick: () => projects.patch(id, { status: previous }) } });
  }
  async function saveDetails(project, changes) {
    const { error } = await projects.patch(project.id, changes);
    if (error) throw new Error(error.message);
    const business = data.businesses.find((b) => b.project_id === project.id);
    if (changes.name && business) { await saveRow('businesses', business.id, { name: changes.name.slice(0, 120) }); data.reload(); }
  }
  const menuItems = (project, business) => [
    { label: 'Open', icon: 'ti-arrow-up-right', onClick: () => navigate(workspacePath(project)) },
    business && { label: 'Edit tabs…', icon: 'ti-adjustments-horizontal', onClick: () => setTabsFor({ project, business }) },
    { label: 'Edit details…', icon: 'ti-pencil', onClick: () => setEditing(project) },
    { label: 'Business setup', icon: 'ti-settings', onClick: () => navigate(workspacePath(project, 'setup')) },
    { label: pinned.includes(project.id) ? 'Unpin' : 'Pin to top', icon: pinned.includes(project.id) ? 'ti-pinned-off' : 'ti-pin',
      onClick: () => updateUiPreferences('projects', { pinned: togglePinned(pinned, project.id) }).catch(() => toast({ tone: 'error', message: 'Could not save the pin.' })) },
    'divider',
    { label: 'Delete…', icon: 'ti-trash', danger: true, onClick: () => setDeleting([project]) },
  ];

  return (
    <div className="projects-page fade-in">
      <div className="page-header projects-header">
        <h1 className="page-title">Businesses</h1>
        <div className="projects-tools">
          {rows.length > 0 && <>
            <div className="segmented biz-status-filter" role="group" aria-label="Status">
              {FILTERS.map(([id, label]) => (
                <button key={id} type="button" className={status === id ? 'active' : ''} aria-pressed={status === id} onClick={() => setStatusFilter(id)}>
                  {label}{counts[id] > 0 && <span className="segmented-count">{counts[id]}</span>}
                </button>
              ))}
            </div>
            <label className="projects-search">
              <i className="ti ti-search" aria-hidden="true" />
              <input ref={search} className="input" type="search" value={query} placeholder="Search" aria-label="Search businesses" onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Escape') { setQuery(''); event.currentTarget.blur(); } }} />
              {!query && <kbd aria-hidden="true">/</kbd>}
            </label>
          </>}
          <button type="button" className="btn btn--accent" title="New business (N)" onClick={() => setCreating(true)}><i className="ti ti-plus" aria-hidden="true" /> New business</button>
        </div>
      </div>

      {data.error && <p className="project-error" role="alert">{data.error} <button type="button" className="btn btn--ghost btn--xs" onClick={data.reload}>Try again</button></p>}
      {data.businesses.length > 0 && <BusinessNumbers stats={businessStats(data)} />}
      {needs.length > 0 && <section className="biz-rollup" aria-label="Needs you"><BusinessNeeds items={needs.slice(0, 6)} businesses={data.businesses} /></section>}

      {projects.loading && !projects.rows.length ? <p className="body-text">Loading…</p>
        : !rows.length ? (
          <div className="placeholder">
            <i className="ti ti-building-store" />
            <h2>No businesses yet</h2>
            <p>Add one with just a name, then pick the tabs it needs, like a CRM or a task board.</p>
            <button type="button" className="btn btn--accent" onClick={() => setCreating(true)}><i className="ti ti-plus" /> New business</button>
          </div>
        ) : !visible.length ? (
          <div className="placeholder projects-empty">
            <i className="ti ti-filter-off" />
            <h2>Nothing matches</h2>
            <button type="button" className="btn" onClick={() => { setQuery(''); setStatusFilter('all'); }}>Clear filters</button>
          </div>
        ) : <>
          {chosen.length > 0 && (
            <div className="biz-selection" role="toolbar" aria-label="Selected businesses">
              <span aria-live="polite">{chosen.length} selected</span>
              <button type="button" className="btn btn--sm btn--ghost" onClick={() => setSelected([])}>Clear</button>
              <button type="button" className="btn btn--sm btn--danger" onClick={() => setDeleting(chosen)}><i className="ti ti-trash" aria-hidden="true" /> Delete</button>
            </div>
          )}
          <BusinessList rows={visible} data={data} signals={signals} pinned={pinned} menuItems={menuItems} onStatus={changeStatus}
            selected={chosen.map((project) => project.id)} onSelect={setSelected} onDelete={(project) => setDeleting([project])} />
        </>}

      {creating && <BusinessCreate onClose={() => setCreating(false)} />}
      {tabsFor && <BusinessTabsEditor {...tabsFor} onClose={() => setTabsFor(null)} />}
      {deleting && <BusinessDelete projects={deleting} onClose={() => setDeleting(null)} onDeleted={() => setSelected([])} />}
      {editing && <ProjectSettings project={editing} onClose={() => setEditing(null)} onSave={(changes) => saveDetails(editing, changes)}
        onDelete={async () => { const { error } = await projects.remove(editing.id); if (error) throw new Error(error.message); data.reload(); }} />}
    </div>
  );
}
