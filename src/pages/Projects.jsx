import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import { useToast } from '../components/Toaster.jsx';
import ProjectSettings from '../components/ProjectSettings.jsx';
import ProjectCreate from '../components/projects/ProjectCreate.jsx';
import ProjectStatusStrip from '../components/projects/ProjectStatusStrip.jsx';
import ProjectsList from '../components/projects/ProjectsList.jsx';
import ProjectsBoard from '../components/projects/ProjectsBoard.jsx';
import ProjectsGrid from '../components/projects/ProjectsGrid.jsx';
import { crmPath, projectPath } from '../lib/projectRoutes.js';
import { todoColumnPath } from '../lib/links.js';
import {
  PROJECT_SORTS, PROJECT_STATUSES, filterProjects, overviewTotals, projectsPreferences, sortProjects,
  statusCounts, statusOf, togglePinned,
} from '../lib/projectsOverview.js';
import { useProjectSignals } from '../lib/useProjectSignals.js';
import { useProjectDrag } from '../lib/useProjectDrag.js';
import '../styles/projects.css';
import '../styles/projectsOverview.css';

const VIEWS = [
  { id: 'list', label: 'List', icon: 'ti-list' },
  { id: 'board', label: 'Board', icon: 'ti-layout-kanban' },
  { id: 'grid', label: 'Cards', icon: 'ti-layout-grid' },
];
const STATUS_FILTERS = ['all', ...PROJECT_STATUSES];
const typing = (el) => el?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]');

export default function Projects() {
  const [params] = useSearchParams();
  if (params.get('view') === 'crm') return <Navigate replace to={crmPath(params.get('board'))} />;
  return <ProjectsOverview />;
}

function ProjectsOverview() {
  const { projects } = useWorkspace();
  const { settings, updateUiPreferences } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const saved = useMemo(() => projectsPreferences(settings?.ui_preferences?.projects), [settings?.ui_preferences?.projects]);
  const [prefs, setPrefs] = useState(saved);
  const [query, setQuery] = useState(params.get('q') || '');
  const [creating, setCreating] = useState(null);
  const [editing, setEditing] = useState(null);
  const search = useRef(null);
  const status = STATUS_FILTERS.includes(params.get('status')) ? params.get('status') : 'all';
  const { signals } = useProjectSignals(projects.rows);

  useEffect(() => { setPrefs(saved); }, [saved]);

  const savePrefs = (patch) => {
    setPrefs((current) => ({ ...current, ...patch }));
    updateUiPreferences('projects', patch).catch(() => toast({ tone: 'error', message: 'Could not save your Projects view.' }));
  };
  const setStatusFilter = (value) => {
    const next = new URLSearchParams(params);
    if (value === 'all') next.delete('status'); else next.set('status', value);
    setParams(next, { replace: true });
  };

  async function changeStatus(id, next) {
    const project = projects.rows.find((row) => row.id === id);
    if (!project || statusOf(project) === next) return;
    const previous = statusOf(project);
    const { error } = await projects.patch(id, { status: next });
    if (error) return;
    toast({ message: `“${project.name}” moved to ${next}`, action: { label: 'Undo', onClick: () => projects.patch(id, { status: previous }) } });
  }
  const drag = useProjectDrag(changeStatus);

  async function create(row) {
    const created = await projects.add(row);
    if (created?.id) {
      setCreating(null);
      navigate(projectPath(created.id));
    }
    return created;
  }

  async function remove(project) {
    if (!window.confirm(`Delete project “${project.name}”? Its notes and tasks stay where they are.`)) return;
    const { error } = await projects.remove(project.id);
    if (!error) toast(`Deleted “${project.name}”`);
  }

  const open = (id) => { if (!drag.justDragged()) navigate(projectPath(id)); };
  const menuItems = (project) => [
    { label: 'Open', icon: 'ti-arrow-up-right', onClick: () => navigate(projectPath(project.id)) },
    { label: prefs.pinned.includes(project.id) ? 'Unpin' : 'Pin to top', icon: prefs.pinned.includes(project.id) ? 'ti-pinned-off' : 'ti-pin', onClick: () => savePrefs({ pinned: togglePinned(prefs.pinned, project.id) }) },
    'divider',
    { heading: 'Status' },
    ...PROJECT_STATUSES.map((value) => ({ label: value, checked: statusOf(project) === value, onClick: () => changeStatus(project.id, value) })),
    'divider',
    project.todo_board_id && project.todo_column_name && { label: 'Open task board', icon: 'ti-columns-3', onClick: () => navigate(todoColumnPath(project.todo_board_id, project.todo_column_name)) },
    { label: 'Context notes', icon: 'ti-notebook', onClick: () => navigate(projectPath(project.id, 'context')) },
    { label: 'Canvas', icon: 'ti-pencil', onClick: () => navigate(projectPath(project.id, 'excalidraw')) },
    { label: 'Edit details…', icon: 'ti-settings', onClick: () => setEditing(project) },
    'divider',
    { label: 'Delete', icon: 'ti-trash', danger: true, onClick: () => remove(project) },
  ];

  // Keyboard: "/" focuses search, "n" starts a new project, 1/2/3 switch views.
  useEffect(() => {
    const onKey = (event) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return;
      if (event.key === '/') { event.preventDefault(); search.current?.focus(); }
      else if (event.key === 'n' || event.key === 'N') { event.preventDefault(); setCreating(status === 'all' ? 'Active' : status); }
      else if (['1', '2', '3'].includes(event.key)) savePrefs({ view: VIEWS[Number(event.key) - 1].id });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const counts = statusCounts(projects.rows);
  const totals = overviewTotals(projects.rows, signals);
  const visible = sortProjects(filterProjects(projects.rows, { status, query }), prefs.sort, signals, prefs.pinned);
  const viewProps = { projects: visible, signals, pinned: prefs.pinned, drag, onOpen: open, menuItems };

  return (
    <div className="projects-page fade-in">
      <div className="page-header projects-header">
        <h1 className="page-title">Projects</h1>
        <div className="projects-tools">
          <label className="projects-search">
            <i className="ti ti-search" aria-hidden="true" />
            <input ref={search} className="input" type="search" value={query} placeholder="Search projects" aria-label="Search projects"
              onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') { setQuery(''); event.currentTarget.blur(); } }} />
            {!query && <kbd aria-hidden="true">/</kbd>}
          </label>
          <div className="segmented" role="group" aria-label="View">
            {VIEWS.map((view, index) => (
              <button key={view.id} type="button" className={prefs.view === view.id ? 'active' : ''} aria-pressed={prefs.view === view.id}
                aria-label={view.label} title={`${view.label} view (${index + 1})`} onClick={() => savePrefs({ view: view.id })}>
                <i className={`ti ${view.icon}`} aria-hidden="true" /><span className="projects-view-label">{view.label}</span>
              </button>
            ))}
          </div>
          <label className="projects-sort"><span className="sr-only">Sort</span>
            <i className="ti ti-arrows-sort" aria-hidden="true" />
            <select className="select" value={prefs.sort} aria-label="Sort projects" onChange={(event) => savePrefs({ sort: event.target.value })}>
              {Object.entries(PROJECT_SORTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <button className="btn btn--accent" type="button" title="New project (N)" onClick={() => setCreating(status === 'all' ? 'Active' : status)}>
            <i className="ti ti-plus" aria-hidden="true" /> New project
          </button>
        </div>
      </div>

      {projects.rows.length > 0 && (
        <dl className="projects-kpis" aria-label="Projects at a glance">
          <div><dt>Active projects</dt><dd>{totals.active}</dd></div>
          <div><dt>Open tasks</dt><dd>{totals.open}</dd></div>
          <div className={totals.overdue ? 'is-danger' : ''}><dt>Overdue</dt><dd>{totals.overdue}</dd></div>
          <div className={totals.dueSoon ? 'is-warn' : ''}><dt>Due this week</dt><dd>{totals.dueSoon}</dd></div>
          <div><dt>Projects at risk</dt><dd>{totals.atRisk}</dd></div>
        </dl>
      )}

      <ProjectStatusStrip value={status} counts={counts} onChange={setStatusFilter} drag={drag} />

      {projects.loading && !projects.rows.length ? <p className="body-text">Loading projects…</p>
        : !projects.rows.length ? (
          <div className="placeholder">
            <i className="ti ti-folder" />
            <h2>No projects yet</h2>
            <p>Create a project to bring its task column, CRM, canvas and Context notes together.</p>
            <button className="btn btn--accent" onClick={() => setCreating('Active')}><i className="ti ti-plus" /> New project</button>
          </div>
        ) : !visible.length && prefs.view !== 'board' ? (
          <div className="placeholder projects-empty">
            <i className="ti ti-filter-off" />
            <h2>No projects match</h2>
            <p>{query ? `Nothing matches “${query}”${status === 'all' ? '' : ` in ${status}`}.` : `No ${status.toLowerCase()} projects.`}</p>
            <button className="btn" onClick={() => { setQuery(''); setStatusFilter('all'); }}>Clear filters</button>
          </div>
        ) : prefs.view === 'board' ? <ProjectsBoard {...viewProps} statusFilter={status} onAdd={setCreating} />
          : prefs.view === 'grid' ? <ProjectsGrid {...viewProps} />
            : <ProjectsList {...viewProps} onStatus={changeStatus} />}

      {creating && <ProjectCreate initialStatus={creating} onCreate={create} onClose={() => setCreating(null)} />}
      {editing && (
        <ProjectSettings project={editing} onClose={() => setEditing(null)}
          onSave={async (changes) => { const { error } = await projects.patch(editing.id, changes); if (error) throw new Error(error.message); }}
          onDelete={async () => { const { error } = await projects.remove(editing.id); if (error) throw new Error(error.message); }} />
      )}
    </div>
  );
}
