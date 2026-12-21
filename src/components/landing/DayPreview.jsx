import { useState } from 'react';
import Icon from './DemoIcon.jsx';
import DayPlan from './DayPlan.jsx';
import HabitWeek from './HabitWeek.jsx';
import TaskList from './TaskList.jsx';

// A sandbox for signed-out visitors. These examples never enter account storage.
const projects = ['Studio launch', 'Alpine trip', 'Personal'];
const tasks = [
  { title: 'Review the shot list', project: projects[0], done: true },
  { title: 'Book the train to Chamonix', project: projects[1], done: false },
  { title: 'Send the revised proposal', project: projects[0], done: false },
  { title: 'Pick up film', project: projects[2], done: false },
].map((t, id) => ({ ...t, id }));
const events = [
  { time: '08:00', title: 'Morning run' },
  { time: '09:30', title: 'Studio shoot' },
  { time: '12:30', title: 'Lunch with Sam' },
  { time: '15:00', title: 'Design review' },
  { time: '17:30', title: 'Climbing gym' },
];
const habits = [
  { title: 'Move for 30 min', days: [1, 1, 1, 0, 1, 1, 1] },
  { title: 'Read 10 pages', days: [0, 1, 1, 1, 1, 0, 0] },
  { title: 'Journal', days: [1, 0, 1, 0, 1, 1, 0] },
];

export default function DayPreview() {
  const [view, setView] = useState('Dashboard');
  const [items, setItems] = useState(tasks);
  const [schedule, setSchedule] = useState(events);
  const [week, setWeek] = useState(habits);
  const [revision, setRevision] = useState(0);
  const [dates] = useState(() => Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - 6 + i);
    return date;
  }));

  const taskActions = {
    onCheck: id => setItems(list => list.map(t => t.id === id ? { ...t, done: !t.done } : t)),
    onAdd: (title, project = 'Personal') => setItems(list => [...list, { title, project, id: list.length, done: false }]),
  };

  function toggleHabit(title, day) {
    setWeek(list => list.map(h => h.title === title
      ? { ...h, days: h.days.map((done, i) => i === day ? !done : done) }
      : h));
  }

  function moveEvent(title, time) {
    setSchedule(list => list.map(e => e.title === title ? { ...e, time } : e)
      .sort((a, b) => a.time.localeCompare(b.time)));
  }

  function reset() {
    setItems(tasks);
    setSchedule(events);
    setWeek(habits);
    setRevision(n => n + 1);
  }

  return (
    <div className="lp-preview" id="preview" role="region" aria-label="Interactive demo">
      <div className="lp-views" role="group" aria-label="Demo view">
        {['Dashboard', 'Projects', 'Habits'].map(name => (
          <button key={name} aria-pressed={view === name} onClick={() => setView(name)}>
            <Icon name={name} />{name}
          </button>
        ))}
      </div>
      <div className="lp-window">
        <div className="lp-workspace">
          <div className="lp-top">
            <h2>{view === 'Dashboard' ? 'Today' : view}</h2>
            <time>{dates[6].toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</time>
            <span>Interactive demo</span>
            <button onClick={reset} aria-label="Reset demo" title="Reset demo"><Icon name="reset" /></button>
          </div>
          <div key={view + revision} className="lp-panels">
            {view === 'Dashboard' && <>
              <TaskList title="To do" tasks={items} {...taskActions} />
              <DayPlan events={schedule} onMove={moveEvent} />
            </>}
            {view === 'Projects'
              ? projects.map(p => <TaskList key={p} title={p} project={p} tasks={items.filter(t => t.project === p)} {...taskActions} />)
              : <HabitWeek habits={week} dates={dates} onToggle={toggleHabit} expanded={view === 'Habits'} />}
          </div>
        </div>
      </div>
    </div>
  );
}
