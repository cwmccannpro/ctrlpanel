import Icon from './DemoIcon.jsx';

export default function HabitWeek({ habits, onToggle, dates, expanded }) {
  const count = i => habits.filter(h => h.days[i]).length;
  const today = dates.length - 1;
  const percent = Math.round(dates.reduce((sum, _, i) => sum + count(i), 0) / (habits.length * dates.length) * 100);
  const day = date => date.toLocaleDateString('en-US', { weekday: 'short' });

  if (expanded) return (
    <section className="lp-week">
      <h3><Icon name="Habits" />Last 7 days<small aria-live="polite">{percent}% complete</small></h3>
      <div className="lp-grid">
        <span />
        {dates.map(date => <small key={date}>{day(date)}</small>)}
      </div>
      {habits.map(h => (
        <div key={h.title} className="lp-grid">
          <span>{h.title}</span>
          {dates.map((date, i) => (
            <button key={date} aria-label={h.title + ', ' + day(date)} aria-pressed={!!h.days[i]} onClick={() => onToggle(h.title, i)}>
              <span><Icon name="tick" /></span>
            </button>
          ))}
        </div>
      ))}
    </section>
  );

  return (
    <section className="lp-habits">
      <h3><Icon name="Habits" />Habits<small aria-live="polite">{count(today)} / {habits.length}</small></h3>
      <div className="lp-chart" role="img" aria-label={'Last seven days, ' + percent + '% of habits complete'}>
        {dates.map((date, i) => (
          <div key={date} title={day(date) + ' · ' + count(i) + ' of ' + habits.length}>
            <div><span style={{ height: (100 * count(i) / habits.length) + '%' }} /></div>
            {day(date)[0]}
          </div>
        ))}
      </div>
      {habits.map(h => (
        <button className="lp-tick" key={h.title} aria-pressed={!!h.days[today]} onClick={() => onToggle(h.title, today)}>
          <span><Icon name="tick" /></span><span>{h.title}</span>
        </button>
      ))}
    </section>
  );
}
