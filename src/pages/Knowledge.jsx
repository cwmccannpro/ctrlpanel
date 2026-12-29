import { lazy, Suspense, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import ContextPage from '../components/knowledge/ContextPage.jsx';
import Spinner from '../components/shared/Spinner.jsx';
import ProjectIcon from '../components/projects/ProjectIcon.jsx';
import { SHARED_PAGES } from '../lib/ventureContext.js';
import { statusOf } from '../lib/projectsOverview.js';
import { useRows } from '../lib/useData.js';

const KnowledgeBase = lazy(() => import('../components/KnowledgeBase.jsx'));
const ICONS = { you: 'ti-user', all: 'ti-briefcase', channels: 'ti-device-tv' };

/**
 * Knowledge, for everything (/context) or for one venture (its Knowledge tab). Profiles say who
 * you are and what each venture is about; Notes are the Markdown library and its graph.
 * A link to a note always opens Notes, so old links keep working.
 */
export default function Knowledge({ project, children }) {
  const { projects } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const pages = useRows('context_pages');
  // Closing a note drops it from the address, and that must not jump to the profile.
  const reading = useRef(false);
  if (params.has('note')) reading.current = true;
  const view = params.get('view') || (reading.current || !project ? 'notes' : 'profile');
  const page = params.get('page') || 'you';
  const show = (next) => setParams(next);
  const selected = projects.rows.find((p) => p.id === page);
  const listed = projects.rows.filter((p) => statusOf(p) !== 'Complete' || p.id === page);
  const tabs = <div className="segmented vx-switch" role="group" aria-label="Knowledge view">
    {[['notes', project ? 'Notes and files' : 'Notes'], ['profile', project ? 'Profile' : 'Profiles']].sort(() => (project ? -1 : 1)).map(([id, label]) => <button key={id} type="button" className={view === id ? 'active' : ''} aria-pressed={view === id} onClick={() => show({ view: id })}>{label}</button>)}
  </div>;
  return <div className="vx-knowledge">
    {tabs}
    {view !== 'profile' ? <Suspense fallback={<div className="placeholder"><Spinner large /></div>}><KnowledgeBase projectId={project?.id} />{children}</Suspense>
      : project ? <div className="vx-sheet"><ContextPage project={project} projects={projects.rows} pages={pages} /></div>
        : <div className="vx-profiles">
          <h1 className="sr-only">Knowledge</h1>
          <nav aria-label="Profiles">
            {Object.entries(SHARED_PAGES).map(([id, label]) => <button key={id} type="button" aria-current={page === id || undefined} onClick={() => show({ view: 'profile', page: id })}><i className={'ti ' + ICONS[id]} aria-hidden="true" />{label}</button>)}
            {listed.map((p) => <button key={p.id} type="button" aria-current={page === p.id || undefined} onClick={() => show({ view: 'profile', page: p.id })}><ProjectIcon project={p} />{p.name}</button>)}
          </nav>
          <div className="vx-sheet">{selected || SHARED_PAGES[page] ? <ContextPage key={page} scope={selected ? 'venture' : page} project={selected} projects={projects.rows} pages={pages} onOpen /> : <p>{projects.loading ? 'Loading…' : 'This venture is gone. Pick another one.'}</p>}</div>
        </div>}
  </div>;
}
