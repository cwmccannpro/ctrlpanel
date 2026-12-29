import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from './Toaster.jsx';
import ProjectIcon from './projects/ProjectIcon.jsx';
import ApproveVideos from './today/ApproveVideos.jsx';
import { workspacePath } from '../lib/projectRoutes.js';
import { CHANNEL_PLATFORMS } from '../lib/projectKinds.js';

const when = ({ at, time }) => new Date(at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(time === undefined ? { hour: 'numeric', minute: '2-digit' } : {}) }) + (time ? ` ${time}` : '');

/** Every channel against every platform. Tick several to add one idea to all, or approve what is waiting. */
export default function ChannelGrid({ rows, videos }) {
  const toast = useToast();
  const [picked, setPicked] = useState([]);
  const [idea, setIdea] = useState('');
  const [busy, setBusy] = useState(false);
  const [approving, setApproving] = useState(null); // the videos, fixed when the dialog opens
  const chosen = rows.filter((r) => picked.includes(r.project.id));
  const waiting = chosen.flatMap((r) => r.approve);
  async function addIdeas(e) {
    e.preventDefault();
    if (busy || !idea.trim()) return;
    setBusy(true);
    try {
      let added = 0;
      for (const row of chosen) if (await videos.add({ project_id: row.project.id, title: idea.trim(), stage: 'Idea' })) added += 1;
      if (added === chosen.length) { setIdea(''); toast(added === 1 ? 'Idea added' : `Idea added to ${added} channels`); }
      else toast({ tone: 'error', message: `Added to ${added} of ${chosen.length} channels.` });
    } finally { setBusy(false); }
  }
  return <>
    <div className="vx-grid-scroll"><table className="vx-grid">
      <thead><tr><th><input type="checkbox" aria-label="Select every channel" checked={chosen.length === rows.length} onChange={(e) => setPicked(e.target.checked ? rows.map((r) => r.project.id) : [])} /></th><th>Channel</th>
        {CHANNEL_PLATFORMS.map((p) => <th key={p.id}><i className={'ti ' + p.icon} aria-hidden="true" />{p.label}</th>)}<th>Next post</th><th>Waiting on you</th></tr></thead>
      <tbody>{rows.map(({ project, platforms, next, late, approve, last }) => <tr key={project.id}>
        <td><input type="checkbox" aria-label={`Select ${project.name}`} checked={picked.includes(project.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, project.id] : picked.filter((id) => id !== project.id))} /></td>
        <th scope="row"><Link to={workspacePath(project)}><ProjectIcon project={project} />{project.name}</Link></th>
        {platforms.map((p) => <td key={p.id} data-label={p.label}>{p.accounts.length ? p.accounts.map((a) => <Link key={a.key} to={a.to}>{a.label}</Link>) : p.used ? <Link className="is-missing" to={workspacePath(project, 'channel')}>Connect</Link> : <span className="is-off">Not used</span>}
          {p.lastUrl && <a href={p.lastUrl} target="_blank" rel="noreferrer">Last post</a>}</td>)}
        <td data-label="Next post">{next ? <><span>{when(next)}</span><small>{next.title}</small></> : <span className="is-late">Nothing planned</span>}{last && <a href={last.url} target="_blank" rel="noreferrer">Last post</a>}</td>
        <td data-label="Waiting on you">{late > 0 && <Link className="is-late" to="/today">{late} late</Link>}{approve.length > 0 && <Link className="is-warn" to="/today">{approve.length} to approve</Link>}{!late && !approve.length && <span className="is-off">Nothing</span>}</td>
      </tr>)}</tbody>
    </table></div>
    {chosen.length > 0 && <form className="vx-bar vx-bulk" onSubmit={addIdeas}>
      <span>{chosen.length} selected</span>
      <input className="input" aria-label="Idea for the selected channels" placeholder={chosen.length === 1 ? 'Video idea' : `One idea for ${chosen.length} channels`} maxLength={200} value={idea} onChange={(e) => setIdea(e.target.value)} />
      <button className="btn" disabled={busy || !idea.trim()}>Add idea</button>
      {waiting.length > 0 && <button type="button" className="btn" onClick={() => setApproving(waiting)}>Approve {waiting.length}</button>}
      <button type="button" className="btn btn--ghost" onClick={() => setPicked([])}>Clear</button>
    </form>}
    {approving && <ApproveVideos videos={approving} onClose={() => setApproving(null)} onSave={async (times) => {
      for (const video of approving) { const { error } = await videos.patch(video.id, { stage: 'Scheduled', scheduled_at: times[video.id] }); if (error) throw new Error('Some videos could not be approved. Try again.'); }
      toast(approving.length === 1 ? 'Approved' : `Approved ${approving.length} videos`);
    }} />}
  </>;
}
