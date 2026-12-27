import { useState } from 'react';
import { useToast } from '../Toaster.jsx';
import { addContact, addDeal } from '../../lib/businessStore.js';
import { isEmail, normalizePhone } from '../../lib/business.js';

/** One-line capture: a person and what the job is worth. Creates the contact and the deal. */
export default function BusinessDealAdd({ business, onAdded }) {
  const toast = useToast();
  const [draft, setDraft] = useState({ name: '', contact: '', value: '' });
  const [busy, setBusy] = useState(false);
  const set = (fields) => setDraft((d) => ({ ...d, ...fields }));

  async function submit(event) {
    event.preventDefault();
    const name = draft.name.trim();
    const reach = draft.contact.trim();
    if (!name) return;
    if (reach && !isEmail(reach) && !normalizePhone(reach)) { toast({ tone: 'error', message: 'Enter an email or a phone number.' }); return; }
    setBusy(true);
    try {
      const contact = await addContact(business, { name, email: isEmail(reach) ? reach : null, phone: !isEmail(reach) && reach ? normalizePhone(reach) : null });
      await addDeal(business, { contact, value: draft.value });
      setDraft({ name: '', contact: '', value: '' });
      onAdded?.();
    } catch (error) {
      toast({ tone: 'error', message: error.message });
    }
    setBusy(false);
  }

  return (
    <form className="biz-add" onSubmit={submit}>
      <i className="ti ti-plus" aria-hidden="true" />
      <input className="input" aria-label="Name" placeholder="Name" value={draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} />
      <input className="input" aria-label="Email or phone" placeholder="Email or phone" value={draft.contact} onChange={(e) => set({ contact: e.target.value })} maxLength={200} />
      <input className="input biz-add-value" aria-label="Value in dollars" placeholder="$" inputMode="decimal" value={draft.value} onChange={(e) => set({ value: e.target.value.replace(/[^\d.]/g, '') })} />
      <button className="btn btn--sm" type="submit" disabled={busy || !draft.name.trim()}>{busy ? 'Adding…' : 'Add'}</button>
    </form>
  );
}
