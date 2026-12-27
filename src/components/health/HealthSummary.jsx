import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatNutrient } from '../../lib/nutrition.js';

export function More({ section, children }) {
  return <Link to={'/health#' + section} className="health-more">
    {children}<i className="ti ti-chevron-right" aria-hidden="true" />
  </Link>;
}

export function WeekIntake({ byDay, date, endDate, onSelect }) {
  const end = new Date(endDate + 'T12:00:00Z');
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(+end - (6 - i) * 86400000);
    const key = day.toISOString().slice(0, 10);
    return { day, key, value: byDay[key]?.calories };
  });
  const peak = Math.max(1, ...days.map(d => d.value ?? 0));
  return <div className="intake-week">
    <div className="health-caption">Calories · 7 days</div>
    <div className="health-bars">{days.map(({ day, key, value }) => {
      const label = day.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
      const hint = label + ' · ' + (value == null ? 'No meals logged' : formatNutrient(Math.round(value)) + ' kcal');
      return <button key={key} title={hint} aria-label={hint} aria-pressed={key === date}
        onClick={() => onSelect(key)}>
        <span className="health-bar"><span style={{ height: ((value || 0) / peak * 100) + '%' }} /></span>
        {day.toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' })}
      </button>;
    })}</div>
  </div>;
}

// The last fourteen entries, oldest first. Plot points in time order
// and use actual elapsed intervals, including days with no measurement.
export function WeightTrend({ rows }) {
  const id = useId();
  const points = rows.filter(r => r.weight > 0 && Number.isFinite(Date.parse(r.logged_at))).slice(-14);
  if (!points.length) return <p className="health-empty">Log a weigh-in to start your trend.</p>;
  const first = +points[0].weight;
  const last = +points.at(-1).weight;
  const delta = last - first;
  const values = points.map(p => +p.weight);
  const min = Math.min(...values);
  const range = Math.max(...values) - min;
  const start = Date.parse(points[0].logged_at);
  const duration = Date.parse(points.at(-1).logged_at) - start;
  const path = points.map((point, i) => {
    const time = duration ? (Date.parse(point.logged_at) - start) / duration : i / Math.max(1, points.length - 1);
    const height = range ? (point.weight - min) / range : .5;
    return (3 + time * 294) + ',' + (70 - height * 60);
  }).join(' ');
  return <div className="weight-summary">
    <div className="weight-latest"><strong>{formatNutrient(last)}</strong> lb
      {points.length > 1 && <span title={'Since ' + new Date(points[0].logged_at).toLocaleDateString()}>
        {delta > 0 ? '+' : ''}{formatNutrient(delta)} lb · {points.length} entries
      </span>}
    </div>
    {points.length > 1 && <svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img"
      aria-label={'Weight from ' + first + ' to ' + last + ' lb over the last ' + points.length + ' entries'}>
      <defs><linearGradient id={id} x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".32" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient></defs>
      <polygon points={'3,80 ' + path + ' 297,80'} fill={'url(#' + id + ')'} />
      <polyline points={path} fill="none" stroke="currentColor" strokeWidth="2.4" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>}
  </div>;
}

// Page unusually long lists inside their tile without growing the page.
export function SummaryRows({ children, label }) {
  const ref = useRef(null);
  const [height, setHeight] = useState(0);
  const [page, setPage] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const inline = getComputedStyle(entry.target).flexDirection === 'row';
      setHeight(inline ? 34 : entry.contentRect.height);
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const paged = children.length * 34 > height;
  const size = Math.max(1, Math.floor((height - (paged ? 30 : 0)) / 34));
  const pages = Math.ceil(children.length / size);
  const current = Math.min(page, pages - 1);
  return <div className="health-rows" ref={ref}>
    {children.slice(current * size, (current + 1) * size)}
    {pages > 1 && <div className="health-pager">
      <button aria-label={'Previous ' + label} disabled={!current} onClick={() => setPage(current - 1)}><i className="ti ti-chevron-left" /></button>
      <span aria-live="polite">{current + 1} / {pages}</span>
      <button aria-label={'Next ' + label} disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}><i className="ti ti-chevron-right" /></button>
    </div>}
  </div>;
}
