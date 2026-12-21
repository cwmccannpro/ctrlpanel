import { useId, useState } from 'react';
import Modal from '../shared/Modal.jsx';
import { employeeProfile, EMPLOYEE_COLORS, EMPLOYEE_PROVIDERS } from '../../lib/employees.js';

export default function EmployeeEditor({ employee, onSave, onClose, onRemove, removing = false }) {
  const formId = useId();
  const [draft, setDraft] = useState(employee || { name: '', role: '', instructions: '', provider: 'codex', color: EMPLOYEE_COLORS[0] });
  const [submitting, setSaving] = useState(false);
  const saving = submitting || removing;
  const [error, setError] = useState('');
  const change = (key, value) => setDraft(current => ({ ...current, [key]: value }));
  const close = () => { if (!saving) onClose(); };
  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setError('');
    try { await onSave(employeeProfile(draft)); }
    catch (reason) { setError(reason.message || 'Could not save the employee.'); setSaving(false); }
  }
  return <div onKeyDown={event => {
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll('button, input, textarea, select')].filter(el => !el.disabled);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}><Modal title={employee ? 'Edit employee' : 'New employee'} onClose={close} footer={<>
    {onRemove && <button className="btn btn--danger" disabled={saving} onClick={onRemove}>{removing ? 'Removing…' : 'Remove employee'}</button>}
    <button className="btn btn--ghost" disabled={saving} onClick={close}>Cancel</button>
    <button className="btn btn--accent" type="submit" form={formId} disabled={saving || !draft.name.trim()}>{submitting ? 'Saving…' : employee ? 'Save changes' : 'Create employee'}</button>
  </>}>
    <form id={formId} className="employee-form" onSubmit={submit} aria-busy={saving}>
      <label className="field"><span className="field-label">Name</span><input className="input" autoFocus required maxLength={60} value={draft.name} onChange={e => change('name', e.target.value)} placeholder="e.g. Alex" /></label>
      <label className="field"><span className="field-label">Role</span><input className="input" maxLength={160} value={draft.role} onChange={e => change('role', e.target.value)} placeholder="e.g. Project assistant" /></label>
      <label className="field"><span className="field-label">AI provider</span><select className="select" value={draft.provider} onChange={e => change('provider', e.target.value)}>{Object.entries(EMPLOYEE_PROVIDERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="field"><span className="field-label">Instructions</span><textarea className="input" rows={5} maxLength={8000} value={draft.instructions} onChange={e => change('instructions', e.target.value)} placeholder="What should this employee help you with?" /></label>
      <fieldset className="employee-colors"><legend className="field-label">Employee color</legend>{EMPLOYEE_COLORS.map(color => <button type="button" key={color} style={{ '--employee-color': color }} className="employee-color" aria-label={`Color ${color}`} aria-pressed={draft.color === color} onClick={() => change('color', color)} />)}</fieldset>
      <p className="employee-help">Save their profile now. Subscription connection and task execution are not available yet.</p>
      {error && <p className="employee-error" role="alert">{error}</p>}
    </form>
  </Modal></div>;
}
