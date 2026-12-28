import { createContext, useContext, useEffect, useState } from 'react';
import ClaudeMark from './ClaudeMark.jsx';
import { authApi } from '../lib/api.js';
import '../styles/agentUsage.css';

const REFRESH_MS = 5 * 60_000;
const UsageContext = createContext(null);

function resetTime(resetAt) {
  if (!resetAt) return 'Reset time unavailable';
  if (resetAt <= Date.now()) return 'Waiting for next window';
  return `Resets ${new Intl.DateTimeFormat(undefined, {
    weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(resetAt)}`;
}

function UsageMeter({ name, window }) {
  const percentage = Math.round(window.used);
  return (
    <div className="agent-usage-meter">
      <div className="agent-usage-metric"><span>{window.label}</span><span>{percentage}%</span></div>
      <meter min={0} max={100} value={window.used} aria-label={`${name} ${window.label} usage`} />
    </div>
  );
}

export function UsageProvider({ enabled, children }) {
  const [report, setReport] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let pending = false;
    let attemptedAt = 0;
    const refresh = async () => {
      if (pending || document.hidden || Date.now() - attemptedAt < REFRESH_MS) return;
      pending = true;
      attemptedAt = Date.now();
      try {
        const data = await authApi.get('/agent-usage', { signal: controller.signal });
        if (controller.signal.aborted) return;
        setReport(data);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        pending = false;
      }
    };
    refresh();
    const interval = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled]);

  return <UsageContext.Provider value={{ report, failed }}>{children}</UsageContext.Provider>;
}

function UsagePanel({ provider, name, children }) {
  const { report, failed } = useContext(UsageContext);
  const reading = report?.[provider];
  const windows = reading?.windows || [];
  const status = failed ? 'Sync unavailable' : reading?.status || (report ? 'Usage unavailable' : 'Syncing…');
  return <section className={'agent-usage agent-usage--' + provider} aria-label={name}>
    <div className="dash2-panel-head">
      <span className="agent-usage-icon">{children}</span>
      <div className="dash2-panel-title">{name}</div>
    </div>
    {!windows.length && <p className="dash2-panel-note">{status}</p>}
    {windows.map(item => <div key={item.label}>
      <UsageMeter name={name} window={item} />
      <small>{resetTime(item.resetAt)}</small>
    </div>)}
    {!!windows.length && (failed || reading.stale) && <small role="status">{status} · Last reported values</small>}
    {reading?.sampledAt && <small>Last synced {new Date(reading.sampledAt).toLocaleString()}</small>}
  </section>;
}

export function CodexUsage() {
  return <UsagePanel provider="codex" name="ChatGPT · Codex usage"><i className="ti ti-brand-openai" aria-hidden="true" /></UsagePanel>;
}

export function ClaudeUsage() {
  return <UsagePanel provider="claude" name="Claude Code usage">
    <ClaudeMark />
  </UsagePanel>;
}
