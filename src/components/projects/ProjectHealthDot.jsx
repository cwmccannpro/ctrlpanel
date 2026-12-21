const HEALTH_LABEL = {
  overdue: 'Has overdue tasks',
  due: 'Tasks due this week',
  open: 'Open tasks, nothing due soon',
  clear: 'No open tasks',
  idle: 'No linked task column or notes',
};

/** Coloured dot summarising a project's task health (see projectSignals). */
export default function ProjectHealthDot({ signal }) {
  return <span className={`phealth phealth--${signal.health}`} role="img" aria-label={HEALTH_LABEL[signal.health]} title={HEALTH_LABEL[signal.health]} />;
}
