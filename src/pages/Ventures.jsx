import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import ProjectIcon from '../components/projects/ProjectIcon.jsx';
import { useBusinessData } from '../lib/businessStore.js';
import { dayKey } from '../lib/helpers.js';
import { KINDS } from '../lib/projectKinds.js';
import { projectsPreferences } from '../lib/projectsOverview.js';
import { workspacePath } from '../lib/projectRoutes.js';
import { useRows } from '../lib/useData.js';
import { useProjectSignals } from '../lib/useProjectSignals.js';
import { ventureRows } from '../lib/ventureRows.js';

/** Everything you run, with the ones that need you first. */
export default function Ventures() {
  const { projects } = useWorkspace();
  const { settings } = useAuth();
  const { signals } = useProjectSignals(projects.rows);
  const business = useBusinessData();
  const videos = useRows('studio_videos');
  const [kind, setKind] = useState('');
  const [search, setSearch] = useState('');
  const [resting, setResting] = useState(false);
  const day = dayKey(new Date());
  const pinned = projectsPreferences(settings?.ui_preferences?.projects).pinned;
  const all = useMemo(() => ventureRows({ projects: projects.rows, signals, business, videos: videos.rows, pinned, day }), [projects.rows, signals, business, videos.rows, pinned, day]);
  const query = search.trim().toLowerCase();
  const matches = all.filter((row) => (!kind || row.kind === kind) && (!query || row.project.name?.toLowerCase().includes(query)));
  const active = matches.filter((row) => row.status === 'Active');
  const others = matches.filter((row) => row.status !== 'Active');
  const shown = query || resting || !active.length ? [...active, ...others] : active;
  return <section className="vx-page">
    <header className="vx-bar"><h1>Ventures</h1>
      <Link className="btn" to="/businesses?new=business"><i className="ti ti-plus" aria-hidden="true" />Business</Link>
      <Link className="btn" to="/projects?new=channel"><i className="ti ti-plus" aria-hidden="true" />Channel</Link>
      <Link className="btn" to="/projects?new=project"><i className="ti ti-plus" aria-hidden="true" />Project</Link>
    </header>
    <div className="vx-bar">
      <div className="segmented" role="group" aria-label="Venture type">
        {[['', 'All'], ...Object.values(KINDS).map((k) => [k.id, k.plural])].map(([id, label]) => <button key={label} type="button" className={kind === id ? 'active' : ''} aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>)}
      </div>
      <input type="search" className="input vx-search" aria-label="Search ventures" placeholder="Find a venture" value={search} onChange={(e) => setSearch(e.target.value)} />
    </div>
    <div className="vx-sheet">
      {projects.loading && !all.length ? <p role="status">Loading ventures…</p>
        : projects.error && !all.length ? <p role="alert">Your ventures could not load. <button className="btn btn--sm" onClick={projects.reload}>Retry</button></p>
          : shown.length ? shown.map(({ project, kind: type, status, next, figures }) => <Link className="vx-venture" key={project.id} to={workspacePath(project)}>
            <ProjectIcon project={project} />
            <span className="vx-venture-name"><strong>{project.name}</strong><span>{status === 'Active' ? next : `${KINDS[type].label} · ${status}`}</span></span>
            <span className="vx-figures">{figures.map((f) => <span key={f.label} className={f.tone ? 'is-' + f.tone : ''}><b>{f.value}</b> {f.label}</span>)}</span>
            <i className="ti ti-chevron-right" aria-hidden="true" />
          </Link>)
            : <div className="vx-clear"><i className="ti ti-briefcase" aria-hidden="true" /><strong>{query || kind ? 'No ventures match' : 'Nothing here yet'}</strong><p>{query || kind ? 'Try another name or type.' : 'Add a business, channel or project with the buttons above.'}</p></div>}
      {!query && active.length > 0 && others.length > 0 && <button className="btn btn--ghost" onClick={() => setResting(!resting)}>{resting ? 'Hide paused and finished' : `Show ${others.length} paused or finished`}</button>}
    </div>
    <nav className="vx-links" aria-label="More venture views"><Link to="/businesses">All businesses</Link><Link to="/projects">All projects and channels</Link><Link to="/crm">CRM sheets</Link></nav>
  </section>;
}
