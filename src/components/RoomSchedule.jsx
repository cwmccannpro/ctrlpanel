import { useState } from 'react';
import { formatRoomTime, ROOM_DAYS, ROOM_PRESETS, ROOM_SCHEDULE_LIMIT, ROOM_TIME_ZONES, roomActionName, validateRoomSchedule } from '../lib/roomSchedule.js';

const actions = {
  preset: 'Run preset', on: 'Turn on', off: 'Turn off', brightness: 'Set brightness', color: 'Set color', white: 'Set white temperature',
};

function newAction(kind) {
  if (kind === 'preset') return { kind, preset: 'relax' };
  if (kind === 'color') return { kind, color: '#ffbf80', brightness: 40 };
  if (kind === 'white') return { kind, temperature: 2700, brightness: 40 };
  if (kind === 'brightness') return { kind, brightness: 40 };
  return { kind };
}

function RuleEditor({ rule, devices, setRule, remove, close }) {
  const update = fields => setRule({ ...rule, ...fields });
  const action = rule.action;
  const setAction = fields => update({ action: { ...action, ...fields } });
  const all = rule.targets.includes('all');
  const selected = all ? devices : devices.filter(device => rule.targets.includes(device.id));
  const whiteAvailable = selected.length > 0 && selected.every(device => device.cct);

  function chooseTarget(target) {
    if (target === 'all') update({ targets: all ? [] : ['all'] });
    else if (all) update({ targets: [target] });
    else update({ targets: rule.targets.includes(target) ? rule.targets.filter(id => id !== target) : [...rule.targets, target] });
  }

  return <div className="room-rule-editor" id={`room-rule-editor-${rule.id}`}>
    <div className="room-rule-editor-grid">
      <label>Time<input className="input" type="time" value={rule.time} onInput={event => update({ time: event.currentTarget.value })} /></label>
      <fieldset className="room-rule-days">
        <legend>Repeat on</legend>
        <div className="room-day-buttons">{ROOM_DAYS.map(day => <button key={day.id} type="button" className="btn" aria-pressed={rule.days.includes(day.id)}
          onClick={() => update({ days: rule.days.includes(day.id) ? rule.days.filter(id => id !== day.id) : [...rule.days, day.id] })}>{day.name}</button>)}</div>
      </fieldset>
      <fieldset className="room-rule-targets">
        <legend>Lights</legend>
        <div className="room-target-options">
          <label><input type="checkbox" checked={all} onChange={() => chooseTarget('all')} /> Whole room</label>
          {devices.map(device => <label key={device.id}><input type="checkbox" checked={rule.targets.includes(device.id)}
            onChange={() => chooseTarget(device.id)} /> {device.name}</label>)}
        </div>
      </fieldset>
      <label>Action<select className="input" value={action.kind} onChange={event => update({ action: newAction(event.target.value) })}>
        {Object.entries(actions).map(([id, name]) => <option key={id} value={id} disabled={id === 'white' && !whiteAvailable}>{name}</option>)}
      </select></label>
      {action.kind === 'preset' && <label>Preset<select className="input" value={action.preset} onChange={event => setAction({ preset: event.target.value })}>
        {ROOM_PRESETS.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
      </select></label>}
      {action.brightness != null && <label>Brightness (%)<input className="input" type="number" min="1" max="100" step="1" value={action.brightness || ''}
        onChange={event => setAction({ brightness: Number(event.target.value) })} /></label>}
      {action.kind === 'color' && <label>Color<input className="input room-schedule-color" type="color" value={action.color}
        onChange={event => setAction({ color: event.target.value })} /></label>}
      {action.kind === 'white' && <label>White temperature (K)<input className="input" type="number" min="2700" max="6500" step="100"
        value={action.temperature || ''} onChange={event => setAction({ temperature: Number(event.target.value) })} /></label>}
    </div>
    {action.kind === 'white' && !whiteAvailable && <p className="room-failure">Choose only lights that support white temperature.</p>}
    <div className="room-rule-editor-actions">
      <button type="button" className="btn" onClick={remove}><i className="ti ti-trash" aria-hidden="true" /> Remove rule</button>
      <button type="button" className="btn" onClick={close}>Done editing</button>
    </div>
  </div>;
}

function daysLabel(days) {
  if (days.length === 7) return 'Every day';
  if (days.length === 5 && days.every(day => day >= 1 && day <= 5)) return 'Weekdays';
  if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends';
  return ROOM_DAYS.filter(day => days.includes(day.id)).map(day => day.name).join(', ') || 'Choose days';
}

export default function RoomSchedule({ schedule, devices, next, save, refresh, online }) {
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  if (!schedule) return <p className="room-notice">The Room Control database update is needed to edit the schedule.</p>;

  const values = draft ?? { ...schedule, rules: [...schedule.rules].sort((a, b) => a.time.localeCompare(b.time)) };
  const conflict = draft && draft.revision !== schedule.revision;
  const rules = values.rules;
  const setValues = fields => {
    setDraft(current => ({ ...(current ?? values), ...fields }));
    setMessage('');
    setError('');
  };
  const update = updated => setValues({ rules: values.rules.map(rule => rule.id === updated.id ? updated : rule) });
  const reset = () => { setDraft(null); setEditing(null); setMessage(''); setError(''); };
  function add() {
    const rule = { id: crypto.randomUUID(), enabled: true, time: '18:00', days: [0, 1, 2, 3, 4, 5, 6], targets: ['all'], action: newAction('preset') };
    setValues({ rules: [...values.rules, rule] });
    setEditing(rule.id);
  }
  async function commit() {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await save(validateRoomSchedule(values, devices));
      reset();
      setMessage('Schedule saved');
    } catch (failure) {
      setError(failure.message);
      if (failure.status === 409) refresh();
    } finally { setSaving(false); }
  }
  return <div className="room-schedule">
    <div className="room-schedule-head">
      <div><h2>Schedule</h2><p>{online ? 'Runs through the Windows desktop bridge.' : 'The desktop must be online at the scheduled time.'}</p></div>
      <div className="room-schedule-actions">
        <button className="btn" type="button" onClick={add} disabled={saving || rules.length >= ROOM_SCHEDULE_LIMIT}><i className="ti ti-plus" aria-hidden="true" /> Add rule</button>
        <button className="btn btn--accent" type="button" onClick={commit} disabled={!draft || saving || Boolean(conflict)}>{saving ? 'Saving…' : 'Save schedule'}</button>
      </div>
    </div>
    <fieldset className="room-schedule-fields" disabled={saving}>
      <legend className="sr-only">Schedule settings and rules</legend>
      <div className="room-schedule-settings">
        <label className="room-schedule-enabled"><input type="checkbox" checked={values.enabled}
          onChange={event => setValues({ enabled: event.target.checked })} /> Schedule enabled</label>
        <label className="room-schedule-zone">Time zone<select className="input" value={values.timeZone} onChange={event => setValues({ timeZone: event.target.value })}>
          {Object.entries(ROOM_TIME_ZONES).map(([zone, name]) => <option value={zone} key={zone}>{name}</option>)}
        </select></label>
        {draft && <button type="button" className="btn" onClick={reset}>{conflict ? 'Discard edits and reload' : 'Discard edits'}</button>}
      </div>
      {conflict && <p className="room-notice" role="alert">The schedule changed elsewhere. Discard these edits to load the latest version.</p>}
      {error && !conflict && <p className="room-notice room-failure" role="alert">{error}</p>}
      {message && <p className="room-save-message" role="status">{message}</p>}
      {!rules.length && <p className="room-notice">No rules yet. Add a rule to schedule a light change.</p>}
      <ul className="room-rule-list">{rules.map(rule => {
        const names = rule.targets.includes('all') ? 'Whole room' : rule.targets.map(id => devices.find(device => device.id === id)?.name || id).join(', ');
        const open = editing === rule.id;
        return <li key={rule.id}>
          <div className="room-rule-row">
            <div className="room-rule-time"><strong>{rule.time ? formatRoomTime(rule.time) : 'Set time'}</strong><small>{daysLabel(rule.days)}</small></div>
            <div className="room-rule-summary"><strong>{roomActionName(rule.action)}</strong><small>{names || 'Choose lights'}</small></div>
            {!draft && next?.rule.id === rule.id && <span className="room-rule-next">Next</span>}
            <label className="room-rule-enabled"><input type="checkbox" checked={rule.enabled} onChange={event => update({ ...rule, enabled: event.target.checked })}
              aria-label={`Enable ${roomActionName(rule.action)} at ${rule.time || 'this time'}`} /> <span>{rule.enabled ? 'Enabled' : 'Paused'}</span></label>
            <button type="button" className="btn" aria-label={`${open ? 'Close' : 'Edit'} ${roomActionName(rule.action)} at ${rule.time || 'this time'}`}
              aria-expanded={open} aria-controls={open ? `room-rule-editor-${rule.id}` : undefined} onClick={() => setEditing(open ? null : rule.id)}>{open ? 'Close' : 'Edit'}</button>
          </div>
          {open && <RuleEditor rule={rule} devices={devices} setRule={update} close={() => setEditing(null)} remove={() => {
            setValues({ rules: values.rules.filter(item => item.id !== rule.id) });
            setEditing(null);
          }} />}
        </li>;
      })}</ul>
    </fieldset>
  </div>;
}
