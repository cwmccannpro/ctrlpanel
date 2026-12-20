/** Compact counts for a project: open, overdue, due this week, notes. `compact` drops the notes chip. */
export default function ProjectSignalChips({ signal, compact = false }) {
  if (!signal.linked && !signal.notes) return <span className="pchips pchips--muted">{compact ? '—' : 'No task column linked'}</span>;
  return (
    <span className="pchips">
      {signal.linked && <span className="pchip" title="Open tasks"><i className="ti ti-circle-dashed" aria-hidden="true" />{signal.open}<span className="sr-only"> open tasks</span></span>}
      {signal.overdue > 0 && <span className="pchip pchip--danger" title="Overdue"><i className="ti ti-alert-triangle" aria-hidden="true" />{signal.overdue}<span className="sr-only"> overdue</span></span>}
      {signal.dueSoon > 0 && <span className="pchip pchip--warn" title="Due in the next 7 days"><i className="ti ti-clock" aria-hidden="true" />{signal.dueSoon}<span className="sr-only"> due this week</span></span>}
      {!compact && signal.notes > 0 && <span className="pchip" title="Context notes"><i className="ti ti-notebook" aria-hidden="true" />{signal.notes}<span className="sr-only"> notes</span></span>}
    </span>
  );
}
