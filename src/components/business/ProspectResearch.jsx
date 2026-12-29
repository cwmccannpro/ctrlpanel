import { useState } from 'react';
import Modal from '../shared/Modal.jsx';
import { readBusinessSite, outreachDraft } from '../../lib/websiteResearch.js';

export default function ProspectResearch({place,offer='',onSave,onClose}) {
  const [research,setResearch]=useState(place.research || null);
  const [draft,setDraft]=useState(place.draft || '');
  const [email,setEmail]=useState(place.email || '');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function read() {
    setBusy(true);setError('');
    try {const result=await readBusinessSite(place.website);setResearch(result);setDraft(outreachDraft(place.name,offer,result.evidence[0]));}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <Modal title={place.name} onClose={onClose}><div className="vx-page">
    <a href={place.website} target="_blank" rel="noreferrer">{place.website}</a>
    <p>Read the public website through Jina Reader to find source text and contact details.</p>
    <button className="btn" disabled={busy} onClick={read}>{busy?'Reading website…':research?'Refresh website check':'Check website'}</button>
    {error && <p role="alert">{error}</p>}
    {research && <><strong>{research.title || 'Website checked'}</strong>
      <ul>{research.evidence.map(line=><li key={line}>{line}</li>)}</ul>
      <label className="field">Public contact email<select className="select" value={email} onChange={e=>setEmail(e.target.value)}><option value="">No address selected</option>{[...new Set([place.email,...research.emails].filter(Boolean))].map(s=><option key={s}>{s}</option>)}</select></label>
      <label className="field">First-contact draft<textarea className="input" rows={6} maxLength={2200} value={draft} onChange={e=>setDraft(e.target.value)} /></label>
      <button className="btn btn--accent" onClick={()=>{onSave({...place,research,draft,email});onClose();}}>Keep with prospect</button></>}
    </div></Modal>;
}
