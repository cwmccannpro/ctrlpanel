import { useState } from 'react';
import Modal from '../shared/Modal.jsx';

/** What to change, saved on the video so whoever makes it can read it. */
export default function VideoFeedback({ video, onSave, onClose }) {
  const [text, setText] = useState(video.feedback || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <Modal title="Request changes" onClose={busy ? undefined : onClose}>
    <form className="vx-form" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError('');
      try { await onSave(text.trim()); onClose(); } catch (reason) { setError(reason.message); setBusy(false); }
    }}>
      <label className="field">What should change in “{video.title}”?<textarea className="input" rows={4} autoFocus required maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <button className="btn btn--accent" disabled={busy || !text.trim()}>Send back to Making</button>
    </form>
  </Modal>;
}
