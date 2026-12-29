import { useState } from 'react';
import Modal from '../shared/Modal.jsx';
import { approvalTimes } from '../../lib/todayActions.js';

const localValue = (date) => new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/** Pick when the approved videos go out. Several on one channel are spaced a day apart. */
export default function ApproveVideos({ videos, reschedule, onSave, onClose }) {
  const [now] = useState(Date.now);
  const open = videos.filter((v) => !(Date.parse(v.scheduled_at) > now));
  const [start, setStart] = useState(() => { const d = new Date(now); return localValue(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 9)); });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    if (open.length && !(Date.parse(start) > now)) { setError('Choose a time in the future.'); return; }
    setBusy(true); setError('');
    try { await onSave(approvalTimes(videos, start, now)); onClose(); }
    catch (reason) { setError(reason.message || 'Could not save. Try again.'); setBusy(false); }
  }
  const many = videos.length > 1;
  return <Modal title={reschedule ? 'Choose a new posting time' : many ? `Approve ${videos.length} videos` : 'Approve video'} onClose={busy ? undefined : onClose}>
    <form className="vx-form" onSubmit={save}>
      <p>{many ? `${videos.length} videos` : videos[0].title}</p>
      {open.length > 0 && <label className="field">{open.length > 1 ? 'First post' : 'Post at'}<input className="input" type="datetime-local" autoFocus required value={start} onChange={(e) => setStart(e.target.value)} /></label>}
      {open.length > 1 && <p>Each venture posts one a day from this time.{open.length < videos.length && ' Videos that already have a time keep it.'}</p>}
      {error && <p role="alert">{error}</p>}
      <button className="btn btn--accent" disabled={busy}>{busy ? 'Saving…' : reschedule ? 'Reschedule' : 'Approve and schedule'}</button>
    </form>
  </Modal>;
}
