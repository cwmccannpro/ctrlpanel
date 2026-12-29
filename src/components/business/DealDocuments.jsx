import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { money } from '../../lib/business.js';

const types=['Call recap','Audit','Proposal','Agreement','Invoice'];
export default function DealDocuments({deal,business,contact}) {
  const [kind,setKind]=useState('Proposal');
  const [body,setBody]=useState('');
  const [payment,setPayment]=useState('');
  const [items,setItems]=useState([]);
  const [templates,setTemplates]=useState([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [requestId,setRequestId]=useState(()=>crypto.randomUUID());
  useEffect(()=>{
    let alive=true;
    Promise.all([supabase.from('venture_documents').select('*').eq('deal_id',deal.id).order('created_at',{ascending:false}),
      supabase.from('knowledge_notes').select('id,title,content').eq('project_id',business.project_id).order('title')]).then(([docs,notes])=>{
      if(!alive)return;
      if(docs.error || notes.error)setError('Some documents or templates could not load.');
      setItems(docs.data || []);setTemplates(notes.data || []);
    });
    return ()=>{alive=false;};
  },[deal.id,business.project_id]);
  const url=d=>window.location.origin+'/document#'+d.access_key;
  async function issue(e) {
    e.preventDefault();if(busy || !body.trim())return;
    if(kind==='Invoice' && payment && !/^https:\/\/(invoice\.stripe\.com|buy\.stripe\.com)\//.test(payment)){setError('Use a Stripe invoice or payment link.');return;}
    setBusy(true);setError('');
    try {
      const row={id:requestId,business_id:business.id,deal_id:deal.id,kind,title:kind+' · '+deal.title,
        business_name:business.name,recipient:contact.name,body:body.trim(),payment_url:kind==='Invoice' && payment.trim() || null};
      const result=await supabase.from('venture_documents').insert(row).select().single();
      let saved=result.data;
      if(result.error?.code==='23505') saved=(await supabase.from('venture_documents').select('*').eq('id',requestId).single()).data;
      if(!saved)throw new Error('Could not create this document. Your draft is still here.');
      setItems(old=>[saved,...old.filter(d=>d.id!==saved.id)]);setRequestId(crypto.randomUUID());setBody('');setPayment('');
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  function apply(id){
    const note=templates.find(t=>t.id===id);
    if(note)setBody(note.content.replace(/{{(customer|business|deal|value)}}/g,(_,key)=>({customer:contact.name,business:business.name,deal:deal.title,value:money(deal.value)})[key]));
  }
  return <section className="vx-page"><h2>Client documents</h2><form className="vx-page" onSubmit={issue}>
    <div className="vx-bar"><select className="select" aria-label="Document type" value={kind} onChange={e=>setKind(e.target.value)}>{types.map(t=><option key={t}>{t}</option>)}</select>
    <select className="select" aria-label="Venture knowledge template" value="" onChange={e=>apply(e.target.value)}><option value="">Use a venture note as template</option>{templates.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></div>
    <label className="field">{kind} for {contact.name}<textarea className="input" rows={7} required maxLength={30000} value={body} onChange={e=>setBody(e.target.value)} /></label>
    {kind==='Invoice' && <label className="field">Stripe payment link<input className="input" type="url" value={payment} onChange={e=>setPayment(e.target.value)} /></label>}
    <p>Creating a private link freezes this copy. Anyone with the link can open it.{kind==='Audit' && ' Audit links expire after 30 days.'}</p>
    <button className="btn btn--accent" disabled={busy || !body.trim()}>Create private link</button></form>
    {error && <p role="alert">{error}</p>}
    {items.map(d=><div className="vx-row" key={d.id}><a href={url(d)} target="_blank" rel="noreferrer">{d.title}</a><small>{d.signed_at ? 'Signed by '+d.signer_name : d.opened_at ? 'Opened' : 'Issued'}</small><button className="btn" onClick={()=>navigator.clipboard.writeText(url(d)).catch(()=>setError('Open the document and copy its address.'))}>Copy link</button></div>)}</section>;
}
