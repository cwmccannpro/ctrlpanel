import { useEffect, useMemo, useRef, useState } from 'react';
import { prospectFit } from '../../lib/prospectFit.js';
import ProspectResearch from './ProspectResearch.jsx';
import { useAuth } from '../AuthProvider.jsx';
import { supabase } from '../../lib/supabase.js';
import { normalize, placeFilter, prospectCsv, prospectContact } from '../../lib/prospects.js';
import { businessApi } from '../../lib/businessStore.js';
import { notifyDataChanged } from '../../lib/useData.js';

function searchSignature({ location, keyword, radius, filter, sort, criteria = {}, minimum = 0 }) {
  return JSON.stringify([
    location.lat, location.lon, normalize(keyword), radius, filter, sort, minimum,
    criteria.site || '', Boolean(criteria.phone), Boolean(criteria.email), Boolean(criteria.researched),
  ]);
}

export default function LeadFinder({ business, contacts, offer }) {
  const {settings,updateUiPreferences} = useAuth();
  const key = 'leadSearch-'+business.id;
  const saved = Object.entries(settings?.ui_preferences?.[key] || {}).filter(([,v])=>v?.location);
  const [inspecting,setInspecting] = useState(null);
  const [cities,setCities] = useState([]);
  const [area,setArea] = useState('');
  const [location,setLocation] = useState(null);
  const [keyword,setKeyword] = useState('');
  const [radius,setRadius] = useState(5);
  const [filter,setFilter] = useState('');
  const [criteria,setCriteria] = useState({});
  const [minimum,setMinimum] = useState(0);
  const [listName,setListName] = useState('');
  const lists = settings?.ui_preferences?.['shortlists-'+business.id] || {};
  const [sort,setSort] = useState('distance');
  const [rows,setRows] = useState([]);
  const [picked,setPicked] = useState([]);
  const [busy,setBusy] = useState(false);
  const [saving,setSaving] = useState(false);
  const [status,setStatus] = useState('');
  const [error,setError] = useState('');
  const [page,setPage] = useState(0);
  const worker = useRef();
  useEffect(() => {
    const controller = new AbortController();
    fetch('/venture-cities.json',{signal:controller.signal}).then(r=>r.json()).then(setCities).catch(e=>{if (!controller.signal.aborted) setError('City names could not load. Enter latitude, longitude instead.');});
    return () => {controller.abort();worker.current?.terminate();};
  }, []);
  const suggestions = useMemo(()=>{
    const q=normalize(area);
    if(location || q.length<2) return [];
    return cities.filter(c => normalize(c.slice(0,3).join(', ')).startsWith(q)).slice(0,8);
  },[cities,area,location]);
  const coords = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(area);
  const center = location || (coords ? {lat:Number(coords[1]),lon:Number(coords[2]),label:area} : null);
  const filtered = useMemo(()=>rows.filter(placeFilter(contacts)).filter(p => !filter || (filter === 'no-site' ? !p.website : Boolean(p[filter])))
    .filter(p=>!minimum || (prospectFit(p,criteria).score ?? 0)>=minimum)
    .sort((a,b) => sort==='fit' ? (prospectFit(b,criteria).score || 0)-(prospectFit(a,criteria).score || 0) || a.distance-b.distance : sort==='name' ? a.name.localeCompare(b.name) : a.distance-b.distance),[rows,contacts,filter,sort,criteria,minimum]);
  const index = Math.min(page,Math.max(0,Math.ceil(filtered.length/25)-1));
  const shown = filtered.slice(index*25,index*25+25);
  const selected = filtered.filter(p=>picked.includes(p.id));
  const query = {location:center,keyword:keyword.trim(),radius,filter,sort,criteria,minimum};
  function stop() {worker.current?.terminate();worker.current=null;setBusy(false);}
  function search(e) {
    e.preventDefault(); if (!center || !keyword.trim()) return;
    stop();setRows([]);setPicked([]);setPage(0);setError('');setBusy(true);setStatus('Opening Overture places…');
    const thread = new Worker(new URL('../../lib/leadSearch.worker.js',import.meta.url),{type:'module'});
    worker.current=thread;
    thread.onmessage=({data})=>{
      if(data.error){setError(data.error);stop();return;}
      if(data.done){stop();return;}
      setRows(prev=>prev.concat(data.matches));setStatus(data.limited ? 'Result limit reached. Narrow the location or business type.' :
        'Searched '+data.checked+' of '+data.total+' map tiles · '+data.release);
    };
    thread.onerror=()=>{setError('Search interrupted. Try a smaller area.');stop();};
    thread.postMessage({...center,keyword:keyword.trim(),radius});
  }
  async function saveSearch() {
    setSaving(true);setError('');
    try {
      const signature = searchSignature(query);
      const previous = saved.find(([, search]) => searchSignature(search) === signature);
      const id = previous?.[0] || crypto.randomUUID();
      await updateUiPreferences(key, { [id]: query });
      setStatus('Search saved.');
    }
    catch {setError('Could not save search.');} finally {setSaving(false);}
  }
  async function saveList() {
    if (!selected.length || !listName.trim()) return;
    setSaving(true);setError('');
    try {
      await updateUiPreferences('shortlists-'+business.id,{[crypto.randomUUID()]:{name:listName.trim(),places:selected,created:new Date().toISOString()}});
      setStatus('Shortlist saved.');setListName('');
    } catch {setError('Could not save shortlist.');} finally {setSaving(false);}
  }
  async function add() {
    if (!selected.length || saving) return;
    setSaving(true);setError('');
    try {
      const {data,error} = await supabase.rpc('import_place_leads',{target_business:business.id,places:selected.map(prospectContact)});
      if(error || !Number.isInteger(data)) throw new Error('Could not import these leads. Your selection is still here.');
      notifyDataChanged('business_contacts');setPicked([]);setStatus(data+' new leads added to the pipeline.');
    } catch(e) {setError(e.message);} finally{setSaving(false);}
  }
  async function enrichSelected() {
    const candidates = selected.filter(p=>p.website && !p.directory).slice(0,25);
    setSaving(true);setError('');
    const domains=new Map();
    let completed=0;
    try {
      for(const place of candidates) {
        const domain=new URL(place.website).hostname.toLowerCase().replace(/^www\./,'');
        if(!domains.has(domain)) domains.set(domain,await businessApi.enrich(business.id,place.website));
        const directory=domains.get(domain);
        setRows(items=>items.map(p=>p.id===place.id ? {...p,directory} : p));
        completed++;
      }
    } catch(e) {setError(e.message);}
    finally {setStatus(completed+' company records checked. Open a record to choose a contact.');setSaving(false);}
  }
  function exportCsv() {
    const url=URL.createObjectURL(new Blob([prospectCsv(selected.length ? selected : filtered)],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='velvet-ox-prospects.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="vx-sheet"><h2>Lead finder</h2>
    {!!saved.length && <label>Saved searches <select className="select" value="" onChange={e=>{const s=saved.find(([id])=>id===e.target.value)?.[1];if(!s)return;stop();setLocation(s.location);setArea(s.location.label);setRadius(s.radius);setKeyword(s.keyword);setFilter(s.filter);setSort(s.sort);setCriteria(s.criteria || {});setMinimum(s.minimum || 0);setRows([]);setPicked([]);setStatus('');}}><option value="">Choose search</option>{saved.map(([id,s])=><option key={id} value={id}>{s.keyword} · {s.location.label} · {s.radius} mi</option>)}</select></label>}
    {Object.keys(lists).length>0 && <label>Shortlists <select className="select" aria-label="Open shortlist" value="" onChange={e=>{const selectedList=lists[e.target.value];if(!selectedList)return;stop();setRows(selectedList.places);setPicked([]);setFilter('');setMinimum(0);setPage(0);setStatus(selectedList.name);}}><option value="">Choose list</option>{Object.entries(lists).filter(([,v])=>v?.places).map(([id,l])=><option key={id} value={id}>{l.name} · {l.places.length}</option>)}</select></label>}
    <form className="vx-page" onSubmit={search}><div className="vx-bar">
      <label className="field">Business type<input required className="input" maxLength={80} placeholder="Roofing" value={keyword} onChange={e=>setKeyword(e.target.value)} /></label>
      <label className="field">City or coordinates<input required className="input" placeholder="City, region or latitude, longitude" value={area} onChange={e=>{setArea(e.target.value);setLocation(null);}} /></label>
      <label className="field">Radius<select aria-label="Radius" className="select" value={radius} onChange={e=>setRadius(Number(e.target.value))}>{[1,3,5,10,25].map(n=><option key={n} value={n}>{n} miles</option>)}</select></label></div>
      {!!suggestions.length && <div className="vx-bar">{suggestions.map(c=><button type="button" className="btn" key={c.join('|')} onClick={()=>{const label=c.slice(0,3).filter(Boolean).join(', ');setLocation({lat:c[3],lon:c[4],label});setArea(label);}}>{c.slice(0,3).filter(Boolean).join(', ')}</button>)}</div>}
      <div className="vx-bar"><button className="btn btn--accent" disabled={busy || !center || !keyword.trim()}>Find prospects</button>{busy && <button type="button" className="btn" onClick={()=>{stop();setStatus('Search stopped. Results so far are shown.');}}>Stop</button>}
      <button type="button" className="btn" disabled={!center || !keyword.trim() || saving} onClick={saveSearch}>Save search</button></div></form>
    <p><a href="https://docs.overturemaps.org/attribution/#places" target="_blank" rel="noreferrer">Overture Maps and contributors</a> · Cities adapted from <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)</p>
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    <details><summary>Ideal customer criteria</summary><div className="vx-bar">
      <select className="select" aria-label="Website fit" value={criteria.site || ''} onChange={e=>setCriteria({...criteria,site:e.target.value})}><option value="">Any website status</option><option value="present">Website listed</option><option value="missing">No website listed</option></select>
      {Object.entries({phone:'Phone available',email:'Email available',researched:'Website evidence'}).map(([k,label])=><label key={k}><input type="checkbox" checked={!!criteria[k]} onChange={e=>setCriteria({...criteria,[k]:e.target.checked})} /> {label}</label>)}
      <select className="select" aria-label="Minimum fit" value={minimum} onChange={e=>setMinimum(Number(e.target.value))}>{[0,50,75,100].map(n=><option value={n} key={n}>{n ? 'At least '+n+'% fit' : 'Any fit'}</option>)}</select></div></details>
    <div className="vx-bar"><strong>{filtered.length} prospects</strong><select className="select" aria-label="Contact availability" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}>{[['','All contacts'],['phone','Has phone'],['email','Has listed email'],['website','Has website'],['no-site','No listed website']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
    <select aria-label="Prospect order" className="select" value={sort} onChange={e=>setSort(e.target.value)}><option value="distance">Nearest first</option><option value="name">Company name</option><option value="fit">Highest fit</option></select>
    <button className="btn" disabled={!shown.length} onClick={()=>setPicked([...new Set([...picked,...shown.map(p=>p.id)])].slice(0,100))}>Select page</button>
    <button className="btn" disabled={!selected.length || saving} onClick={add}>Add {selected.length || ''} to pipeline</button>
    <button className="btn" disabled={saving || !selected.some(p=>p.website && !p.directory)} onClick={enrichSelected} title="Looks up up to 25 companies using your directory credits">Enrich up to 25 selected</button>
    <button className="btn" disabled={!filtered.length} onClick={exportCsv}>Export CSV</button></div>
    {selected.length>0 && <div className="vx-bar"><input className="input" aria-label="Shortlist name" placeholder="Name this shortlist" maxLength={60} value={listName} onChange={e=>setListName(e.target.value)} /><button className="btn" disabled={!listName.trim() || saving} onClick={saveList}>Save shortlist</button><button className="btn" onClick={()=>setPicked([])}>Clear selection</button></div>}
    {shown.map(p=><div className="vx-row" key={p.id}><input type="checkbox" aria-label={'Select '+p.name} checked={picked.includes(p.id)} disabled={saving || (!picked.includes(p.id) && picked.length>=100)} onChange={()=>setPicked(old=>old.includes(p.id)?old.filter(id=>id!==p.id):[...old,p.id])} />
      <div><strong>{p.name}</strong>{prospectFit(p,criteria).score !== null && <small title={prospectFit(p,criteria).reasons.join(', ')}> · {prospectFit(p,criteria).score}% fit</small>}<p>{[p.category,p.address,p.distance.toFixed(1)+' mi'].filter(Boolean).join(' · ')}</p><p>{[p.phone,p.email].filter(Boolean).join(' · ')}</p></div>{p.website && <button className="btn" onClick={()=>setInspecting(p)}>{p.directory ? 'View company contacts' : p.research ? 'View research' : 'Research website'}</button>}</div>)}
    {inspecting && <ProspectResearch businessId={business.id} place={inspecting} offer={offer} onClose={()=>setInspecting(null)} onSave={next=>setRows(items=>items.map(p=>p.id===next.id?next:p))} />}
    {filtered.length>25 && <div className="vx-bar"><button className="btn" disabled={!index} onClick={()=>setPage(index-1)}>Previous</button><span>Page {index+1} of {Math.ceil(filtered.length/25)}</span><button className="btn" disabled={(index+1)*25>=filtered.length} onClick={()=>setPage(index+1)}>Next</button></div>}</section>;
}
