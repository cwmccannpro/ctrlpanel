import { useState } from 'react';
import RoomLightControls from '../components/RoomLightControls.jsx';
import RoomBridgeSetup from '../components/RoomBridgeSetup.jsx';
import RoomSchedule from '../components/RoomSchedule.jsx';
import RoomCamera from '../components/RoomCamera.jsx';
import { MOBILE_QUERY, useMediaQuery } from '../lib/useMediaQuery.js';
import { useRoomControl } from '../lib/useRoomControl.js';
import { formatRoomTime, nextRoomRule, ROOM_PRESETS, roomActionName } from '../lib/roomSchedule.js';
import '../styles/room.css';

const statusLabels = { queued: 'Queued', sending: 'Sending', sent: 'Sent over Bluetooth', partial: 'Partially sent', failed: 'Failed', expired: 'Expired', cancelled: 'Cancelled' };

function RoomActivity({ commands = [], devices }) {
  const names = Object.fromEntries(devices.map(device => [device.id, device.name]));
  return <details className="room-activity room-disclosure">
    <summary>Recent activity</summary>
    {!commands.length ? <p>No changes sent yet.</p> : <ul>{commands.map(command => <li key={command.id}>
      <div>
        <strong>{command.targets.map(id => names[id] || id).join(', ')}</strong>
        <span>{Object.entries(command.patch).map(([key, value]) => {
          const setting = key === 'temperature' ? 'White' : key[0].toUpperCase() + key.slice(1);
          if (typeof value === 'boolean') return value ? 'Power on' : 'Power off';
          return `${setting} ${value}${key === 'brightness' ? '%' : key === 'temperature' ? ' K' : ''}`;
        }).join(' · ')}</span>
        {command.results?.filter(result => !result.ok).map(result => <span className="room-failure" key={result.id}>
          {names[result.id] || result.id} · {result.error || 'Bluetooth send failed.'}
        </span>)}
      </div>
      <div className="room-receipt"><span>{statusLabels[command.status]}</span>
        <time dateTime={command.created_at}>{new Date(command.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
      </div>
    </li>)}</ul>}
  </details>;
}

export default function RoomControl() {
  const room = useRoomControl();
  const mobile = useMediaQuery(MOBILE_QUERY);
  const [view, setView] = useState('controls');
  const [selection, setSelection] = useState(null);
  const devices = room.controller?.devices || [];
  const selected = selection === 'all' || devices.some(device => device.id === selection) ? selection : mobile ? null : 'all';
  const selectLight = id => setSelection(mobile && id === selected ? null : id);
  const next = nextRoomRule(room.schedule, room.now);
  const nextDay = next && (next.isToday ? 'Today' : next.isTomorrow ? 'Tomorrow' :
    new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: room.schedule.timeZone }).format(next.at));
  return <div className="room-page">
    <header className="room-page-head">
      <h1 className="page-title">Room Control</h1>
      <div className="room-header-actions">
        <div className="room-connection" role="status"><span className={`room-dot ${room.online ? 'is-online' : ''}`} aria-hidden="true" />
          {room.loading ? 'Checking desktop…' : room.online ? 'Desktop connected' : 'Desktop unavailable'}
        </div>
        {devices.length > 0 && <div className="room-power-actions">
          <button className="btn" type="button" disabled={!room.online} onClick={() => room.send('all', { power: true })}>All on</button>
          <button className="btn" type="button" disabled={!room.online} onClick={() => room.send('all', { power: false })}>All off</button>
        </div>}
      </div>
    </header>
    {room.error && <div className="room-notice" role="alert"><span>{room.error}</span><button className="btn" onClick={room.refresh}>Retry</button></div>}
    {room.loading ? <p role="status">Loading your room…</p> : room.controller ? <>
      <nav className="room-views" aria-label="Room views">
        <div className="room-view-buttons">
          <button type="button" aria-current={view === 'controls' ? 'page' : undefined} onClick={() => setView('controls')}>Controls</button>
          <button type="button" aria-current={view === 'schedule' ? 'page' : undefined} onClick={() => setView('schedule')}>Schedule</button>
          <button type="button" aria-current={view === 'camera' ? 'page' : undefined} onClick={() => setView('camera')}>Camera</button>
        </div>
        {next && view === 'controls' ? <button type="button" className="room-next" onClick={() => setView('schedule')}>
          <i className="ti ti-calendar" aria-hidden="true" /><span>Next · {nextDay} {formatRoomTime(next.rule.time)} · {roomActionName(next.rule.action)}</span>
        </button> : !next && room.schedule && <span className="room-next">{room.schedule.enabled ? 'No upcoming rules' : 'Schedule paused'}</span>}
      </nav>
      {!room.online && !room.error && <p className="room-notice" role="status">Wake the Windows desktop and start the room bridge to send light changes.</p>}
      {room.sendError && <p className="room-notice room-failure" role="alert">{room.sendError}</p>}
      <div hidden={view !== 'controls'}>
        {devices.length > 0 ? <>
          <section className="room-presets" aria-labelledby="room-presets-title">
            <h2 id="room-presets-title">Presets</h2>
            <div className="room-preset-buttons">
              {ROOM_PRESETS.map(preset => <button key={preset.id} type="button" className="btn room-preset" disabled={!room.online} onClick={() => room.applyPreset(preset.id)}>
                <span className="room-swatch" style={{ backgroundColor: preset.color }} aria-hidden="true">
                  {!preset.color && <i className="ti ti-moon" aria-hidden="true" />}
                </span>
                {preset.name}
              </button>)}
            </div>
          </section>
          <RoomLightControls room={room} devices={devices} mobile={mobile} selected={selected} onSelect={selectLight} />
          <p className="room-state-note">Light values reflect the last successful Bluetooth send. With motherboard sync enabled, tower LEDs turn red when any light is marked on and go dark when all are off. Fan speeds stay unchanged.</p>
        </> : <p className="room-notice">No lights are configured for this desktop.</p>}
        <RoomActivity commands={room.commands} devices={devices} />
      </div>
      <div hidden={view !== 'schedule'}>
        <RoomSchedule schedule={room.schedule} devices={devices} next={next} save={room.saveSchedule} refresh={room.refresh} online={room.online} />
      </div>
      {view === 'camera' && <RoomCamera online={room.online} />}
      <RoomBridgeSetup paired={room.controller.paired} refresh={room.refresh} />
    </> : null}
  </div>;
}
