import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import { useToast } from '../components/Toaster.jsx';
import ProjectSettings from '../components/ProjectSettings.jsx';
import ProjectCreate from '../components/projects/ProjectCreate.jsx';
import ProjectStatusStrip from '../components/projects/ProjectStatusStrip.jsx';
import ProjectsList from '../components/projects/ProjectsList.jsx';
import ProjectsBoard from '../components/projects/ProjectsBoard.jsx';
import ProjectsGrid from '../components/projects/ProjectsGrid.jsx';
import ProjectMenu from '../components/projects/ProjectMenu.jsx';
import BusinessNumbers from '../components/business/BusinessNumbers.jsx';
import BusinessNeeds from '../components/business/BusinessNeeds.jsx';
import BusinessTable from '../components/business/BusinessTable.jsx';
import { useBusinessData } from '../lib/businessStore.js';
import { businessStats, needsAttention } from '../lib/business.js';
import { KINDS, KIND_LIST, isKind, kindCounts, kindOf } from '../lib/projectKinds.js';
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
import '../styles/business.css';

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
  // Projects, client businesses and channels share one Business page.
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
  const [creating, setCreating] = useState(null); // { status, kind }
  const [editing, setEditing] = useState(null);
  const search = useRef(null);
  const status = STATUS_FILTERS.includes(params.get('status')) ? params.get('status') : 'all';
  const kind = isKind(params.get('kind')) ? params.get('kind') : 'all';
  const { signals } = useProjectSignals(projects.rows);
  const business = useBusinessData();
  const businessProjects = useMemo(() => new Set(business.businesses.map((b) => b.project_id)), [business.businesses]);
  const rows = useMemo(() => projects.rows.map((project) => ({ ...project, kind: kindOf(project, businessProjects) })), [projects.rows, businessProjects]);
  const needs = useMemo(() => needsAttention(business), [business]);
  const startCreate = (nextKind = 'project') => setCreating({ status: status === 'all' ? 'Active' : status, kind: nextKind });

  // ?new=project|business|channel (command palette, sidebar) opens the matching dialog once.
  useEffect(() => {
    const wanted = params.get('new');
    if (!wanted) return;
    if (isKind(wanted)) startCreate(wanted);
    const next = new URLSearchParams(params);
    next.delete('new');
    setParams(next, { replace: true });
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setPrefs(saved); }, [saved]);

  const savePrefs = (patch) => {
    setPrefs((current) => ({ ...current, ...patch }));
    updateUiPreferences('projects', patch).catch(() => toast({ tone: 'error', message: 'Could not save your Projects view.' }));
  };
  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value === 'all') next.delete(key); else next.set(key, value);
    setParams(next, { replace: true });
  };
  const setStatusFilter = (value) => setFilter('status', value);

  async function changeStatus(id, next) {
    const project = rows.find((row) => row.id === id);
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
    if (!window.confirm(`Delete ${KINDS[project.kind || 'project'].label.toLowerCase()} “${project.name}”? Its notes and tasks stay where they are.`)) return;
    const { error } = await projects.remove(project.id);
    if (!error) toast(`Deleted “${project.name}”`);
  }

  const open = (id) => { if (!drag.justDragged()) navigate(projectPath(id)); };
  const menuItems = (project) => [
    { label: 'Open', icon: 'ti-arrow-up-right', onClick: () => navigate(projectPath(project.id)) },
    project.kind === 'business' && { label: 'Business', icon: KINDS.business.icon, onClick: () => navigate(projectPath(project.id, 'business')) },
    project.kind === 'channel' && { label: 'Channel', icon: KINDS.channel.icon, onClick: () => navigate(projectPath(project.id, 'channel')) },
    project.kind === 'project' && { label: 'Run as a business', icon: KINDS.business.icon, onClick: () => navigate(projectPath(project.id, 'business')) },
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
      else if (event.key === 'n' || event.key === 'N') { event.preventDefault(); startCreate(kind === 'all' ? 'project' : kind); }
      else if (['1', '2', '3'].includes(event.key)) savePrefs({ view: VIEWS[Number(event.key) - 1].id });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const ofKind = kind === 'all' ? rows : rows.filter((project) => project.kind === kind);
  const kinds = kindCounts(projects.rows, businessProjects);
  const counts = statusCounts(ofKind);
  const totals = overviewTotals(ofKind, signals);
  const visible = sortProjects(filterProjects(ofKind, { status, query }), prefs.sort, signals, prefs.pinned);
  const createItems = KIND_LIST.map((option) => ({
    label: `New ${option.label.toLowerCase()}`, detail: option.blurb, icon: option.icon, onClick: () => startCreate(option.id),
  }));
  const noun = kind === 'all' ? 'projects' : KINDS[kind].plural.toLowerCase();
  const viewProps = { projects: visible, signals, pinned: prefs.pinned, drag, onOpen: open, menuItems };

  return (
    <div className="projects-page fade-in">
      <div className="page-header projects-header">
        <h1 className="page-title">Business</h1>
        <div className="projects-tools">
          <div className="segmented" role="group" aria-label="Show">
            {[['all', 'All'], ...KIND_LIST.map((option) => [option.id, option.plural])].map(([id, label]) => (
              <button key={id} type="button" className={kind === id ? 'active' : ''} aria-pressed={kind === id} onClick={() => setFilter('kind', id)}>
                {label}{id !== 'all' && kinds[id] > 0 && <span className="segmented-count">{kinds[id]}</span>}
              </button>
            ))}
          </div>
          <label className="projects-search">
            <i className="ti ti-search" aria-hidden="true" />
            <input ref={search} className="input" type="search" value={query} placeholder="Search" aria-label={`Search ${noun}`}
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
          <ProjectMenu items={createItems} label="New" trigger={{
            className: 'btn btn--accent', title: 'New project, business or channel (N)',
            children: <><i className="ti ti-plus" aria-hidden="true" /> New</>,
          }} />
        </div>
      </div>

      {kind === 'business' && business.businesses.length > 0 ? <BusinessNumbers stats={businessStats(business)} />
        : ofKind.length > 0 && (
        <dl className="projects-kpis" aria-label="At a glance">
          <div><dt>Active</dt><dd>{totals.active}</dd></div>
          <div><dt>Open tasks</dt><dd>{totals.open}</dd></div>
          <div className={totals.overdue ? 'is-danger' : ''}><dt>Overdue</dt><dd>{totals.overdue}</dd></div>
          <div className={totals.dueSoon ? 'is-warn' : ''}><dt>Due this week</dt><dd>{totals.dueSoon}</dd></div>
          <div><dt>At risk</dt><dd>{totals.atRisk}</dd></div>
        </dl>
      )}

      {kind === 'all' && needs.length > 0 && (
        <section className="biz-rollup" aria-label="Needs you">
          <BusinessNeeds items={needs.slice(0, 5)} businesses={business.businesses} />
          {needs.length > 5 && <button type="button" className="btn btn--ghost btn--xs" onClick={() => setFilter('kind', 'business')}>+{needs.length - 5} more</button>}
        </section>
      )}
      {kind === 'business' && business.error && <p className="biz-empty" role="status">{business.error}</p>}

      {/* Businesses: the agency view, every business's numbers and what each needs from you. */}
      {kind === 'business' && business.businesses.length > 0 ? (
        <div className="biz-agency-grid">
          {needs.length > 0 && <section aria-label="Needs you"><BusinessNeeds items={needs.slice(0, 30)} businesses={business.businesses} /></section>}
          <section aria-label="Businesses"><BusinessTable data={business} needs={needs} projects={rows} /></section>
        </div>
      ) : <>
      <ProjectStatusStrip value={status} counts={counts} onChange={setStatusFilter} drag={drag} />

      {projects.loading && !projects.rows.length ? <p className="body-text">Loading…</p>
        : !ofKind.length ? (
          <div className="placeholder">
            <i className={`ti ${kind === 'all' ? 'ti-briefcase' : KINDS[kind].icon}`} />
            <h2>No {noun} yet</h2>
            <p>{kind === 'all' ? 'Start a project, run a business for yourself or a client, or launch a Shorts channel.' : KINDS[kind].blurb + '.'}</p>
            {kind === 'all'
              ? <div className="biz-new-row">{KIND_LIST.map((option) => (
                <button key={option.id} className="btn" onClick={() => startCreate(option.id)}><i className={`ti ${option.icon}`} /> New {option.label.toLowerCase()}</button>
              ))}</div>
              : <button className="btn btn--accent" onClick={() => startCreate(kind)}><i className="ti ti-plus" /> New {KINDS[kind].label.toLowerCase()}</button>}
          </div>
        ) : !visible.length && prefs.view !== 'board' ? (
          <div className="placeholder projects-empty">
            <i className="ti ti-filter-off" />
            <h2>Nothing matches</h2>
            <p>{query ? `Nothing matches “${query}”${status === 'all' ? '' : ` in ${status}`}.` : `No ${status.toLowerCase()} ${noun}.`}</p>
            <button className="btn" onClick={() => { setQuery(''); setStatusFilter('all'); }}>Clear filters</button>
          </div>
        ) : prefs.view === 'board' ? <ProjectsBoard {...viewProps} statusFilter={status} onAdd={(value) => setCreating({ status: value, kind: kind === 'all' ? 'project' : kind })} />
          : prefs.view === 'grid' ? <ProjectsGrid {...viewProps} />
            : <ProjectsList {...viewProps} onStatus={changeStatus} />}
      </>}
      <LooseCrmSheets projects={projects.rows} />

      {creating && <ProjectCreate key={creating.kind} initialStatus={creating.status} kind={creating.kind} onCreate={create} onClose={() => setCreating(null)} />}
      {editing && (
        <ProjectSettings project={editing} onClose={() => setEditing(null)}
          onSave={async (changes) => { const { error } = await projects.patch(editing.id, changes); if (error) throw new Error(error.message); }}
          onDelete={async () => { const { error } = await projects.remove(editing.id); if (error) throw new Error(error.message); }} />
      )}
    </div>
  );
}

/** CRM sheets live in a project's Contacts section; ones not linked yet are listed here to link. */
function LooseCrmSheets({ projects }) {
  const { crmBoards } = useWorkspace();
  const linked = new Set(projects.map((project) => project.crm_board_id).filter(Boolean));
  const loose = crmBoards.rows.filter((board) => !linked.has(board.id));
  if (!loose.length) return null;
  return (
    <p className="projects-loose-crm">
      <span>CRM sheets not in a project yet:</span>
      {loose.map((board) => <Link key={board.id} to={crmPath(board.id)}><i className="ti ti-table" aria-hidden="true" /> {board.name || 'Untitled'}</Link>)}
    </p>
  );
}
