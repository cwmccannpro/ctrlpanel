import useSectionSettings from '../lib/useSectionSettings.js';
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Spinner from '../components/shared/Spinner.jsx';
import ProjectSettings from '../components/ProjectSettings.jsx';
import { useAuth } from '../components/AuthProvider.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import { useToast } from '../components/Toaster.jsx';
import ProjectGlance from '../components/projects/ProjectGlance.jsx';
import ProjectHealthDot from '../components/projects/ProjectHealthDot.jsx';
import ProjectStepper from '../components/projects/ProjectStepper.jsx';
import { projectPath } from '../lib/projectRoutes.js';
import { BUSINESS_TABS, PROJECT_TABS, businessRedirect, projectSections, sectionsVertical } from '../lib/projectSections.js';
import { MOBILE_QUERY, useMediaQuery } from '../lib/useMediaQuery.js';
import { BusinessScope } from '../components/business/BusinessScope.jsx';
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
  const { projects } = useWorkspace();
  const project = projects.rows.find((row) => row.id === id);

  if (!project) {
    return (
      <div className="placeholder fade-in">
        <i className="ti ti-folder-off" />
        <h2>{projects.loading ? 'Loading project…' : projects.error ? 'Could not load this project' : 'Project not found'}</h2>
        {!projects.loading && <Link className="btn" to="/projects">Back to Business</Link>}
      </div>
    );
  }
  if (!PROJECT_TABS.has(tab)) return <Navigate replace to={projectPath(id)} />;
  return <ProjectWorkspace key={id} project={project} tab={tab} />;
}

function ProjectWorkspace({ project, tab }) {
  const navigate = useNavigate();
  const { projects } = useWorkspace();
  const [settingsOpen, setSettingsOpen] = useState(false);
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
  const [params] = useSearchParams();
  const mobile = useMediaQuery(MOBILE_QUERY);
  const vertical = sectionsVertical(settings?.ui_preferences?.navigation, mobile);
  const sections = projectSections(project);
  const isBusiness = project.kind === 'business';
  // A business page loads its rows once for every section and dashboard widget.
  const businessTab = tab === 'business' || (BUSINESS_TABS.has(tab) && (isBusiness || tab !== 'contacts'));
  const businessScoped = isBusiness || businessTab;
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
  }

  async function deleteProject() {
    const { error } = await projects.remove(id);
    if (error) throw new Error(error.message);
    navigate('/projects');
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

  // Old /business links (and ?view=…) open the matching section once the project is a business.
  if (tab === 'business' && isBusiness) return <Navigate replace to={projectPath(id, businessRedirect(params.get('view')))} />;
  // The CRM sheet now lives in Contacts.
  if (tab === 'crm') return <Navigate replace to={projectPath(id, 'contacts')} />;
  const crm = <ProjectCrm project={project} onBoardChange={(boardId) => saveSettings({ crm_board_id: boardId })} />;

  const sectionNav = (
    <nav className={`tabs project-tabs${vertical ? ' project-tabs--vertical' : ''}`} aria-label="Project sections">
      {sections.map(({ id: section, label, icon }) => (
        <Link key={section} className={`tab${section === activeTab ? ' active' : ''}`} aria-current={section === activeTab ? 'page' : undefined} to={projectPath(id, section)}>
          <i className={`ti ${icon}`} aria-hidden="true" />{label}
        </Link>
      ))}
    </nav>
  );
  const content = (
    <div className="project-tab-content">
      <Suspense fallback={<div className="placeholder project-loading"><Spinner large /></div>}>
        {activeTab === '' && <ProjectDashboard project={project} patch={patch} />}
        {businessTab && <BusinessTab project={project} view={activeTab === 'business' ? 'pipeline' : activeTab} />}
        {activeTab === 'contacts' && (isBusiness ? <ProjectSheet project={project}>{crm}</ProjectSheet> : crm)}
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
            <Link to="/projects"><i className="ti ti-briefcase" aria-hidden="true" /> Business</Link>
            <i className="ti ti-chevron-right" aria-hidden="true" />
            <span className="project-color-dot" aria-hidden="true" />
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
              title={pinned ? 'Unpin from the top of Business' : 'Pin to the top of Business'} aria-label={pinned ? 'Unpin project' : 'Pin project'} onClick={togglePin}>
              <i className={`ti ${pinned ? 'ti-pin-filled' : 'ti-pin'}`} aria-hidden="true" />
            </button>
          </div>
        </div>
        {!isBusiness && <ProjectGlance project={project} signal={signal} onLink={openSettings} />}
        {!vertical && sectionNav}
      </header>

      {businessScoped ? <BusinessScope project={project}>{body}</BusinessScope> : body}
      {settingsOpen && <ProjectSettings project={project} onSave={saveSettings} onDelete={deleteProject} onClose={closeSettings} />}
    </div>
  );
}

/** A business's own contacts come first; its CRM sheet (if it has one) sits underneath, opened on demand. */
function ProjectSheet({ project, children }) {
  const [open, setOpen] = useState(Boolean(project.crm_board_id));
  if (open) return <section className="project-sheet" aria-label="CRM sheet">{children}</section>;
  return (
    <button type="button" className="btn btn--ghost project-sheet-add" onClick={() => setOpen(true)}>
      <i className="ti ti-table-plus" aria-hidden="true" /> Add a Google Sheet CRM
    </button>
  );
}
