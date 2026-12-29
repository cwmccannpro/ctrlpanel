import { useState } from 'react';
import Modal from '../shared/Modal.jsx';
import { useToast } from '../Toaster.jsx';
import { addBusinessTask, addNote, businessApi, saveRow } from '../../lib/businessStore.js';
import { dayKey } from '../../lib/helpers.js';
import { BUSINESS_OUTBOUND_ENABLED, OUTBOUND_PAUSED } from '../../lib/business.js';
import DealDocuments from './DealDocuments.jsx';
import BusinessComposer from './BusinessComposer.jsx';
import BusinessTimeline from './BusinessTimeline.jsx';

/** One contact: details, the full timeline, and every action (text, email, review, note, task). */
export default function BusinessContact({ business, project, data, contact, initialDealId, onClose }) {
  const toast = useToast();
  const [draft, setDraft] = useState({ name: contact.name || '', email: contact.email || '', phone: contact.phone || '', tags: (contact.tags || []).join(', ') });
  const [mode, setMode] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const deals = data.deals.filter(d=>d.contact_id===contact.id);
  const [dealId,setDealId] = useState(initialDealId || deals[0]?.id);
  const deal = deals.find(d=>d.id===dealId) || deals[0];
  const [followDate,setFollowDate] = useState('');
  const [followStep,setFollowStep] = useState('');
  const activities = data.activities.filter((a) => a.contact_id === contact.id);

  async function run(fn, done) {
    setBusy(true);
    try { await fn(); if (done) toast(done); await data.reload(); } catch (error) { toast({ tone: 'error', message: error.message }); }
    setBusy(false);
  }
  const saveDetails = () => run(() => saveRow('business_contacts', contact.id, {
    name: draft.name.trim(), email: draft.email.trim().toLowerCase() || null, phone: draft.phone.trim() || null,
    tags: draft.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 20),
  }), 'Saved');
  const toggle = (key) => run(() => saveRow('business_contacts', contact.id, { [key]: contact[key] === false }));
  const askReview = () => run(async () => {
    const result = await businessApi.requestReview(business.id, { contactId: contact.id, dealId: deal?.id });
    if (result.skipped) throw new Error(`Request saved but not sent: ${result.skipped}`);
  }, 'Review request sent');

  async function submitText(event) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    await run(async () => {
      if (mode === 'note') await addNote(business, { contactId: contact.id, dealId: deal?.id, body: value });
      else await addBusinessTask(business, project, { title: value, contact, deal, dueDate: dayKey(new Date()) });
      setText('');
      setMode(null);
    }, mode === 'note' ? 'Note saved' : 'Task added to the project list');
  }

  return (
    <Modal title={contact.name || 'Contact'} onClose={onClose} wide className="biz-contact-modal">
      <div className="biz-contact">
        <div className="biz-contact-side">
          <label className="field"><span className="field-label">Name</span><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
          <label className="field"><span className="field-label">Email</span><input className="input" type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></label>
          <label className="field"><span className="field-label">Phone</span><input className="input" type="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} /></label>
          <label className="field"><span className="field-label">Tags</span><input className="input" value={draft.tags} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} placeholder="vip, repeat" /></label>
          <div className="biz-optins">
            <label><button type="button" role="switch" aria-checked={contact.email_opt_in !== false} className={`switch ${contact.email_opt_in !== false ? 'on' : ''}`} onClick={() => toggle('email_opt_in')} disabled={busy} /> Email OK</label>
            <label><button type="button" role="switch" aria-checked={contact.sms_opt_in !== false} className={`switch ${contact.sms_opt_in !== false ? 'on' : ''}`} onClick={() => toggle('sms_opt_in')} disabled={busy} /> Texts OK</label>
          </div>
          <button className="btn btn--sm" type="button" onClick={saveDetails} disabled={busy}>Save details</button>
          {deals.length>1 && <select className="select" aria-label="Choose deal" value={deal?.id} onChange={e=>{setDealId(e.target.value);setFollowDate('');setFollowStep('');}}>{deals.map(d=><option value={d.id} key={d.id}>{d.title}</option>)}</select>}
          {deal && <p className="biz-muted">Deal: {deal.stage}{deal.source ? ` · ${deal.source}` : ''}</p>}
        </div>
        <div className="biz-contact-main">
          {!BUSINESS_OUTBOUND_ENABLED && <p className="biz-note">{OUTBOUND_PAUSED}</p>}
          <div className="biz-actions">
            {BUSINESS_OUTBOUND_ENABLED && <>
            <button className={`btn btn--sm${mode === 'sms' ? ' btn--accent' : ''}`} type="button" onClick={() => setMode(mode === 'sms' ? null : 'sms')} disabled={!contact.phone}><i className="ti ti-message" /> Text</button>
            <button className={`btn btn--sm${mode === 'email' ? ' btn--accent' : ''}`} type="button" onClick={() => setMode(mode === 'email' ? null : 'email')} disabled={!contact.email}><i className="ti ti-mail" /> Email</button>
            <button className="btn btn--sm" type="button" onClick={askReview} disabled={busy || !business.review_url || (!contact.email && !contact.phone)} title={business.review_url ? 'Send a review request' : 'Add the Google review link in Settings first'}><i className="ti ti-star" /> Ask for review</button>
            </>}
            <button className={`btn btn--sm${mode === 'note' ? ' btn--accent' : ''}`} type="button" onClick={() => setMode(mode === 'note' ? null : 'note')}><i className="ti ti-note" /> Note</button>
            <button className={`btn btn--sm${mode === 'task' ? ' btn--accent' : ''}`} type="button" onClick={() => setMode(mode === 'task' ? null : 'task')}><i className="ti ti-checkbox" /> Task</button>
          </div>
          {(mode === 'sms' || mode === 'email') && <BusinessComposer business={business} contact={contact} channel={mode} onSent={() => { setMode(null); data.reload(); }} />}
          {(mode === 'note' || mode === 'task') && (
            <form className="biz-quick" onSubmit={submitText}>
              {mode === 'note'
                ? <textarea className="input" rows={3} autoFocus placeholder="What happened?" value={text} onChange={(e) => setText(e.target.value)} />
                : <input className="input" autoFocus placeholder="Call back about the quote" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} />}
              <button className="btn btn--sm btn--accent" type="submit" disabled={busy || !text.trim()}>{mode === 'note' ? 'Save note' : 'Add task'}</button>
            </form>
          )}
          {deal && <details><summary>Next step{deal.next_step_date ? ' · '+deal.next_step_date : ''}</summary>
            <p>{deal.next_step}</p><form className="vx-page" onSubmit={e=>{e.preventDefault();run(async()=>{await saveRow('business_deals',deal.id,{next_step:followStep.trim(),next_step_date:followDate});setFollowStep('');setFollowDate('');},'Next step saved');}}>
              <input className="input" aria-label="Next step" required maxLength={200} placeholder="Next step" value={followStep} onChange={e=>setFollowStep(e.target.value)} />
              <input className="input" type="date" aria-label="Next step date" required value={followDate} onChange={e=>setFollowDate(e.target.value)} />
              <button className="btn" disabled={busy || !followDate || !followStep.trim()}>Save next step</button></form></details>}
          {deal && <details onToggle={e=>{if(e.currentTarget.open)setMode('documents');}}><summary>Client documents</summary>{mode==='documents' && <DealDocuments key={deal.id} deal={deal} contact={contact} business={business} />}</details>}
          {contact.notes && <details><summary>Research and call brief</summary><p style={{whiteSpace:'pre-wrap'}}>{contact.notes}</p>{contact.phone && <a className="btn" href={'tel:'+contact.phone.replace(/[^\d+]/g,'')}>Call {contact.name}</a>}</details>}
          <BusinessTimeline activities={activities} messages={data.messages.filter((m) => m.contact_id === contact.id)} />
        </div>
      </div>
    </Modal>
  );
}
