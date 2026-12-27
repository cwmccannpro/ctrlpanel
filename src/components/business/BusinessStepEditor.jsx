import { BUSINESS_OUTBOUND_ENABLED, STEP_TYPES, stagesOf } from '../../lib/business.js';

const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const num = (v) => (v === '' ? undefined : Math.max(0, Math.min(365, Number(v) || 0)));

/** One automation step's fields. */
export default function BusinessStepEditor({ business, step, onChange, onRemove, onMove }) {
  const set = (fields) => onChange({ ...step, ...fields });
  const meta = STEP_TYPES[step.type] || { label: step.type, icon: 'ti-point' };
  return (
    <li className="biz-step">
      <div className="biz-step-head">
        <i className={`ti ${meta.icon}`} aria-hidden="true" /> <strong>{meta.label}</strong>
        <span className="biz-spacer" />
        <button type="button" className="btn btn--icon btn--ghost btn--sm" aria-label="Move up" onClick={() => onMove(-1)}><i className="ti ti-arrow-up" /></button>
        <button type="button" className="btn btn--icon btn--ghost btn--sm" aria-label="Move down" onClick={() => onMove(1)}><i className="ti ti-arrow-down" /></button>
        <button type="button" className="btn btn--icon btn--ghost btn--sm" aria-label="Remove step" onClick={onRemove}><i className="ti ti-x" /></button>
      </div>
      {step.type === 'send_email' && <>
        <input className="input" placeholder="Subject" value={step.subject || ''} onChange={(e) => set({ subject: e.target.value })} maxLength={200} />
        <textarea className="input" rows={4} value={step.body || ''} onChange={(e) => set({ body: e.target.value })} />
      </>}
      {(step.type === 'send_sms' || step.type === 'send_review_request') && (
        <textarea className="input" rows={2} value={step.body || ''} onChange={(e) => set({ body: e.target.value })} maxLength={1200}
          placeholder={step.type === 'send_review_request' ? 'Must include {{review_link}}' : ''} />
      )}
      {step.type === 'wait' && (
        <div className="biz-step-row">
          <label>Days <input className="input" type="number" min="0" value={step.days ?? ''} onChange={(e) => set({ days: num(e.target.value) })} /></label>
          <label>Hours <input className="input" type="number" min="0" value={step.hours ?? ''} onChange={(e) => set({ hours: num(e.target.value) })} /></label>
          <label>Minutes <input className="input" type="number" min="0" value={step.minutes ?? ''} onChange={(e) => set({ minutes: num(e.target.value) })} /></label>
        </div>
      )}
      {step.type === 'create_task' && (
        <div className="biz-step-row">
          <input className="input" placeholder="Task title" value={step.title || ''} onChange={(e) => set({ title: e.target.value })} maxLength={200} />
          <select className="select" value={step.priority || 'Medium'} onChange={(e) => set({ priority: e.target.value })}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
          <label>Due in <input className="input" type="number" min="0" value={step.dueInDays ?? 0} onChange={(e) => set({ dueInDays: num(e.target.value) ?? 0 })} /> days</label>
        </div>
      )}
      {step.type === 'move_stage' && (
        <select className="select" value={step.stage || ''} onChange={(e) => set({ stage: e.target.value })}>
          <option value="">Choose a stage</option>
          {stagesOf(business).map((s) => <option key={s}>{s}</option>)}
        </select>
      )}
      {step.type === 'add_tag' && <input className="input" placeholder="Tag" value={step.tag || ''} onChange={(e) => set({ tag: e.target.value })} maxLength={40} />}
      {step.type === 'draft_review_reply' && (
        <label className="biz-step-row">Post automatically at
          <select className="select" disabled={!BUSINESS_OUTBOUND_ENABLED} value={step.autoPostMin || 0} onChange={(e) => set({ autoPostMin: Number(e.target.value) })}>
            <option value={0}>Never (I approve each)</option>
            <option value={5}>5 stars</option>
            <option value={4}>4 stars and up</option>
          </select>
        </label>
      )}
    </li>
  );
}
