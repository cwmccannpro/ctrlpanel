import { useMemo, useState } from 'react';
import { useToast } from '../Toaster.jsx';
import { addContact } from '../../lib/businessStore.js';
import { isEmail, normalizePhone } from '../../lib/business.js';

const ago = (iso) => {
  if (!iso) return '';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d}d ago`;
};

/** Every contact of the business, searchable; opening one shows its timeline and actions. */
export default function BusinessContacts({ business, data, onOpenContact }) {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState({ name: '', email: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const deals = useMemo(() => new Map(data.deals.map((d) => [d.contact_id, d])), [data.deals]);
  const query = search.trim().toLowerCase();
  const rows = data.contacts
    .filter((c) => c.business_id === business.id)
    .filter((c) => !query || [c.name, c.email, c.phone, ...(c.tags || [])].some((v) => String(v || '').toLowerCase().includes(query)))
    .sort((a, b) => new Date(b.last_activity_at || b.created_at) - new Date(a.last_activity_at || a.created_at));

  async function add(event) {
    event.preventDefault();
    if (!draft.name.trim()) return;
    if (draft.email && !isEmail(draft.email)) { toast({ tone: 'error', message: 'Enter a valid email.' }); return; }
    if (draft.phone && !normalizePhone(draft.phone)) { toast({ tone: 'error', message: 'Enter a valid phone number.' }); return; }
    setBusy(true);
    try {
      const contact = await addContact(business, { ...draft, phone: draft.phone ? normalizePhone(draft.phone) : null });
      setDraft({ name: '', email: '', phone: '' });
      await data.reload();
      onOpenContact(contact.id);
    } catch (error) { toast({ tone: 'error', message: error.message }); }
    setBusy(false);
  }

  return (
    <section className="biz-contacts" aria-label="Contacts">
      <div className="biz-toolbar">
        <input className="input" type="search" placeholder="Search name, email, phone or tag" aria-label="Search contacts" value={search} onChange={(e) => setSearch(e.target.value)} />
        <form className="biz-add biz-add--inline" onSubmit={add}>
          <input className="input" placeholder="Name" aria-label="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={120} />
          <input className="input" placeholder="Email" aria-label="Email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} maxLength={200} />
          <input className="input" placeholder="Phone" aria-label="Phone" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} maxLength={40} />
          <button className="btn btn--sm" type="submit" disabled={busy || !draft.name.trim()}><i className="ti ti-plus" aria-hidden="true" /> Add</button>
        </form>
      </div>
      {rows.length === 0 ? (
        <p className="biz-empty"><i className="ti ti-users" aria-hidden="true" /> {query ? 'No contacts match.' : 'Contacts from the lead form, deals and review requests show up here.'}</p>
      ) : (
        <table className="data-table biz-table">
          <thead><tr><th>Name</th><th>Reach</th><th>Stage</th><th>Tags</th><th>Last touch</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} onClick={() => onOpenContact(c.id)} className="biz-row">
                <td><button type="button" className="biz-link" onClick={(e) => { e.stopPropagation(); onOpenContact(c.id); }}>{c.name || 'Unnamed'}</button></td>
                <td className="biz-muted">{[c.phone, c.email].filter(Boolean).join(' · ')}</td>
                <td>{deals.get(c.id)?.stage || ''}</td>
                <td>{(c.tags || []).map((t) => <span key={t} className="badge">{t}</span>)}</td>
                <td className="biz-muted">{ago(c.last_activity_at || c.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
