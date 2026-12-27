import { useState } from 'react';
import { useToast } from '../Toaster.jsx';
import { addAutomation, removeRow, saveRow } from '../../lib/businessStore.js';
import { BUSINESS_OUTBOUND_ENABLED, OUTBOUND_PAUSED, hasOutboundSteps, MERGE_FIELDS, STEP_TYPES, TRIGGERS, stagesOf } from '../../lib/business.js';
import BusinessStepEditor from './BusinessStepEditor.jsx';

const describe = (step) => {
  if (step.type === 'wait') return `Wait ${[step.days && `${step.days}d`, step.hours && `${step.hours}h`, step.minutes && `${step.minutes}m`].filter(Boolean).join(' ') || '0'}`;
  if (step.type === 'move_stage') return `Move deal to ${step.stage}`;
  if (step.type === 'create_task') return `Task: ${step.title}`;
  if (step.type === 'add_tag') return `Tag: ${step.tag}`;
  return STEP_TYPES[step.type]?.label || step.type;
};

/** Trigger → steps, per business. Runs on the server, so they work with the app closed. */
export default function BusinessAutomations({ business, data }) {
  const toast = useToast();
  const [open, setOpen] = useState(null);
  const [draft, setDraft] = useState(null);
  const rows = data.automations.filter((a) => a.business_id === business.id)
    .sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.name.localeCompare(b.name));

  async function save(id, patch, message) {
    const paused = !BUSINESS_OUTBOUND_ENABLED && hasOutboundSteps(patch);
    try {
      await saveRow('business_automations', id, paused ? { ...patch, enabled: false } : patch);
      if (message) toast(paused ? 'Saved as paused' : message);
      await data.reload();
      return true;
    } catch (error) { toast({ tone: 'error', message: error.message }); return false; }
  }
  function edit(row) {
    setOpen(row.id);
    setDraft({ name: row.name, trigger: { ...row.trigger }, steps: (row.steps || []).map((s) => ({ ...s })) });
  }
  async function add() {
    try {
      const row = await addAutomation(business);
      await data.reload();
      edit(row);
    } catch (error) { toast({ tone: 'error', message: error.message }); }
  }
  async function removeAutomation(row) {
    try { await removeRow('business_automations', row.id); setOpen(null); data.reload(); } catch (error) { toast({ tone: 'error', message: error.message }); }
  }
  const setStep = (i, step) => setDraft((d) => ({ ...d, steps: d.steps.map((s, n) => (n === i ? step : s)) }));

  return (
    <section className="biz-automations" aria-label="Automations">
      {!BUSINESS_OUTBOUND_ENABLED && <p className="biz-note">{OUTBOUND_PAUSED} Any workflow containing one of these actions stays paused.</p>}
      <p className="biz-note">Merge fields {MERGE_FIELDS.map((f) => <code key={f}>{`{{${f}}}`}</code>)}</p>
      <ul className="biz-auto-list">
        {rows.map((row) => (
          <li key={row.id} className={`biz-auto${row.enabled ? '' : ' is-off'}`}>
            <div className="biz-auto-head">
              {!BUSINESS_OUTBOUND_ENABLED && hasOutboundSteps(row)
                ? <span className="biz-muted">Paused</span>
                : <button type="button" role="switch" aria-checked={row.enabled} aria-label={`${row.name} on`} className={`switch ${row.enabled ? 'on' : ''}`}
                  onClick={() => save(row.id, { enabled: !row.enabled }, row.enabled ? 'Paused' : 'On')} />}
              <button type="button" className="biz-auto-title" onClick={() => (open === row.id ? setOpen(null) : edit(row))} aria-expanded={open === row.id}>
                <strong>{row.name}</strong>
                <span className="biz-muted">{TRIGGERS[row.trigger?.type] || row.trigger?.type}{row.trigger?.stage ? `: ${row.trigger.stage}` : ''} → {(row.steps || []).map(describe).join(' → ')}</span>
              </button>
              <span className="biz-muted" title="Times started">{row.runs || 0}×</span>
            </div>
            {open === row.id && draft && (
              <div className="biz-auto-edit">
                <div className="biz-auto-row">
                  <label className="field"><span className="field-label">Name</span><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={80} /></label>
                  <label className="field"><span className="field-label">When</span>
                    <select className="select" value={draft.trigger.type} onChange={(e) => setDraft({ ...draft, trigger: { type: e.target.value } })}>
                      {Object.entries(TRIGGERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </label>
                  {draft.trigger.type === 'deal_stage_changed' && (
                    <label className="field"><span className="field-label">Stage</span>
                      <select className="select" value={draft.trigger.stage || ''} onChange={(e) => setDraft({ ...draft, trigger: { ...draft.trigger, stage: e.target.value || undefined } })}>
                        <option value="">Any stage</option>
                        {stagesOf(business).map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </label>
                  )}
                </div>
                <ol className="biz-steps">
                  {draft.steps.map((step, i) => (
                    <BusinessStepEditor key={i} business={business} step={step} onChange={(s) => setStep(i, s)}
                      onRemove={() => setDraft((d) => ({ ...d, steps: d.steps.filter((_, n) => n !== i) }))}
                      onMove={(dir) => setDraft((d) => {
                        const steps = [...d.steps];
                        const j = i + dir;
                        if (j < 0 || j >= steps.length) return d;
                        [steps[i], steps[j]] = [steps[j], steps[i]];
                        return { ...d, steps };
                      })} />
                  ))}
                </ol>
                <div className="biz-actions">
                  <select className="select" aria-label="Add a step" value="" onChange={(e) => e.target.value && setDraft((d) => ({ ...d, steps: [...d.steps, { type: e.target.value }] }))}>
                    <option value="">Add step…</option>
                    {Object.entries(STEP_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                  <span className="biz-spacer" />
                  <button className="btn btn--sm btn--ghost btn--danger" type="button" onClick={() => removeAutomation(row)}>Delete</button>
                  <button className="btn btn--sm btn--accent" type="button" onClick={async () => {
                    if (await save(row.id, { name: draft.name.trim() || row.name, trigger: draft.trigger, steps: draft.steps }, 'Saved')) setOpen(null);
                  }}>Save</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <button className="btn btn--sm" type="button" onClick={add}><i className="ti ti-plus" /> New automation</button>
    </section>
  );
}
