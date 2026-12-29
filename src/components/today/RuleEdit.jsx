import { useState } from 'react';
import Modal from '../shared/Modal.jsx';
import { MAX_FIELD } from '../../lib/ventureContext.js';

/** A rule Claude or Codex suggested, next to what is saved now. */
export default function RuleEdit({ card, onSave, onClose }) {
  const [text, setText] = useState(card.next);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <Modal title={`${card.fieldLabel} for ${card.venture}`} className="vx-dialog" onClose={busy ? undefined : onClose}>
    <form className="vx-form" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError('');
      try { await onSave(text.trim()); onClose(); } catch (reason) { setError(reason.message); setBusy(false); }
    }}>
      <label className="field">New version<textarea className="input" rows={6} autoFocus required maxLength={MAX_FIELD} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <p className="vx-inherit"><span>Saved now:</span> {card.current || 'Blank'}</p>
      {error && <p role="alert">{error}</p>}
      <button className="btn btn--accent" disabled={busy || !text.trim()}>Save rule</button>
    </form>
  </Modal>;
}
