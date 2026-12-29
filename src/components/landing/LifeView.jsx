import { useState } from 'react';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TODAY = 3;
const line = (values, width, height) => {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  return values.map((value, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * width).toFixed(1)} ${(4 + ((high - value) / (high - low || 1)) * (height - 8)).toFixed(1)}`).join(' ');
};

function Health() {
  const food = [['Calories', 1640, 2200, ''], ['Protein', 118, 150, ' g'], ['Carbs', 165, 240, ' g'], ['Fat', 52, 70, ' g']];
  const [habits, setHabits] = useState({ Read: [1, 1, 1, 0], Walk: [1, 0, 1, 1], 'No phone in bed': [1, 1, 0, 0] });
  const weight = [184.2, 183.9, 184.1, 183.4, 183.0, 183.2, 182.6, 182.3, 182.4, 181.8];
  const training = [['Bench press', '4 × 6 to 8'], ['Incline dumbbell press', '3 × 10'], ['Cable fly', '3 × 12']];
  return (
    <div className="lp-health">
      <section>
        <h3>Nutrition</h3>
        {food.map(([name, amount, target, unit]) => (
          <div className="lp-food" key={name}><p>{name}<b>{amount.toLocaleString('en-US')}{unit}</b><span>of {target.toLocaleString('en-US')}{unit}</span></p><div className="lp-bar"><span style={{ width: `${(amount / target) * 100}%` }} /></div></div>
        ))}
        <p className="lp-meal"><i className="ti ti-camera" aria-hidden="true" /><span>Chicken rice bowl, from a photo</span><b>620</b></p>
      </section>
      <section>
        <h3>Habits</h3>
        <table>
          <thead><tr><td />{DAYS.map((day, i) => <th scope="col" key={day} aria-current={i === TODAY ? 'date' : undefined}>{day.slice(0, 2)}</th>)}</tr></thead>
          <tbody>
            {Object.entries(habits).map(([name, days]) => (
              <tr key={name}><th scope="row">{name}</th>
                {DAYS.map((day, i) => (
                  <td key={day}><button type="button" disabled={i > TODAY} aria-pressed={!!days[i]} aria-label={`${name}, ${day}`}
                    onClick={() => setHabits({ ...habits, [name]: days.map((done, n) => (n === i ? 1 - done : done)) })}>
                    <i className="ti ti-check" aria-hidden="true" /></button></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h3>Weight</h3>
        <p className="lp-figure">181.8 <span>lb, down 2.4 in ten days</span></p>
        <svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label="Weight falling from 184.2 to 181.8 pounds"><path d={line(weight, 300, 80)} /></svg>
      </section>
      <section>
        <h3>Training today: Push</h3>
        <ul className="lp-plain">{training.map(([name, sets]) => <li key={name}><span>{name}</span><b>{sets}</b></li>)}</ul>
      </section>
    </div>
  );
}

function Calendar() {
  const events = [[0, 2, 2, 'Team call'], [1, 4, 3, 'Site visit'], [2, 1, 2, 'Dentist'], [2, 6, 2, 'Film'], [3, 3, 3, 'Site visit'], [3, 7, 2, 'Gym'], [4, 2, 2, 'Quote day'], [5, 3, 4, 'Lake with Sam'], [6, 5, 2, 'Plan week']];
  return (
    <div className="lp-week">
      {DAYS.map((day, i) => (
        <div key={day} className={i === TODAY ? 'is-today' : ''}><h3>{day}</h3><div>
          {events.filter((event) => event[0] === i).map(([, top, size, title]) => <p key={title} style={{ top: `${top * 10}%`, height: `${size * 10}%` }}>{title}</p>)}
        </div></div>
      ))}
    </div>
  );
}
function ToDo() {
  const columns = [['Next', [['Renew van insurance', 'Urgent'], ['Send Marcus the quote', 'High'], ['Book the dentist', 'Medium']]], ['Doing', [['Oak Street visit', 'High']]], ['Waiting', [['Copper fittings', 'Low']]], ['Done', [['Boiler service', 'Medium']]]];
  return <div className="lp-columns">{columns.map(([name, cards]) => <div key={name}><h3>{name}</h3>{cards.map(([title, priority]) => <p key={title}>{title}<small>{priority}</small></p>)}</div>)}</div>;
}
function Finance() {
  const assets = [['Cash', 18400], ['Investments', 42650], ['Van', 21000]];
  const sum = assets.reduce((total, [, value]) => total + value, 0);
  const history = [70.1, 70.9, 72.4, 71.8, 74.2, 75.9, 77.1, 76.8, 79.3, 80.6, 81.2, 82.05];
  const dollars = (value) => `$${value.toLocaleString('en-US')}`;
  return (
    <div className="lp-split">
      <section><h3>Assets over 12 months</h3><p className="lp-figure">{dollars(sum)}</p><svg viewBox="0 0 300 110" preserveAspectRatio="none" role="img" aria-label="Assets rising over twelve months"><path d={line(history, 300, 110)} /></svg></section>
      <section><h3>Where it is</h3><ul className="lp-plain">{assets.map(([name, value]) => <li key={name}><span>{name}</span><b>{dollars(value)}</b></li>)}</ul></section>
    </div>
  );
}
function Socials() {
  const rows = [['ti-brand-youtube', 'YouTube', '48,200 views', [3, 4, 3, 5, 6, 5, 8, 9]], ['ti-brand-instagram', 'Instagram', '12,900 reach', [5, 4, 6, 5, 5, 7, 6, 7]], ['ti-brand-x', 'X', '6,300 views', [2, 3, 2, 2, 4, 3, 3, 5]]];
  return (
    <ul className="lp-social">{rows.map(([icon, name, figure, trend]) => (
      <li key={name}><i className={`ti ${icon}`} aria-hidden="true" /><span>{name}</span><b>{figure}</b><svg viewBox="0 0 200 44" preserveAspectRatio="none" aria-hidden="true"><path d={line(trend, 200, 44)} /></svg></li>
    ))}</ul>
  );
}
function Reading() {
  const books = [['Pipe fitting handbook', '#2d4a5e', '#f1ece6'], ['Pricing your work', '#c98f52', '#17120c'], ['Van life repairs', '#54624a', '#f1ece6'], ['Notes on sleep', '#e2ddd2', '#1b1b1d'], ['Shorts that hold', '#7a3a32', '#f6ece6']];
  return <ul className="lp-shelf-books">{books.map(([title, back, ink]) => <li key={title} style={{ background: back, color: ink }}>{title}</li>)}</ul>;
}

const VIEWS = { Health, Calendar, 'To-do': ToDo, Finance, Socials, Reading };

/** One small sample for each Life tab. */
export default function LifeView({ tab }) {
  const View = VIEWS[tab];
  return <div className="lp-life-view" key={tab}><View /></div>;
}
