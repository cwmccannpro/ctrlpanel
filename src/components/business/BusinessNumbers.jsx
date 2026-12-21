import { money } from '../../lib/business.js';

/** The handful of numbers that matter, with no headings: the figures speak for themselves. */
export default function BusinessNumbers({ stats, compact = false }) {
  if (!stats) return null;
  const items = [
    { icon: 'ti-user-plus', value: stats.leads, hint: 'Leads, last 30 days' },
    { icon: 'ti-layout-kanban', value: money(stats.pipeline), hint: `${stats.open} open deals` },
    { icon: 'ti-trophy', value: money(stats.won), hint: 'Won, last 30 days' },
    { icon: 'ti-star', value: stats.rating ? `${stats.rating}★` : '—', hint: `${stats.reviews} Google reviews` },
    { icon: 'ti-send', value: stats.requested ? `${stats.clicked}/${stats.requested}` : '—', hint: 'Review requests clicked / sent, 30 days' },
  ];
  return (
    <div className={`biz-numbers${compact ? ' biz-numbers--compact' : ''}`}>
      {items.map((item) => (
        <div key={item.icon} className="biz-number" title={item.hint}>
          <i className={`ti ${item.icon}`} aria-hidden="true" />
          <strong>{item.value}</strong>
          <span className="sr-only">{item.hint}</span>
        </div>
      ))}
    </div>
  );
}
