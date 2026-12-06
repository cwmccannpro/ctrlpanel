import { Fragment, useEffect, useRef, useState } from 'react';

const colors = [
  ['White', '#ffffff'], ['Amber', '#ffbf80'], ['Red', '#ff0000'], ['Purple', '#a020ff'], ['Blue', '#32aeff'],
];
const icons = { headboard: 'ti-bed', sunset: 'ti-sunset', bar: 'ti-line' };
const pendingStatus = new Set(['queued', 'sending']);
const failedStatus = new Set(['failed', 'partial', 'expired', 'cancelled']);

function LiveRange({ label, value, min = 1, max = 100, step = 1, unit = '%', disabled, onCommit }) {
  const [draft, setDraft] = useState(null);
  const latest = useRef(null);
  const pointer = useRef(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  function finish(commit = true) {
    clearTimeout(timer.current);
    const next = latest.current;
    latest.current = null;
    pointer.current = null;
    setDraft(null);
    if (commit && !disabled && next !== null && next !== value) onCommit(next);
  }

  const displayed = draft ?? value;
  const position = displayed ?? Math.round((min + max) / (2 * step)) * step;
  return <div className="room-range">
    <input type="range" aria-label={label} aria-valuetext={displayed == null ? 'Unknown' : `${displayed}${unit}`}
      min={min} max={max} step={step} disabled={disabled} value={position}
      style={{ '--room-range-fill': displayed == null ? '0%' : `${100 * (position - min) / (max - min)}%` }}
      onPointerDown={event => {
        if (event.button !== 0) return;
        clearTimeout(timer.current);
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerUp={event => { if (pointer.current === event.pointerId) finish(); }}
      onLostPointerCapture={event => { if (pointer.current === event.pointerId) finish(false); }}
      onPointerCancel={() => finish(false)}
      onBlur={() => { if (pointer.current === null) finish(); }}
      onChange={event => {
        const next = Number(event.target.value);
        setDraft(next);
        latest.current = next;
        if (pointer.current === null) {
          clearTimeout(timer.current);
          timer.current = setTimeout(finish, 180);
        }
      }} />
    <output aria-hidden="true">{displayed == null ? '—' : `${displayed.toLocaleString()}${unit}`}</output>
  </div>;
}

function LiveColor({ name, value, disabled, onCommit }) {
  const input = useRef(null);
  useEffect(() => {
    const element = input.current;
    const commit = () => { if (element.value !== value) onCommit(element.value); };
    // Native change fires when the chooser commits, after its preview input events.
    element.addEventListener('change', commit);
    return () => element.removeEventListener('change', commit);
  }, [onCommit, value]);
  return <>
    <label className="room-color-picker">
      <input key={value} ref={input} type="color" defaultValue={value || '#ffbf80'} aria-label={`${name} color`} disabled={disabled} />
      <span>{value?.toUpperCase() || 'Choose color'}</span>
    </label>
    <div className="room-swatches" aria-label="Quick colors">
      {colors.map(([label, color]) => <button className="btn" type="button" key={color} disabled={disabled} onClick={() => onCommit(color)}>
        <span className="room-swatch" style={{ backgroundColor: color }} aria-hidden="true" />{label}
      </button>)}
    </div>
  </>;
}

function detailStatus(id, state, room) {
  const affects = command => id === 'all' || command.targets.includes(id);
  if (room.pending.some(job => id === 'all' || job.target === 'all' || job.target === id) ||
      room.commands?.some(command => pendingStatus.has(command.status) && affects(command))) return { text: 'Sending…' };
  const latest = room.commands?.find(affects);
  if (failedStatus.has(latest?.status) && (id === 'all' || !latest.results?.length || latest.results.some(result => result.id === id && !result.ok))) {
    const reason = latest.results?.find(result => result.id === id && !result.ok)?.error;
    return { text: reason || (latest.status === 'partial' ? 'Some lights could not be reached.' :
      latest.status === 'expired' ? 'Delivery expired.' : latest.status === 'cancelled' ? 'Send cancelled.' : 'Bluetooth send failed.'), failed: true };
  }
  if (state.sent_at) return { text: `Last sent at ${new Date(state.sent_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` };
  return { text: id === 'all' ? 'Controls for all enrolled lights' : 'No settings sent yet' };
}

function pendingState(id, state, pending, cct) {
  for (const job of pending) {
    if (!job.patch || (job.target !== 'all' && job.target !== id) || (!cct && 'temperature' in job.patch)) continue;
    state = { ...state, ...job.patch };
  }
  return state;
}

function LightDetail({ room, id, name, whiteCount, state, status, count }) {
  const send = (field, value) => room.send(id, { [field]: value });
  return <aside className="room-detail" id="room-light-detail" aria-labelledby="room-detail-title">
    <h2 id="room-detail-title">{name}</h2>
    <p className={status.failed ? 'room-failure' : undefined} role="status">{status.text}</p>
    <div className="room-detail-fields">
      {id === 'all' && <div className="room-detail-field">
        <h3>Brightness</h3>
        <LiveRange label="Whole room brightness" value={state.brightness} disabled={!room.online} onCommit={value => send('brightness', value)} />
      </div>}
      <div className="room-detail-field">
        <h3>Color</h3>
        <LiveColor name={name} value={state.color} disabled={!room.online} onCommit={value => send('color', value)} />
      </div>
      {whiteCount > 0 && <div className="room-detail-field">
        <h3>White temperature</h3>
        {id === 'all' && whiteCount !== count && <p>{whiteCount} white-capable {whiteCount === 1 ? 'light' : 'lights'}</p>}
        <LiveRange label={`${name} white temperature`} value={state.temperature} min={2700} max={6500} step={100} unit=" K"
          disabled={!room.online} onCommit={value => send('temperature', value)} />
      </div>}
    </div>
  </aside>;
}

export default function RoomLightControls({ room, devices, mobile, selected, onSelect }) {
  const lastSent = room.controller.last_sent || {};
  const whiteDevices = devices.filter(device => device.cct);
  const common = (list, field) => {
    const value = lastSent[list[0]?.id]?.[field];
    return list.every(device => lastSent[device.id]?.[field] === value) ? value : undefined;
  };
  const whole = pendingState('all', { brightness: common(devices, 'brightness'), color: common(devices, 'color'),
    temperature: common(whiteDevices, 'temperature') }, room.pending, whiteDevices.length > 0);
  return <section className="room-workspace" aria-labelledby="room-lights-title" style={{ '--room-light-rows': devices.length + 2 }}>
    <h2 id="room-lights-title">Lights</h2>
    <div className={`room-light-row room-whole-row ${selected === 'all' ? 'is-selected' : ''}`}>
      <button type="button" className="room-light-select" aria-pressed={mobile ? undefined : selected === 'all'}
        aria-expanded={mobile ? selected === 'all' : undefined} aria-controls={selected === 'all' ? 'room-light-detail' : undefined} onClick={() => onSelect('all')}>
        <i className="ti ti-home" aria-hidden="true" /><span>Whole room</span><i className="ti ti-chevron-right" aria-hidden="true" />
      </button>
    </div>
    {selected === 'all' && <LightDetail key="all" room={room} id="all" name="Whole room" whiteCount={whiteDevices.length}
      state={whole} status={detailStatus('all', whole, room)} count={devices.length} />}
    {devices.map(device => {
      const last = lastSent[device.id] || {};
      const state = pendingState(device.id, last, room.pending, device.cct);
      const status = detailStatus(device.id, last, room);
      const isSelected = selected === device.id;
      return <Fragment key={device.id}>
        <div className={`room-light-row ${isSelected ? 'is-selected' : ''}`}>
          <button type="button" className="room-light-select" aria-pressed={mobile ? undefined : isSelected}
            aria-expanded={mobile ? isSelected : undefined} aria-controls={isSelected ? 'room-light-detail' : undefined} onClick={() => onSelect(device.id)}>
            <i className={`ti ${icons[device.id] || (device.cct ? 'ti-bulb' : 'ti-lamp')}`} aria-hidden="true" />
            <span>{device.name}{status.failed && <small className="room-failure">{status.text}</small>}
              {!status.failed && status.text === 'Sending…' && <small>{status.text}</small>}
              {!status.failed && status.text !== 'Sending…' && state.power == null && <small>Power unknown</small>}
            </span>
          </button>
          <LiveRange label={`${device.name} brightness`} value={state.brightness} disabled={!room.online}
            onCommit={value => room.send(device.id, { brightness: value })} />
          <button className={`room-switch ${state.power === true ? 'is-on' : ''}`} type="button" disabled={!room.online}
            aria-label={state.power == null ? `Turn on ${device.name}` : `${device.name} power`} role={state.power == null ? undefined : 'switch'}
            aria-checked={state.power ?? undefined} title={last.power == null ? 'Last sent power is unknown' : `Last sent: ${last.power ? 'on' : 'off'}`}
            onClick={() => room.send(device.id, { power: state.power !== true })}><span aria-hidden="true" /></button>
        </div>
        {isSelected && <LightDetail room={room} id={device.id} name={device.name} whiteCount={device.cct ? 1 : 0}
          state={state} status={status} count={1} />}
      </Fragment>;
    })}
  </section>;
}
