import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import CalendarICloud from '../components/CalendarICloud.jsx';
import VentureQuickAdd from '../components/VentureQuickAdd.jsx';
import { INBOX_SIGN_INS } from '../components/InboxConnections.jsx';
import ProjectIcon from '../components/projects/ProjectIcon.jsx';
import { gcal, icloud, socialApi } from '../lib/api.js';
import { inboxApi } from '../lib/inbox.js';
import { PLATFORM_LIST } from '../lib/socialPlatforms.js';
import { setupProgress } from '../lib/velvetSetup.js';

const STEPS = [
  { label: 'Ventures', title: 'What do you run?', about: 'Add up to five to start with. Each gets its own page, tasks and place in Today.' },
  { label: 'Calendar', title: 'Connect your calendar', about: 'Shows your events in Today, and adds or changes only the events you edit here.' },
  { label: 'Inbox', title: 'Connect your inbox', about: 'Reads recent messages from the accounts you choose. Replies open in the original app.' },
  { label: 'Channels', title: 'Connect your channels', about: 'Reads views and posts from your own accounts. It never posts by itself.' },
];
const SHOWN = 8;

export default function Welcome() {
  const { user, settings, updateUiPreferences } = useAuth();
  const { projects, socials } = useWorkspace();
  const navigate = useNavigate();
  const callback = new URLSearchParams(useLocation().search);
  const saved = settings?.ui_preferences?.velvetSetup || {};
  const [modal, setModal] = useState('');
  const [statuses, setStatuses] = useState({});
  const [pending, setPending] = useState(false);
  const [reading, setReading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const hasChannels = projects.rows.some((p) => ['business', 'channel'].includes(p.kind));
  const steps = hasChannels || Number(saved.step) === 3 ? STEPS : STEPS.slice(0, 3);
  const step = Math.max(0, Math.min(steps.length - 1, Number(saved.step) || 0));
  useEffect(() => {
    let current = true;
    setReading(true);
    Promise.allSettled([gcal.status(), icloud.status(), inboxApi.status()]).then((results) => {
      if (!current) return;
      setStatuses(Object.fromEntries(results.map((r, i) => [['google', 'icloud', 'inbox'][i], r.value])));
      setReading(false);
      if (results.some((r) => r.status === 'rejected')) setError('Some account connections could not load.');
    });
    return () => { current = false; };
  }, [retry]);
  async function move(next, patch = {}) {
    setPending(true); setError('');
    try {
      const progress = setupProgress(user, saved, next, steps.length);
      await updateUiPreferences('velvetSetup', { ...progress, ...patch });
      if (next >= steps.length) navigate('/today', { replace: true });
    } catch { setError('Could not save your progress. Try again.'); }
    finally { setPending(false); }
  }
  async function connect(provider, start, path) {
    setPending(true); setError('');
    try {
      if (path) sessionStorage.setItem('velvet-setup-return', JSON.stringify({ user: user.id, path, at: Date.now() }));
      await start();
    } catch { sessionStorage.removeItem('velvet-setup-return'); setError('Could not open ' + provider + ' sign-in. Try again.'); }
    finally { setPending(false); }
  }

  // Only what this server can really connect is offered. Each row says whether it is already on.
  const calendars = [
    statuses.google?.ready && { id: 'google', name: 'Google Calendar', icon: 'ti-brand-google', on: statuses.google.connected, run: () => connect('Google', gcal.connect, '/calendar') },
    statuses.icloud?.configured && { id: 'icloud', name: 'iCloud Calendar', icon: 'ti-brand-apple', on: statuses.icloud.connected, manage: true, run: () => setModal('icloud') },
  ].filter(Boolean);
  const inboxes = INBOX_SIGN_INS.filter((p) => statuses.inbox?.providers?.some((x) => x.id === p.id && x.ready)).map((p) => ({ ...p,
    on: statuses.inbox?.accounts?.some((a) => a.provider === p.id), another: true, note: statuses.inbox?.accounts?.filter((a) => a.provider === p.id).map((a) => a.address).join(', '),
    run: () => connect(p.name, async () => window.location.assign((await inboxApi.connect(p.id)).url), '/inbox') }));
  const platforms = PLATFORM_LIST.map((p) => ({ ...p, data: p.id === 'youtube' ? { ready: socials?.ready, accounts: socials?.channels } : socials?.[p.id] })).filter((p) => p.data?.ready)
    .map((p) => ({ ...p, on: p.data.accounts?.length > 0, another: true, note: p.data.accounts?.map((a) => a.label || a.title || a.username).filter(Boolean).join(', '), run: () => connect(p.name, socialApi[p.id].connect) }));
  const connections = [null, calendars, inboxes, platforms][step];
  const checking = step === 3 ? !socials?.loaded : reading;
  const connected = connections?.some((c) => c.on);
  const last = step + 1 >= steps.length;

  return <section className="vx-page vx-welcome">
    {callback.get('error') && <p role="alert">Sign-in did not finish. You can try again or skip this connection.</p>}
    {callback.has('connected') && <p role="status">Account connected.</p>}
    <header className="vx-bar"><img src="/icons/velvet-ox-192.png" width="36" height="36" alt="" /><h1>Set up Velvet Ox</h1>
      <button className="btn btn--ghost" disabled={pending || !settings} onClick={() => move(steps.length)}>{saved.finished ? 'Back to Today' : 'Finish later'}</button></header>
    <ol className="vx-steps" aria-label="Setup steps">{steps.map((s, i) => <li key={s.label}><button disabled={pending || !settings} aria-current={step === i ? 'step' : undefined} className={i < step ? 'is-done' : ''} onClick={() => move(i)}>{s.label}</button></li>)}</ol>
    <div className="vx-sheet">
      <h2>{steps[step].title}</h2><p>{steps[step].about}</p>
      {step === 0 && <>
        <VentureQuickAdd />
        {projects.rows.length > 0 && <ul className="vx-chips" aria-label="Your ventures">{projects.rows.slice(-SHOWN).map((p) => <li key={p.id}><ProjectIcon project={p} />{p.name}</li>)}{projects.rows.length > SHOWN && <li>and {projects.rows.length - SHOWN} more</li>}</ul>}
      </>}
      {connections && <>
        {connections.map((c) => <div className="vx-row" key={c.id}><i className={'ti ' + c.icon} aria-hidden="true" /><div className="vx-connect"><strong>{c.name}</strong>{c.note && <span>{c.note}</span>}</div>
          {c.on && <span className="vx-on"><i className="ti ti-check" aria-hidden="true" />Connected</span>}
          <button className="btn" disabled={pending} onClick={c.run}>{!c.on ? 'Connect' : c.manage ? 'Manage' : c.another ? 'Add another' : 'Reconnect'}</button></div>)}
        {checking ? <p role="status">Checking what you can connect…</p> : !connections.length && !error && <p>Nothing can be connected here yet. Carry on, and add it from Settings when it is ready.</p>}
      </>}
      {error && <p role="alert">{error} <button className="btn btn--sm" onClick={() => { setError(''); setRetry((n) => n + 1); }}>Retry</button></p>}
    </div>
    <div className="vx-bar vx-next">
      {step > 0 && !connected && <button className="btn" disabled={pending || !settings} onClick={() => move(step + 1, { ['skipped' + step]: true })}>Skip for now</button>}
      <button className="btn btn--accent" disabled={pending || projects.loading || !settings || (step > 0 && !connected && connections?.length > 0)} onClick={() => move(step + 1, { ['skipped' + step]: false })}>{last ? 'Open Today' : 'Continue'}</button>
    </div>
    <details className="vx-extra"><summary>Get the Windows app</summary><p>Opens Velvet Ox from your tray. Press Ctrl + Alt + Space in any app to write something down.</p><a className="btn" download href="/desktop/Velvet-Ox.exe">Download for Windows</a></details>
    {modal === 'icloud' && <CalendarICloud status={statuses.icloud} onChanged={() => { setModal(''); setRetry((n) => n + 1); }} onClose={() => setModal('')} />}
  </section>;
}
