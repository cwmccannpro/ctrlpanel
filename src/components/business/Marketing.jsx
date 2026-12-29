import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthProvider.jsx';
import { workspacePath } from '../../lib/projectRoutes.js';
import { businessDay, isOpenStage, WON } from '../../lib/business.js';
import LeadFinder from './LeadFinder.jsx';

export default function Marketing({project,business,data}) {
  const {settings,updateUiPreferences} = useAuth();
  const key = 'marketing-'+project.id;
  const prefs = settings?.ui_preferences || {};
  const current = prefs[key] || {};
  const [offer,setOffer] = useState(current.offer || '');
  const [target,setTarget] = useState(current.target || 10);
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const month = businessDay(Date.now(),business.timezone).slice(0,7);
  const leads = data.contacts.filter(c=>businessDay(Date.parse(c.created_at),business.timezone).startsWith(month));
  const playbooks = Object.entries(prefs.venturePlaybooks || {}).filter(([,p])=>p?.name);
  async function save(playbook) {
    setBusy(true);setMessage('');
    try {
      await updateUiPreferences(key,{offer:offer.trim(),target:Number(target)});
      if(playbook) await updateUiPreferences('venturePlaybooks',{[project.id]:{name:project.name,offer:offer.trim(),target:Number(target)}});
      setMessage(playbook ? 'Playbook saved.' : 'Goal saved.');
    } catch {setMessage('Could not save. Try again.');} finally{setBusy(false);}
  }
  return <div className="vx-page"><section className="vx-sheet"><h2>{leads.length} of {current.target || 10} new leads this month</h2>
    <div className="vx-bar"><Link to={workspacePath(project,'crm')}>{data.deals.filter(d=>isOpenStage(d.stage)).length} open deals</Link>
    <Link to={workspacePath(project,'crm')}>{data.deals.filter(d=>d.stage===WON).length} won</Link><Link to={'/studio?venture='+encodeURIComponent(project.id)}>Plan content</Link><Link to={workspacePath(project,'reviews')}>Reviews</Link></div>
    <details><summary>Edit offer and monthly goal</summary><form className="vx-page" onSubmit={e=>{e.preventDefault();save(false);}}>
      <label className="field">Offer<textarea className="input" maxLength={2000} value={offer} onChange={e=>setOffer(e.target.value)} /></label>
      <label className="field">Monthly lead goal<input className="input" type="number" min="1" max="100000" required value={target} onChange={e=>setTarget(e.target.value)} /></label>
      <div className="vx-bar"><button className="btn" disabled={busy}>Save goal</button><button type="button" className="btn" disabled={busy || !offer.trim() || Number(target)<1 || Number(target)>100000} onClick={()=>save(true)}>Save as playbook</button>
      {playbooks.length>0 && <select className="select" aria-label="Apply playbook" value="" onChange={e=>{const p=prefs.venturePlaybooks[e.target.value];if(p){setOffer(p.offer);setTarget(p.target);}}}><option value="">Use a playbook</option>{playbooks.map(([id,p])=><option key={id} value={id}>{p.name}</option>)}</select>}</div>
      {message && <p role="status">{message}</p>}</form></details></section>
    <LeadFinder key={business.id} business={business} contacts={data.contacts} offer={current.offer} /></div>;
}
