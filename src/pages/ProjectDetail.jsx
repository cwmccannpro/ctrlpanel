import useSectionSettings from '../lib/useSectionSettings.js';
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Spinner from '../components/shared/Spinner.jsx';
import ProjectSettings from '../components/ProjectSettings.jsx';
import { useAuth } from '../components/AuthProvider.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import { useToast } from '../components/Toaster.jsx';
import ProjectGlance from '../components/projects/ProjectGlance.jsx';
import ProjectDelete from '../components/projects/ProjectDelete.jsx';
import ProjectHealthDot from '../components/projects/ProjectHealthDot.jsx';
import ProjectIcon from '../components/projects/ProjectIcon.jsx';
import ProjectMenu from '../components/projects/ProjectMenu.jsx';
import ProjectStepper from '../components/projects/ProjectStepper.jsx';
import { projectPath, workspacePath } from '../lib/projectRoutes.js';
import { saveRow } from '../lib/businessStore.js';
import { notifyDataChanged } from '../lib/useData.js';
import { PROJECT_TABS, businessRedirect, projectSections, sectionsVertical } from '../lib/projectSections.js';
import { MOBILE_QUERY, useMediaQuery } from '../lib/useMediaQuery.js';
import { BusinessScope, useBusinessScope } from '../components/business/BusinessScope.jsx';
import { PROJECT_STATUSES, projectColor, projectsPreferences, signalOf, statusOf, togglePinned } from '../lib/projectsOverview.js';
import { useProjectSignals } from '../lib/useProjectSignals.js';
import '../styles/projects.css';
import '../styles/projectsOverview.css';

const ProjectDashboard = lazy(() => import('../components/ProjectDashboard.jsx'));
const ProjectResources = lazy(() => import('../components/ProjectResources.jsx'));
const ExcalidrawBoard = lazy(() => import('../components/ExcalidrawBoard.jsx'));
const KnowledgeBase = lazy(() => import('./KnowledgeBase.jsx'));
const ProjectCrm = lazy(() => import('../components/ProjectCrm.jsx'));
const BusinessTab = lazy(() => import('../components/business/BusinessTab.jsx'));
const ChannelTab = lazy(() => import('../components/business/ChannelTab.jsx'));

export default function ProjectDetail() {
  const { id, tab = '' } = useParams();
  const { pathname, search, hash } = useLocation();
  const [params] = useSearchParams();
  const { projects } = useWorkspace();
  const project = projects.rows.find((row) => row.id === id);
  const inBusinesses = pathname.startsWith('/businesses');

  if (!project) {
    return (
      <div className="placeholder fade-in">
        <i className="ti ti-folder-off" />
        <h2>{projects.loading ? 'Loading project…' : projects.error ? 'Could not load this project' : 'Project not found'}</h2>
        {!projects.loading && <Link className="btn" to={inBusinesses ? '/businesses' : '/projects'}>Back to {inBusinesses ? 'Businesses' : 'Projects'}</Link>}
      </div>
    );
  }
  const isBusiness = project.kind === 'business';
  if (isBusiness) {
    // Old links: businesses used to live under /projects, with pipeline and contacts as sections.
    const moved = businessRedirect(tab, params.get('view'));
    if (moved !== null) return <Navigate replace to={workspacePath(project, moved)} />;
  } else if (!PROJECT_TABS.has(tab)) return <Navigate replace to={projectPath(id)} />;
  if (isBusiness !== inBusinesses) return <Navigate replace to={{ pathname: workspacePath(project, tab), search, hash }} />;
  // A business page loads its rows once for every tab and dashboard widget.
  const page = <ProjectWorkspace key={id} project={project} tab={tab} />;
  return isBusiness || tab === 'business' ? <BusinessScope key={id} project={project}>{page}</BusinessScope> : page;
}

function ProjectWorkspace({ project: row, tab }) {
  const scope = useBusinessScope();
  const tabs = row.kind === 'business' ? scope?.tabs || null : undefined;
  // The dashboard hides widgets for tabs this business doesn't use.
  const project = useMemo(() => (tabs ? { ...row, tabs: tabs.map((t) => t.id) } : row), [row, tabs]);
  const navigate = useNavigate();
  const { projects } = useWorkspace();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useSectionSettings('project', setSettingsOpen);
  const settingsTrigger = useRef(null);
  const { settings, updateUiPreferences } = useAuth();
  const toast = useToast();
  const id = project.id;
  const single = useMemo(() => [project], [project]);
  const { signals } = useProjectSignals(single);
  const signal = signalOf(signals, id);
  const prefs = projectsPreferences(settings?.ui_preferences?.projects);
  const pinned = prefs.pinned.includes(id);
  const activeTab = tab;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const vertical = sectionsVertical(settings?.ui_preferences?.navigation, mobile);
  const sections = projectSections(project, tabs);
  const isBusiness = project.kind === 'business';
  const area = isBusiness ? { label: 'Businesses', to: '/businesses', icon: 'ti-building-store' } : { label: 'Projects', to: '/projects', icon: 'ti-briefcase' };
  const businessTab = tab === 'business' || (isBusiness && ['crm', 'tasks', 'reviews', 'automations', 'setup'].includes(tab));
  const updateProject = projects.patch;
  const patch = useCallback(async (changes) => {
    const result = await updateProject(id, changes);
    if (result.error) throw new Error(result.error.message);
    return result;
  }, [id, updateProject]);
  const persistScene = useCallback((scene, thumbnail) => updateProject(
    id, thumbnail ? { excalidraw: scene, excalidraw_preview: thumbnail } : { excalidraw: scene }
  ), [id, updateProject]);

  function openSettings(event) {
    settingsTrigger.current = event.currentTarget;
    setSettingsOpen(true);
  }

  function closeSettings() {
    setSettingsOpen(false);
    requestAnimationFrame(() => settingsTrigger.current?.focus());
  }

  async function saveSettings(changes) {
    await patch(changes);
    // Customers see the business's own name (texts, emails, lead form), so a rename covers both.
    if (changes.name && scope?.data.business) {
      await saveRow('businesses', scope.data.business.id, { name: changes.name.slice(0, 120) });
      notifyDataChanged('businesses');
    }
  }

  async function setStatus(next) {
    const previous = statusOf(project);
    if (next === previous) return;
    const { error } = await updateProject(id, { status: next });
    if (!error) toast({ message: `Moved to ${next}`, action: { label: 'Undo', onClick: () => updateProject(id, { status: previous }) } });
  }

  function togglePin() {
    updateUiPreferences('projects', { pinned: togglePinned(prefs.pinned, id) })
      .catch(() => toast({ tone: 'error', message: 'Could not save the pin.' }));
  }

  // A plain project's CRM sheet lives in Contacts.
  if (tab === 'crm' && !isBusiness) return <Navigate replace to={projectPath(id, 'contacts')} />;
  const crm = <ProjectCrm project={project} onBoardChange={(boardId) => saveSettings({ crm_board_id: boardId })} />;

  const sectionNav = (
    <nav className={`tabs project-tabs${vertical ? ' project-tabs--vertical' : ''}`} aria-label="Project sections">
      {sections.map(({ id: section, label, icon, href }) => href ? (
        <a key={section} className="tab" href={href} target="_blank" rel="noopener noreferrer" title={href}>
          <i className={`ti ${icon}`} aria-hidden="true" />{label}
        </a>
      ) : (
        <Link key={section} className={`tab${section === activeTab ? ' active' : ''}`} aria-current={section === activeTab ? 'page' : undefined} to={workspacePath(project, section)}>
          <i className={`ti ${icon}`} aria-hidden="true" />{label}
        </Link>
      ))}
      {isBusiness && scope?.data.business && (
        <button type="button" className="tab project-tabs-edit" onClick={scope.editTabs} title="Add, remove or reorder tabs" aria-label="Edit tabs">
          <i className="ti ti-adjustments-horizontal" aria-hidden="true" />{vertical && 'Edit tabs'}
        </button>
      )}
    </nav>
  );
  const content = (
    <div className="project-tab-content">
      <Suspense fallback={<div className="placeholder project-loading"><Spinner large /></div>}>
        {activeTab === '' && <ProjectDashboard project={project} patch={patch} />}
        {businessTab && <BusinessTab project={project} view={activeTab} sheet={crm} />}
        {activeTab === 'contacts' && crm}
        {activeTab === 'channel' && <ChannelTab project={project} patch={patch} />}
        {activeTab === 'excalidraw' && <ExcalidrawBoard initialScene={project.excalidraw || null} onPersist={persistScene} />}
        {activeTab === 'context' && <div className="project-context">
          <KnowledgeBase projectId={id} />
          <ProjectResources project={project} patch={patch} />
        </div>}
      </Suspense>
    </div>
  );
  const body = vertical ? <div className="project-body project-body--side">{sectionNav}{content}</div> : content;

  return (
    <div className="project-workspace fade-in" style={{ '--pcolor': projectColor(project.color) }}>
      <header className="project-heading">
        <div className="project-topline">
          <nav className="project-crumbs" aria-label="Breadcrumb">
            <Link to={area.to}><i className={`ti ${area.icon}`} aria-hidden="true" /> {area.label}</Link>
            <i className="ti ti-chevron-right" aria-hidden="true" />
            <button type="button" className="project-icon-button" title="Change icon and details" aria-label="Change icon and details" onClick={openSettings}><ProjectIcon project={project} /></button>
            <h1 className="project-crumbs-name" aria-current="page" title={project.description || undefined}>{project.name}</h1>
            <ProjectHealthDot signal={signal} />
          </nav>
          <div className="project-title-actions">
            <ProjectStepper id={id} />
            <div className="segmented project-status-switch" role="radiogroup" aria-label="Project status">
              {PROJECT_STATUSES.map((value) => (
                <button key={value} type="button" role="radio" aria-checked={statusOf(project) === value}
                  className={`pstatus-btn pstatus-btn--${value.toLowerCase()}${statusOf(project) === value ? ' active' : ''}`}
                  onClick={() => setStatus(value)}>{value}</button>
              ))}
            </div>
            <button className={`btn btn--ghost btn--icon${pinned ? ' is-pinned' : ''}`} type="button" aria-pressed={pinned}
              title={pinned ? `Unpin from the top of ${area.label}` : `Pin to the top of ${area.label}`} aria-label={pinned ? 'Unpin' : 'Pin'} onClick={togglePin}>
              <i className={`ti ${pinned ? 'ti-pin-filled' : 'ti-pin'}`} aria-hidden="true" />
            </button>
            <ProjectMenu label={`Actions for ${project.name}`} items={[
              { label: 'Edit details…', icon: 'ti-pencil', onClick: () => setSettingsOpen(true) },
              'divider',
              { label: 'Delete…', icon: 'ti-trash', danger: true, onClick: () => setDeleting(true) },
            ]} />
          </div>
        </div>
        {!isBusiness && <ProjectGlance project={project} signal={signal} onLink={openSettings} />}
        {!vertical && sectionNav}
      </header>

      {body}
      {settingsOpen && <ProjectSettings project={project} onSave={saveSettings} onDeleted={() => navigate(area.to)} onClose={closeSettings} />}
      {deleting && <ProjectDelete projects={[project]} onClose={() => setDeleting(false)} onDeleted={() => navigate(area.to)} />}
    </div>
  );
}
