import {useRef,useState} from 'react';
import {useAuth} from './AuthProvider.jsx';
import {useToast} from './Toaster.jsx';
import {readProductionSchedule,channelSchedule} from '../lib/productionSchedule.js';
import {dayKey} from '../lib/helpers.js';
import {channelDefaults} from '../lib/projectKinds.js';

export default function StudioSchedule({projects}) {
  const {settings,updateUiPreferences}=useAuth();
  const input=useRef();
  const toast=useToast();
  const [busy,setBusy]=useState(false);
  const saved=settings?.ui_preferences?.factorySchedule || {};
  const channels=projects.filter(p=>p.kind==='channel');
  async function read(file) {
    if(!file)return;
    setBusy(true);
    try {
      if(file.size>8000000) throw new Error('Choose a schedule smaller than 8 MB.');
      const rows=readProductionSchedule(JSON.parse(await file.text()));
      const byChannel=Object.fromEntries(channels.map(p=>[p.id,channelSchedule(rows,channelDefaults({name:p.name,...p.channel}).slug,dayKey(new Date()))]));
      await updateUiPreferences('factorySchedule',{byChannel,updated:new Date().toISOString()});
      toast('Schedule read');
    } catch(e){toast({tone:'error',message:e.message});}finally{setBusy(false);if(input.current)input.current.value='';}
  }
  return <>
    <button className="btn btn--ghost" disabled={busy || !channels.length} onClick={()=>input.current.click()} title={saved.updated ? 'Last read '+new Date(saved.updated).toLocaleString() : 'Choose schedule.json from the Publishing Agent folder'}><i className="ti ti-file-import" aria-hidden="true" />{busy ? 'Reading…' : 'Read schedule file'}</button>
    <input ref={input} hidden type="file" accept=".json,application/json" onChange={e=>read(e.target.files[0])} />
  </>;
}
