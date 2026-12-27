import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import { useToast } from '../Toaster.jsx';
import ProjectDelete from '../projects/ProjectDelete.jsx';
import { businessApi, embedSnippet, publicFormUrl, removeBusiness, saveRow } from '../../lib/businessStore.js';
import { DEFAULT_STAGES, LOST, WON, OUTBOUND_PAUSED, isEmail, normalizePhone, stagesOf } from '../../lib/business.js';

const ZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'Europe/London', 'Australia/Sydney'];

/** Sending identity, review link, lead form, pipeline stages and what the server has set up. */
export default function BusinessSettings({ business, project, data, onEditTabs }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { projects } = useWorkspace();
  const form = data.forms.find((f) => f.business_id === business.id);
  const [draft, setDraft] = useState({
    name: business.name, kind: business.kind, timezone: business.timezone, email: business.email || '', phone: business.phone || '',
    from_name: business.from_name || '', sms_from: business.sms_from || '', review_url: business.review_url || '', stages: stagesOf(business).join(', '),
  });
  const [setup, setSetup] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => { businessApi.setup().then(setSetup).catch(() => setSetup(null)); }, []);
  const set = (fields) => setDraft((d) => ({ ...d, ...fields }));

  async function save(event) {
    event.preventDefault();
    const stages = [...new Set(draft.stages.split(',').map((s) => s.trim()).filter(Boolean))];
    if (!stages.includes(WON)) stages.push(WON);
    if (!stages.includes(LOST)) stages.push(LOST);
    if (draft.email && !isEmail(draft.email)) { toast({ tone: 'error', message: 'Enter a valid reply-to email.' }); return; }
    if (draft.sms_from && !normalizePhone(draft.sms_from)) { toast({ tone: 'error', message: 'Enter a valid texting number.' }); return; }
    if (draft.review_url && !/^https:\/\//.test(draft.review_url.trim())) { toast({ tone: 'error', message: 'The review link must start with https://' }); return; }
    setBusy(true);
    try {
      await saveRow('businesses', business.id, {
        name: draft.name.trim() || business.name, kind: draft.kind, timezone: draft.timezone, email: draft.email.trim() || null, phone: draft.phone.trim() || null,
        from_name: draft.from_name.trim() || null, sms_from: draft.sms_from ? normalizePhone(draft.sms_from) : null, review_url: draft.review_url.trim() || null,
        settings: { ...(business.settings || {}), stages },
      });
      if (draft.name.trim() && draft.name.trim() !== project.name) await projects.patch(project.id, { name: draft.name.trim() });
      toast('Saved');
      await data.reload();
    } catch (error) { toast({ tone: 'error', message: error.message }); }
    setBusy(false);
  }
  const copy = (value, label) => navigator.clipboard?.writeText(value).then(() => toast(`${label} copied`), () => toast({ tone: 'error', message: 'Could not copy.' }));
  async function turnOff() {
    try { await removeBusiness(business); toast('It is a project again. Its notes and tasks are kept.'); } catch (error) { toast({ tone: 'error', message: error.message }); }
  }

  return (
    <section className="biz-settings" aria-label="Business settings">
      <div><button className="btn btn--sm" type="button" onClick={onEditTabs}><i className="ti ti-layout-navbar" aria-hidden="true" /> Edit tabs</button></div>
      <form className="biz-settings-grid" onSubmit={save}>
        <label className="field"><span className="field-label">Business name</span><input className="input" value={draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} /></label>
        <label className="field"><span className="field-label">Whose business</span>
          <select className="select" value={draft.kind} onChange={(e) => set({ kind: e.target.value })}><option value="client">A client's</option><option value="own">My own</option></select></label>
        <label className="field"><span className="field-label">Time zone</span>
          <select className="select" value={draft.timezone} onChange={(e) => set({ timezone: e.target.value })}>{[...new Set([draft.timezone, ...ZONES])].map((z) => <option key={z}>{z}</option>)}</select></label>
        <label className="field"><span className="field-label">Sender name</span><input className="input" value={draft.from_name} onChange={(e) => set({ from_name: e.target.value })} placeholder={draft.name} maxLength={80} /></label>
        <label className="field"><span className="field-label">Replies go to (email)</span><input className="input" type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} placeholder="owner@business.com" /></label>
        <label className="field"><span className="field-label">Business phone</span><input className="input" type="tel" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
        <label className="field"><span className="field-label">Texting number (Twilio)</span><input className="input" type="tel" value={draft.sms_from} onChange={(e) => set({ sms_from: e.target.value })} placeholder="+1…" /></label>
        <label className="field biz-span-2"><span className="field-label">Google review link</span><input className="input" type="url" value={draft.review_url} onChange={(e) => set({ review_url: e.target.value })} placeholder="https://g.page/r/…/review" /></label>
        <label className="field biz-span-2"><span className="field-label">Pipeline stages (comma separated; Won and Lost are always last)</span><input className="input" value={draft.stages} onChange={(e) => set({ stages: e.target.value })} placeholder={DEFAULT_STAGES.join(', ')} /></label>
        <div className="biz-span-2"><button className="btn btn--accent" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button></div>
      </form>

      {form && (
        <div className="biz-form-links">
          <div><i className="ti ti-forms" aria-hidden="true" /> <a href={publicFormUrl(form.slug)} target="_blank" rel="noreferrer">{publicFormUrl(form.slug)}</a></div>
          <div className="biz-actions">
            <button className="btn btn--sm" type="button" onClick={() => copy(publicFormUrl(form.slug), 'Form link')}><i className="ti ti-link" /> Copy link</button>
            <button className="btn btn--sm" type="button" onClick={() => copy(embedSnippet(form.slug), 'Embed code')}><i className="ti ti-code" /> Copy embed code</button>
          </div>
        </div>
      )}

      {!setup?.outboundEnabled && <p className="biz-note">{OUTBOUND_PAUSED}</p>}
      {setup && (
        <ul className="biz-setup" aria-label="Server setup">
          {[['email', 'Email sending (Resend)'], ['sms', 'Texting (Twilio)'], ['google', 'Google Business Profile sign-in'], ['ai', 'AI reply drafts']].map(([key, label]) => (
            <li key={key} className={setup[key] ? 'is-ready' : ''}><i className={`ti ${setup[key] ? 'ti-circle-check' : 'ti-circle-dashed'}`} aria-hidden="true" /> {label}</li>
          ))}
        </ul>
      )}

      <div className="biz-danger">
        {!confirmOff
          ? <><button className="btn btn--sm btn--danger" type="button" onClick={() => setDeleting(true)}><i className="ti ti-trash" aria-hidden="true" /> Delete business</button>
            <button className="btn btn--sm btn--ghost" type="button" onClick={() => setConfirmOff(true)}>Turn back into a project…</button></>
          : <><span>This deletes this business's contacts, deals, timeline, automations and reviews. Its notes and tasks stay, in Projects.</span>
            <button className="btn btn--sm btn--danger" type="button" onClick={turnOff}>Delete and turn back</button>
            <button className="btn btn--sm btn--ghost" type="button" onClick={() => setConfirmOff(false)}>Cancel</button></>}
      </div>
      {deleting && <ProjectDelete projects={[project]} onClose={() => setDeleting(false)} onDeleted={() => navigate('/businesses')} />}
    </section>
  );
}
