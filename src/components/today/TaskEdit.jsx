import { useState } from 'react';
import Modal from '../shared/Modal.jsx';

export default function TaskEdit({ task, onSave, onClose }) {
  const [draft, setDraft] = useState({ title: task.title, due_date: task.due_date || '', priority: task.priority || 'Medium' });
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value });
  return <Modal title="Edit task" onClose={onClose}>
    <form className="vx-form" onSubmit={async (e) => {
      e.preventDefault(); if (busy || !draft.title.trim()) return;
      setBusy(true);
      if (await onSave({ title: draft.title.trim(), due_date: draft.due_date || null, priority: draft.priority })) onClose(); else setBusy(false);
    }}>
      <label className="field">Task<input className="input" autoFocus required maxLength={200} value={draft.title} onChange={set('title')} /></label>
      <label className="field">Due<input className="input" type="date" value={draft.due_date} onChange={set('due_date')} /></label>
      <label className="field">Priority<select className="select" value={draft.priority} onChange={set('priority')}>{['Low', 'Medium', 'High', 'Urgent'].map((p) => <option key={p}>{p}</option>)}</select></label>
      <button className="btn btn--accent" disabled={busy || !draft.title.trim()}>Save task</button>
    </form>
  </Modal>;
}
