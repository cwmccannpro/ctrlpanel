import { money } from '../../lib/business.js';

/** The handful of numbers that matter. Pages name each figure; dashboard widgets stay heading-free. */
export default function BusinessNumbers({ stats, compact = false }) {
  if (!stats) return null;
  const items = [
    { icon: 'ti-user-plus', label: 'New leads', value: stats.leads, hint: 'Leads, last 30 days' },
    { icon: 'ti-layout-kanban', label: 'Open pipeline', value: money(stats.pipeline), hint: `${stats.open} open deals` },
    { icon: 'ti-trophy', label: 'Won', value: money(stats.won), hint: 'Won, last 30 days' },
    { icon: 'ti-star', label: 'Rating', value: stats.rating ? stats.rating : '—', hint: `${stats.reviews} Google reviews` },
    { icon: 'ti-send', label: 'Review clicks', value: stats.requested ? `${stats.clicked}/${stats.requested}` : '—', hint: 'Review requests clicked / sent, 30 days' },
  ];
  return (
    <div className={`biz-numbers${compact ? ' biz-numbers--compact' : ''}`}>
      {items.map((item) => (
        <div key={item.icon} className="biz-number" title={item.hint}>
          <i className={`ti ${item.icon}`} aria-hidden="true" />
          <strong>{item.value}</strong>
          {!compact && <span className="biz-number-label" aria-hidden="true">{item.label}</span>}
          <span className="sr-only">{item.hint}</span>
        </div>
      ))}
    </div>
  );
}
