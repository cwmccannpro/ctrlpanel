import { useState } from 'react';
import Modal from '../shared/Modal.jsx';
import { businessApi } from '../../lib/businessStore.js';
import { readBusinessSite, outreachDraft } from '../../lib/websiteResearch.js';

export default function ProspectResearch({businessId,place,offer='',onSave,onClose}) {
  const [directory,setDirectory] = useState(place.directory || null);
  const [research,setResearch]=useState(place.research || null);
  const [draft,setDraft]=useState(place.draft || '');
  const [email,setEmail]=useState(place.email || '');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function lookup() {
    setBusy(true);setError('');
    try { setDirectory(await businessApi.enrich(businessId,place.website)); }
    catch(e) { setError(e.message); } finally { setBusy(false); }
  }
  async function read() {
    setBusy(true);setError('');
    try {const result=await readBusinessSite(place.website);setResearch(result);setDraft(outreachDraft(place.name,offer,result.evidence[0]));}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <Modal title={place.name} onClose={onClose}><div className="vx-page">
    <a href={place.website} target="_blank" rel="noreferrer">{place.website}</a>
    <p>Read the public website through Jina Reader to find source text and contact details.</p>
    <button className="btn" disabled={busy} onClick={read}>{research?'Refresh website check':'Check website'}</button>
    <button className="btn" disabled={busy} onClick={lookup}>Find company contacts</button>
    {directory && <section><strong>{directory.organization}</strong>
      {!directory.contacts.length && <p>No contacts found for this domain.</p>}
      {directory.contacts.map(person=><div className="vx-row" key={person.email}>
        <label><input type="radio" name="directory-contact" checked={email===person.email} onChange={()=>setEmail(person.email)} />
          {[person.name,person.position,person.email].filter(Boolean).join(' · ')}</label>
        <small>Hunter · {person.verification} {person.verifiedAt || ''}</small>
        {person.sources.map(url=><a key={url} href={url} target="_blank" rel="noreferrer">{new URL(url).hostname}</a>)}
      </div>)}</section>}
    {error && <p role="alert">{error}</p>}
    {research && <><strong>{research.title || 'Website checked'}</strong>
      <ul>{research.evidence.map(line=><li key={line}>{line}</li>)}</ul>
      <label className="field">Public contact email<select className="select" value={email} onChange={e=>setEmail(e.target.value)}><option value="">No address selected</option>{[...new Set([place.email,...research.emails,...(directory?.contacts || []).map(c=>c.email)].filter(Boolean))].map(s=><option key={s}>{s}</option>)}</select></label>
      <label className="field">First-contact draft<textarea className="input" rows={6} maxLength={2200} value={draft} onChange={e=>setDraft(e.target.value)} /></label>
      </>}
    {(research || directory) && <button className="btn btn--accent" disabled={busy} onClick={()=>{onSave({...place,research,directory,draft,email});onClose();}}>Keep with prospect</button>}
    </div></Modal>;
}
