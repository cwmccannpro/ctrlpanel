import { useState } from 'react';
import Modal from './shared/Modal.jsx';
import { RenderControls } from './StudioWorker.jsx';
import { notifyDataChanged } from '../lib/useData.js';
import { videoChanges, videoStages } from '../lib/studio.js';

export default function VideoEditor({ video, onClose, onSave }) {
  const date = video.scheduled_at && new Date(video.scheduled_at);
  const local = date ? new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0,16) : '';
  const [draft, setDraft] = useState({ ...video, scheduled_at: local });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = key => ({value:draft[key] || '', onChange:e => setDraft({...draft,[key]:e.target.value})});
  async function save(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { await onSave(videoChanges(draft)); onClose(); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <Modal title="Production details" onClose={busy ? undefined : onClose}><form className="vx-page" onSubmit={save}>
    <label className="field">Title<input className="input" maxLength={200} required {...field('title')} /></label>
    <label className="field">Script<textarea className="input" rows={6} {...field('script')} /></label>
    <RenderControls video={video} canQueue={draft.script===video.script && draft.title===video.title && draft.stage===video.stage && ['Idea','Script','Making','Needs approval'].includes(video.stage)}
      onQueued={()=>{notifyDataChanged('studio_videos');onClose();}} />
    <label className="field">Preview link<input className="input" type="url" {...field('preview_url')} /></label>
    <label className="field">Stage<select aria-label="Stage" className="select" {...field('stage')}>{videoStages.map(s => <option key={s}>{s}</option>)}</select></label>
    <label className="field">Posting time<input className="input" type="datetime-local" {...field('scheduled_at')} /></label>
    <label className="field">Published post link<input className="input" type="url" {...field('post_url')} /></label>
    {error && <p role="alert">{error}</p>}<button className="btn btn--accent" disabled={busy}>Save production details</button></form></Modal>;
}
