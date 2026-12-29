import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';

export function StudioComputer({ project }) {
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  async function change(connect) {
    setBusy(true); setMessage('');
    try {
      if (!connect) {
        const {error}=await supabase.from('studio_devices').delete().eq('project_id',project.id);
        if(error) throw error;
        setMessage('Computer disconnected.');
        return;
      }
      const key=Array.from(crypto.getRandomValues(new Uint8Array(32)), b=>b.toString(16).padStart(2,'0')).join('');
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
      const key_hash=Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('');
      const {error}=await supabase.from('studio_devices').upsert({project_id:project.id,key_hash,last_seen:null});
      if(error) throw error;
      const config={origin:import.meta.env.VITE_SUPABASE_URL,anon:import.meta.env.VITE_SUPABASE_ANON_KEY,channel:project.id,key};
      const url=URL.createObjectURL(new Blob([JSON.stringify(config)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='velvet-studio-pairing.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setMessage('Pairing file downloaded. Keep it on the render computer.');
    } catch {setMessage('Computer settings could not be saved. Try again.');} finally {setBusy(false);}
  }
  return <details className="vx-sheet"><summary>Render computer for {project.name}</summary>
    <p>Pairing replaces this venture’s previous computer. Rendered videos stay in the output folder you choose.</p>
    <div className="vx-bar"><button className="btn" disabled={busy} onClick={()=>change(true)}>Download pairing file</button>
    <a className="btn" href="/desktop/studio-worker.mjs" download>Download worker</a>
    <button className="btn" disabled={busy} onClick={()=>change(false)}>Disconnect computer</button></div>
    <p>With Node.js and FFmpeg installed, run <code>node studio-worker.mjs velvet-studio-pairing.json "output folder"</code> on the paired computer. Add <code>--claude</code> or <code>--codex</code> to draft ideas or revise scripts using your signed-in plan.</p>
    {message && <p role="status">{message}</p>}</details>;
}

export function RenderControls({ video, canQueue, onQueued }) {
  const [job,setJob] = useState(null);
  const [pending,setPending] = useState(false);
  const [error,setError] = useState('');
  const [preview,setPreview] = useState('');
  useEffect(()=>{
    let active=true;
    let timer;
    async function refresh() {
      const {data,error}=await supabase.from('studio_render_jobs').select('status,error').eq('video_id',video.id).maybeSingle();
      if(!active) return;
      if(error) setError('Render status could not be loaded.');
      else setJob(data);
      if(!error && ['waiting','rendering'].includes(data?.status)) timer=setTimeout(refresh,5000);
    }
    refresh().catch(()=>{if(active)setError('Render status could not be loaded.');});
    return ()=>{active=false;clearTimeout(timer);};
  },[video.id,pending]);
  async function queue() {
    setPending(true);setError('');
    try {
      const {error}=await supabase.rpc('queue_studio_render',{video:video.id});
      if(error) throw error;
      setPreview('');onQueued?.();
    } catch(e) {setError(e.message);} finally {setPending(false);}
  }
  async function watch() {
    setError('');
    const {data,error}=await supabase.from('studio_render_jobs').select('preview').eq('video_id',video.id).single();
    if(error || !data?.preview) {setError('Preview unavailable. Reload the production details.');return;}
    setPreview('data:video/mp4;base64,'+data.preview);
  }
  return <section><div className="vx-bar">
    {canQueue && <button className="btn" type="button" disabled={pending || ['waiting','rendering'].includes(job?.status)} onClick={queue}>{video.script?.trim() && !video.feedback ? 'Render saved script' : 'Draft and render'}</button>}
    {job && <span role="status">{job.error || 'Render status · '+job.status}</span>}
    {job?.status==='review' && <button className="btn" type="button" onClick={watch}>Watch rendered preview</button>}</div>
    {preview && <video controls playsInline src={preview} style={{maxWidth:'100%',maxHeight:'50vh'}} />}
    {error && <p role="alert">{error}</p>}</section>;
}
