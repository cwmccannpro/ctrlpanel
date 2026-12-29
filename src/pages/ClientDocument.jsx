import {useEffect,useState} from 'react';
import '../styles/clientDocument.css';
import {supabase} from '../lib/supabase.js';

const consent='I agree to this document and consent to sign it electronically.';
export default function ClientDocument() {
  const key=window.location.hash.slice(1);
  const [doc,setDoc]=useState(null);
  const [error,setError]=useState('');
  const [name,setName]=useState('');
  const [accept,setAccept]=useState(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let alive=true;
    if(!/^[a-f0-9]{64}$/.test(key) || !supabase){setError('This private link is unavailable.');return;}
    supabase.rpc('read_venture_document',{link_key:key}).then(({data,error})=>{
      if(!alive)return;
      if(error || !data)setError('This private link is unavailable or expired.');else setDoc(data);
    });
    return ()=>{alive=false;};
  },[key]);
  async function sign(e){
    e.preventDefault();if(!accept || !name.trim() || busy)return;
    setBusy(true);setError('');
    try{const res=await supabase.rpc('sign_venture_document',{link_key:key,signer:name.trim(),accept});
      if(res.error)throw new Error('Could not record the signature. Refresh to check its status.');setDoc(res.data);}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <main className="client-document"><article>{error && <p role="alert">{error}</p>}
    {!doc && !error && <p>Opening document…</p>}
    {doc && <><header><p>{doc.business_name}</p><h1>{doc.title}</h1><p>Prepared for {doc.recipient} · {new Date(doc.created_at).toLocaleDateString()}</p></header>
    <div className="document-copy">{doc.body}</div>
    {doc.signed_at ? <footer><p>{doc.consent}</p><strong>{doc.signer_name}</strong><p>Signed {new Date(doc.signed_at).toLocaleString()}</p></footer> :
     doc.kind==='Agreement' && <form onSubmit={sign}><label>Full name<input className="input" value={name} required minLength={2} maxLength={160} onChange={e=>setName(e.target.value)} /></label>
       <label><input type="checkbox" checked={accept} onChange={e=>setAccept(e.target.checked)} /> {consent}</label><button className="btn btn--accent" disabled={busy || !accept || name.trim().length<2}>Sign agreement</button></form>}
    {doc.kind==='Invoice' && doc.payment_url && <a className="btn" rel="noreferrer" href={doc.payment_url}>Pay with Stripe</a>}
    <button className="btn" onClick={()=>window.print()}>Print or save PDF</button></>}</article></main>;
}
