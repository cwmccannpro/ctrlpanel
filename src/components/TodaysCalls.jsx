import { useEffect, useId, useRef, useState } from 'react';
import { useToast } from './Toaster.jsx';
import { sheets } from '../lib/api.js';
import { CALL_OUTCOMES, callDay, callRowVersion, withCallOutcome } from '../lib/callQueue.js';
import { getAccess, setAccess, setCachedSheet } from '../lib/sheetsCache.js';
import '../styles/callQueue.css';

export function useCallDay() {
  const [today, setToday] = useState(callDay);
  useEffect(() => {
    const update = () => setToday(callDay());
    const timer = setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);
  return today;
}

export default function TodaysCalls({ leads, loading, error, onRefresh, onSaved, onReadOnly, compact = false }) {
  const toast = useToast();
  const headingId = useId();
  const heading = useRef(null);
  const writing = useRef(false);
  const [pending, setPending] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const visible = leads.slice(0, compact || !expanded ? 5 : leads.length);

  async function log(lead, outcome, button) {
    if (writing.current || getAccess(lead.id) === 'view') return;
    writing.current = true;
    setPending({ key: lead.key, outcome });
    try {
      const version = await callRowVersion(lead.data.headers, lead.row);
      const result = await sheets.callOutcome(lead.id, lead.tab, lead.row.row, version, outcome);
      const next = withCallOutcome(lead.data, lead.row.row, result);
      setAccess(lead.id, 'edit');
      setCachedSheet(lead.id, lead.tab, next);
      if (document.activeElement === button || document.activeElement === document.body) heading.current?.focus();
      onSaved(lead, next);
      toast(result.due ? `${outcome} · Follow-up ${result.due}` : `${outcome} · Follow-up closed`);
    } catch (failure) {
      if (failure.code === 'read_only') {
        setAccess(lead.id, 'view');
        onReadOnly?.(lead);
      }
      if (failure.code === 'stale_call' || !failure.code || failure.code === 'upstream') onRefresh();
      toast({ tone: 'error', message: failure.message || 'Could not log the call outcome.' });
    } finally {
      setPending(null);
      writing.current = false;
    }
  }

  return (
    <section className="call-queue" aria-labelledby={headingId}>
      <h2 id={headingId} ref={heading} tabIndex={-1} className={compact ? 'sr-only' : undefined}>Today’s Calls</h2>
      {loading && <p className="call-queue-status" role="status">Loading calls…</p>}
      {error && (
        <p className="call-queue-status" role="alert">
          {error} <button type="button" className="btn btn--sm btn--ghost" onClick={onRefresh}>Try again</button>
        </p>
      )}
      {!leads.length && !loading && !error && <p className="call-queue-status">No calls due today.</p>}
      {!!visible.length && (
        <ul className="call-queue-list">
          {visible.map((lead) => {
            const readOnly = getAccess(lead.id) === 'view';
            return (
              <li className="call-queue-row" key={lead.key}>
                <dl className="call-queue-details">
                  <div><dt>Lead</dt><dd>{lead.name}</dd></div>
                  <div><dt>Phone</dt><dd><a href={lead.href}>{lead.phone}</a></dd></div>
                  <div><dt>Last touch</dt><dd>{lead.lastTouch || '—'}</dd></div>
                  <div><dt>Next step</dt><dd>{lead.nextStep}</dd></div>
                </dl>
                <div className="call-queue-actions" role="group" aria-label={`Call outcome for ${lead.name}`}>
                  {readOnly ? <span className="call-queue-status">View only</span> : CALL_OUTCOMES.map(({ label }) => (
                    <button key={label} type="button" className="btn btn--sm" aria-disabled={Boolean(pending)}
                      onClick={(event) => log(lead, label, event.currentTarget)}>
                      {pending?.key === lead.key && pending.outcome === label ? 'Saving…' : label}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!compact && leads.length > 5 && (
        <button type="button" className="btn btn--sm btn--ghost" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show fewer calls' : `Show all ${leads.length} calls`}
        </button>
      )}
    </section>
  );
}
