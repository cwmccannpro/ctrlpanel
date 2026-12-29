import { useState } from 'react';
import Card from './shared/Card.jsx';
import Modal from './shared/Modal.jsx';
import { useToast } from './Toaster.jsx';
import { useNutritionRows as useKeyRows } from '../lib/useNutritionRows.js';
import { copyNutritionText as copyText } from '../lib/nutritionClipboard.js';
import { createWidgetKey, isWidgetKey, revokeWidgetKey } from '../lib/widgetKeys.js';
import { formatDate } from '../lib/helpers.js';

const DEVICES = ['Windows', 'iPhone', 'Mac', 'Other'];

/** Settings → Widgets: a key per device, and how to put the widget on it. */
export default function WidgetSettings() {
  const toast = useToast();
  const keys = useKeyRows('api_keys', 'id,name,key_prefix,created_at,last_used_at', 'created_at');
  const [device, setDevice] = useState(() => (/iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Mac/.test(navigator.userAgent) ? 'Mac' : /Android/.test(navigator.userAgent) ? 'Other' : 'Windows'));
  const [fresh, setFresh] = useState(null);
  const [revoking, setRevoking] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const origin = window.location.origin;
  const rows = keys.rows.filter(isWidgetKey);

  const run = async (work) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await work(); } catch (e) { setError(e.message || 'That didn’t work. Try again.'); } finally { setBusy(false); }
  };
  const copy = (text, label) => run(async () => { await copyText(text); toast(`${label} copied`); });
  const create = () => run(async () => { const name = device === 'Other' ? 'Capture page' : device; setFresh({ name, key: await createWidgetKey(name) }); await keys.reload(); });
  const revoke = () => run(async () => { await revokeWidgetKey(revoking.id); setRevoking(null); toast('Key revoked'); await keys.reload(); });
  const copyIphone = () => run(async () => {
    const res = await fetch('/widgets/iphone.js', { cache: 'no-store' });
    if (!res.ok) throw new Error('Couldn’t load the iPhone script. Try again.');
    await copyText((await res.text()).replace('https://ctrlpanel.cwmccann.pro', origin));
    toast('iPhone script copied');
  });
  const command = {
    Windows: `powershell -ExecutionPolicy Bypass -Command "irm ${origin}/widgets/install-windows.ps1 | iex"`,
    Mac: `curl -fsSL ${origin}/widgets/install-mac.sh | bash`,
  }[device];

  return (
    <>
      <Card className="card-section" static>
        <div className="card-section-title"><span>Set up a device</span></div>
        <p className="body-text">Write ideas straight onto your main task board. New ones land in its first list unless you pick another.</p>
        <div className="segmented" style={{ margin: '14px 0' }}>
          {DEVICES.map((name) => <button key={name} className={device === name ? 'active' : ''} aria-pressed={device === name} onClick={() => setDevice(name)}>{name}</button>)}
        </div>
        <ol className="widget-steps">
          <li>Create a key for this device and copy it. <button className="btn btn--sm btn--accent" disabled={busy} onClick={create}>Create key</button></li>
          {command && <>
            <li>{device === 'Mac' ? 'Open Terminal, paste this and press Return.' : 'Open PowerShell, paste this and press Enter.'}
              <code>{command}</code><button className="btn btn--sm" onClick={() => copy(command, 'Command')}>Copy command</button></li>
            <li>Paste the key into the widget. {device === 'Mac' ? 'Control+Option+I' : 'Ctrl+Alt+I'} opens it from anywhere.</li>
          </>}
          {device === 'iPhone' && <>
            <li>Install <a href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noreferrer">Scriptable</a> (free) from the App Store.</li>
            <li>Copy the script, tap + in Scriptable, paste it and name it Velvet Ox. <button className="btn btn--sm" disabled={busy} onClick={copyIphone}>Copy script</button></li>
            <li>Run it once and paste the key.</li>
            <li>Hold your Home Screen, add a Scriptable widget, then edit it and choose Velvet Ox as the script. Tapping it opens the box to write in.</li>
          </>}
          {device === 'Other' && <>
            <li>Open <a href="/widget" target="_blank" rel="noreferrer">the capture page</a> and paste the key.</li>
            <li>Use your browser’s Add to Home Screen or Install option to keep it one tap away.</li>
          </>}
        </ol>
        {error && !fresh && !revoking && <p role="alert" className="body-text text-red">{error}</p>}
      </Card>

      <Card className="card-section" static>
        <div className="card-section-title"><span>Widget keys</span></div>
        <p className="body-text">A key can only list, add, move and finish tasks on your main board. Revoke it if you lose the device.</p>
        {keys.loading && <p className="body-text">Loading keys…</p>}
        {keys.error && <p role="alert" className="body-text text-red">Could not load keys: {keys.error}</p>}
        {!keys.loading && !keys.error && !rows.length && <p className="body-text">No widget keys yet.</p>}
        {rows.map((row) => <div className="list-row" key={row.id}>
          <span className="list-row-title">{row.name}</span>
          <span className="list-row-meta">{row.last_used_at ? `Last used ${formatDate(row.last_used_at)}` : 'Never used'}</span>
          <button className="btn btn--ghost btn--sm" disabled={busy} aria-label={`Revoke ${row.name}`} onClick={() => { setError(''); setRevoking(row); }}>Revoke</button>
        </div>)}
      </Card>

      {fresh && <Modal title={`${fresh.name} key`} onClose={() => { setFresh(null); setError(''); }} footer={<button className="btn btn--accent" disabled={busy} onClick={() => copy(fresh.key, 'Key')}>Copy key</button>}>
        <p className="body-text">Copy it now. It is only shown once.</p>
        <input className="input" readOnly value={fresh.key} aria-label="New widget key" onFocus={(e) => e.target.select()} />
        {error && <p role="alert" className="body-text text-red">{error}</p>}
      </Modal>}
      {revoking && <Modal title="Revoke this key?" onClose={() => !busy && setRevoking(null)} footer={<><button className="btn btn--ghost" disabled={busy} onClick={() => setRevoking(null)}>Cancel</button><button className="btn btn--danger" disabled={busy} onClick={revoke}>Revoke key</button></>}>
        <p className="body-text">The widget using “{revoking.name}” stops working right away. Your tasks stay.</p>
        {error && <p role="alert" className="body-text text-red">{error}</p>}
      </Modal>}
    </>
  );
}
