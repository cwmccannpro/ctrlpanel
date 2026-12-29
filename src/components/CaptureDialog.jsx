import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Modal from './shared/Modal.jsx';
import { useToast } from './Toaster.jsx';
import { useWorkspace } from './WorkspaceProvider.jsx';
import { isEmail, normalizePhone } from '../lib/business.js';
import { addContact, addDeal, useBusinessData } from '../lib/businessStore.js';
import { notifyDataChanged } from '../lib/useData.js';
import { insert } from '../lib/supabase.js';

/** Quick add for a lead or a video idea, from any page. */
export default function CaptureDialog({ kind, initial, onClose }) {
  const lead = kind === 'lead';
  const { projects } = useWorkspace();
  const { businesses, loading } = useBusinessData();
  const toast = useToast();
  const [draft, setDraft] = useState({ name: '', reach: '', venture: '', ...initial });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const choices = lead ? businesses : projects.rows.filter((p) => p.kind === 'channel').concat(projects.rows.filter((p) => p.kind !== 'channel'));
  const venture = draft.venture || choices[0]?.id || '';
  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value });
  async function save(e) {
    e.preventDefault();
    const name = draft.name.trim();
    if (busy || !name || !venture) return;
    setBusy(true); setError('');
    try {
      if (lead) {
        const business = businesses.find((b) => b.id === venture);
        const reach = draft.reach.trim();
        const contact = await addContact(business, { name, email: isEmail(reach) ? reach : null, phone: reach && !isEmail(reach) ? normalizePhone(reach) : null });
        await addDeal(business, { contact });
        notifyDataChanged('business_deals');
      } else {
        const { error: failed } = await insert('studio_videos', { project_id: venture, title: name, stage: 'Idea' });
        if (failed) throw new Error('Could not save the idea.');
        notifyDataChanged('studio_videos');
      }
      toast(lead ? `Added ${name}` : 'Idea added to Studio');
      onClose();
    } catch (reason) { setError(reason.message || 'Could not save. Try again.'); setBusy(false); }
  }
  const waiting = lead ? loading : projects.loading;
  return createPortal(<Modal title={lead ? 'New lead' : 'New video idea'} onClose={busy ? undefined : onClose}>
    {!waiting && !choices.length ? <p>{lead ? 'Leads belong to a business. ' : 'Ideas belong to a venture. '}<Link to={lead ? '/businesses?new=business' : '/projects?new=channel'} onClick={onClose}>{lead ? 'Add a business' : 'Add a channel'}</Link></p>
      : <form className="vx-form" onSubmit={save}>
        <label className="field">{lead ? 'Name' : 'Idea'}<input className="input" autoFocus required maxLength={200} value={draft.name} onChange={set('name')} /></label>
        {lead && <label className="field">Phone or email<input className="input" maxLength={254} value={draft.reach} onChange={set('reach')} /></label>}
        <label className="field">{lead ? 'Business' : 'Venture'}<select className="select" value={venture} onChange={set('venture')}>{choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        {error && <p role="alert">{error}</p>}
        <button className="btn btn--accent" disabled={busy || waiting || !draft.name.trim()}>{busy ? 'Saving…' : lead ? 'Add lead' : 'Add idea'}</button>
      </form>}
  </Modal>, document.body);
}
