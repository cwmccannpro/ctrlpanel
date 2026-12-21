import { useState } from 'react';
import Icon from './DemoIcon.jsx';

export default function DayPlan({ events, onMove }) {
  const [open, setOpen] = useState(null);
  return (
    <section className="lp-plan">
      <h3><Icon name="calendar" />Day plan</h3>
      {events.map(({ title, time }) => (
        <div key={title} className="lp-event">
          <button aria-expanded={open === title} onClick={() => setOpen(open === title ? null : title)}>
            <time>{time}</time>
            <span>{title}</span>
            <Icon name="next" />
          </button>
          {open === title && (
            <label>
              Start time
              <input type="time" value={time} required onChange={e => {
                if (e.target.value) onMove(title, e.target.value);
              }} />
            </label>
          )}
        </div>
      ))}
    </section>
  );
}
