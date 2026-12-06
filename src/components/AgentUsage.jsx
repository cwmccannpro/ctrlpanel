import { useEffect, useState } from 'react';
import { authApi } from '../lib/api.js';
import '../styles/agentUsage.css';

const REFRESH_MS = 5 * 60_000;
const AGENTS = [
  { id: 'codex', name: 'Codex' },
  { id: 'claude', name: 'Claude' },
];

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

export default function AgentUsage({ userId }) {
  const [report, setReport] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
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
  }, [userId]);

  return (
    <div className="agent-usage" role="group" aria-label="Coding agent usage">
      {AGENTS.map((agent) => {
        const reading = report?.[agent.id];
        const windows = reading?.windows ?? [];
        const status = failed ? 'Sync unavailable' : reading?.status || 'Syncing…';
        return (
          <div className={`agent-usage-item agent-usage-item--${agent.id}`} key={agent.id}>
            <span className="agent-usage-icon" tabIndex={0} aria-label={agent.name} aria-describedby={`agent-${agent.id}-details`}>
              {agent.id === 'codex' ? <i className="ti ti-brand-openai" aria-hidden="true" /> : (
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                  <path d="M4.71 15.95l4.72-2.65.08-.23-.08-.13H9.2l-.79-.05-2.69-.07-2.33-.1-2.26-.12-.57-.12L0 11.78l.06-.37.5-.34.72.06 1.59.11 2.39.16 1.74.1 2.58.27h.41l.06-.16-.14-.1-.11-.1-2.49-1.68-2.7-1.79L3.2 6.91l-.76-.52-.37-.46-.16-1 .65-.72.87.06.22.06.89.69 1.89 1.46 2.47 1.81.36.3.15-.11.02-.07-.16-.27L7.93 5.7 6.5 3.22l-.64-1.03-.17-.61a2.98 2.98 0 0 1-.1-.72l.74-.99.42-.13 1.01.13.42.37.62 1.43 1 2.23 1.55 3.02.46.9.24.84.09.26h.16v-.14l.14-1.7.26-2.09.26-2.69.09-.76.39-.91.8-.53.63.3.52.75-.08.49-.3 2.03-.6 3.17-.39 2.12h.21l.26-.26 1.07-1.42 1.8-2.24.79-.89.91-.98.58-.46h1.1l.81 1.21-.36.83-1.13 1.42-.94 1.22-1.35 1.81-.84 1.47.08.12.18-.02 2.74-.59 1.48-.27 1.77-.3.8.37.09.38-.32.79-1.89.47-2.22.44-3.31.78-.04.03.05.07 1.49.14.64.03h1.57l2.93.22.77.51.46.63-.08.48-1.18.6-1.58-.37-3.68-.88-1.26-.31h-.18v.11l1.04 1.02 1.89 1.71 2.36 2.19.12.54-.3.42-.31-.05-2.07-1.56-.8-.7-1.81-1.53h-.12v.16l.42.62 2.21 3.32.11 1.02-.16.32-.57.2-.63-.12-1.29-1.81-1.34-2.03-1.08-1.85-.14.08-.66 7.08-.31.37-.72.27-.6-.46-.32-.73.32-1.46.39-1.9.32-1.51.29-1.88.17-.63v-.05l-.14.03-1.44 1.99-2.19 2.96-1.73 1.86-.41.16-.71-.38.06-.66.4-.58 2.39-3.03 1.44-1.88.93-1.09-.01-.16h-.06l-6.35 4.13-1.13.15-.48-.45.06-.75.23-.24z" transform="translate(.5 1.4) scale(.96 .90)" />
                </svg>
              )}
            </span>
            <div className="agent-usage-readings">
              {windows.map((item) => <UsageMeter key={item.label} name={agent.name} window={item} />)}
              {windows.length ? <span className="agent-usage-reset">{failed || reading?.stale ? 'Last reported' : resetTime(windows[0].resetAt)}</span>
                : <span className="agent-usage-reset">{status}</span>}
            </div>
            <div className="agent-usage-details" id={`agent-${agent.id}-details`} role="tooltip">
              <strong>{agent.name}</strong>
              {windows.length ? windows.map((item) => (
                <span key={item.label}>{item.label} · {Math.round(item.used)}% used · {resetTime(item.resetAt)}</span>
              )) : <span>{status}</span>}
              {reading?.sampledAt && <span>Last synced {new Date(reading.sampledAt).toLocaleString()}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
