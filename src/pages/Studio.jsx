import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import ChannelGrid from '../components/ChannelGrid.jsx';
import StudioSchedule from '../components/StudioSchedule.jsx';
import VideoEditor from '../components/VideoEditor.jsx';
import { StudioComputer } from '../components/StudioWorker.jsx';
import { channelGrid } from '../lib/channelGrid.js';
import { workspacePath } from '../lib/projectRoutes.js';
import { socialSections } from '../lib/socialPlatforms.js';
import { httpsLink, videoStages } from '../lib/studio.js';
import { useCrud } from '../lib/useData.js';

/** Every channel on one grid, then every video from idea to posted. */
export default function Studio() {
  const { projects, socials } = useWorkspace();
  const { settings } = useAuth();
  const videos = useCrud('studio_videos', 'created_at');
  const [params, setParams] = useSearchParams();
  const venture = params.get('venture') || '';
  const [idea, setIdea] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(null);
  const schedule = settings?.ui_preferences?.factorySchedule;
  const grid = useMemo(() => channelGrid({ projects: projects.rows, accounts: socialSections(socials), videos: videos.rows, schedule }), [projects.rows, socials, videos.rows, schedule]);
  const names = new Map(projects.rows.map((p) => [p.id, p.name]));
  const selected = projects.rows.find((p) => p.id === venture);
  const rows = videos.rows.filter((v) => !venture || v.project_id === venture);
  async function add(e) {
    e.preventDefault(); if (!selected || !idea.trim() || busy) return;
    setBusy(true);
    try { if (await videos.add({ project_id: venture, title: idea.trim(), stage: 'Idea' })) setIdea(''); }
    finally { setBusy(false); }
  }
  return <section className="vx-page">
    <header className="vx-bar"><h1>Studio</h1><StudioSchedule projects={projects.rows} /><Link className="btn" to="/projects?new=channel"><i className="ti ti-plus" aria-hidden="true" />Channel</Link></header>
    <div className="vx-sheet">{grid.length ? <ChannelGrid rows={grid} videos={videos} />
      : projects.loading ? <p role="status">Loading channels…</p> : <div className="vx-clear"><i className="ti ti-device-tv" aria-hidden="true" /><strong>No channels yet</strong><p>Add one to see where it posts and what goes out next.</p></div>}</div>
    <form className="vx-bar" onSubmit={add}>
      <select className="select" aria-label="Venture" value={venture} onChange={(e) => setParams(e.target.value ? { venture: e.target.value } : {})}><option value="">All ventures</option>{projects.rows.map((p) => <option value={p.id} key={p.id}>{p.name}</option>)}</select>
      {selected && <><input className="input vx-search" value={idea} maxLength={200} aria-label="Video idea" placeholder={`Video idea for ${selected.name}`} onChange={(e) => setIdea(e.target.value)} />
        <button className="btn" disabled={!idea.trim() || busy}>Add idea</button><Link className="btn btn--ghost" to={workspacePath(selected, 'context')}>Its rules</Link></>}
    </form>
    {selected && <StudioComputer key={selected.id} project={selected} />}
    {videos.error && !videos.rows.length ? <div className="vx-sheet" role="alert">Your videos could not load. <button className="btn" onClick={videos.reload}>Retry</button></div> : videos.loading && !videos.rows.length ? <p role="status">Loading videos…</p>
      : <div className="vx-stages">{videoStages.map((stage) => { const list = rows.filter((v) => v.stage === stage); return <section className="vx-sheet" key={stage} aria-label={stage}><h2>{stage} <span>{list.length}</span></h2>
        {list.map((v) => <div key={v.id} className="vx-video">
          <button type="button" disabled={String(v.id).startsWith('tmp-')} onClick={() => setEdit(v)}>{v.title}</button>
          {!venture && <span>{names.get(v.project_id)}</span>}
          {v.scheduled_at && stage !== 'Idea' && <time dateTime={v.scheduled_at}>{new Date(v.scheduled_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>}
          {v.feedback && stage === 'Making' && <span>Change: {v.feedback}</span>}
          {httpsLink(v.preview_url) && <a href={v.preview_url} target="_blank" rel="noreferrer">Preview</a>}{httpsLink(v.post_url) && <a href={v.post_url} target="_blank" rel="noreferrer">View post</a>}
        </div>)}</section>; })}</div>}
    {edit && <VideoEditor video={edit} onClose={() => setEdit(null)} onSave={async (patch) => { const result = await videos.patch(edit.id, patch); if (result.error) throw new Error('Could not save the video.'); }} />}
  </section>;
}
