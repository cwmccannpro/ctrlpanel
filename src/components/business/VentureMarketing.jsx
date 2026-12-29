import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthProvider.jsx';
import { useToast } from '../Toaster.jsx';
import { dayKey } from '../../lib/helpers.js';
import { workspacePath } from '../../lib/projectRoutes.js';
import { useRows } from '../../lib/useData.js';

/** Marketing for a channel or project: a monthly posting goal, and the way to reach it. */
export default function VentureMarketing({ project }) {
  const { settings, updateUiPreferences } = useAuth();
  const toast = useToast();
  const videos = useRows('studio_videos');
  const key = 'marketing-' + project.id;
  const target = Number(settings?.ui_preferences?.[key]?.posts) || 0;
  const [draft, setDraft] = useState(target || '');
  const [busy, setBusy] = useState(false);
  const mine = videos.rows.filter((v) => v.project_id === project.id);
  const month = dayKey(new Date()).slice(0, 7);
  const inMonth = (v) => v.scheduled_at && dayKey(new Date(v.scheduled_at)).startsWith(month);
  const posted = mine.filter((v) => v.stage === 'Posted' && inMonth(v)).length;
  const planned = mine.filter((v) => v.stage === 'Scheduled' && inMonth(v)).length;
  async function save(e) {
    e.preventDefault(); setBusy(true);
    try { await updateUiPreferences(key, { posts: Number(draft) }); toast('Goal saved'); }
    catch { toast({ tone: 'error', message: 'Could not save the goal. Try again.' }); }
    finally { setBusy(false); }
  }
  return <div className="vx-sheet vx-form">
    <h2>{target ? `${posted} of ${target} posts this month` : `${posted} ${posted === 1 ? 'post' : 'posts'} this month`}</h2>
    {target > 0 && <progress max={target} value={Math.min(posted, target)} aria-label="Posts this month" />}
    <p>{planned ? `${planned} more scheduled.` : 'Nothing else is scheduled this month.'}{target > posted + planned && ` ${target - posted - planned} still to plan.`}</p>
    <form className="vx-bar" onSubmit={save}><label className="vx-bar">Monthly goal<input className="input vx-number" type="number" min="1" max="1000" required value={draft} onChange={(e) => setDraft(e.target.value)} /></label><button className="btn" disabled={busy || Number(draft) === target}>Save goal</button></form>
    <div className="vx-bar"><Link className="btn" to={'/studio?venture=' + encodeURIComponent(project.id)}>Plan videos</Link><Link className="btn" to={workspacePath(project, 'context')}>Audience and voice</Link></div>
  </div>;
}
