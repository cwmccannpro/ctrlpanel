import { HOURS, SPAN, asItem, clock, minuteOf, sampleEvents } from '../../lib/landingDemo.js';
import { layoutDay } from '../../lib/weekLayout.js';

const hours = Array.from({ length: HOURS.end - HOURS.start }, (_, i) => HOURS.start + i);
const share = (minutes) => `${(minutes / SPAN) * 100}%`;
const range = (item) => `${clock(minuteOf(item.starts_at))} to ${clock(minuteOf(item.ends_at))}`;

/** One day of the calendar. Overlaps sit side by side, laid out by the same code as the app's week view. */
export default function DayGrid({ day, tasks, dragging, grid, onDrag, onNudge, onDone, onReturn }) {
  const planned = tasks.filter((task) => task.start);
  const { blocks } = layoutDay([...sampleEvents(day), ...planned.map(asItem)], day, { startHour: HOURS.start, endHour: HOURS.end });
  const onKeyDown = (event, task) => {
    const by = { ArrowUp: -15, ArrowDown: 15 }[event.key];
    if (by) onNudge(task, by);
    else if (event.key === 'Delete' || event.key === 'Backspace') onReturn(task);
    else return;
    event.preventDefault();
  };
  return (
    <div className="lp-grid" ref={grid}>
      {hours.map((hour) => <div className="lp-hour" key={hour}><time>{hour % 12 || 12} {hour < 12 ? 'AM' : 'PM'}</time></div>)}
      <div className="lp-blocks">
        {blocks.map(({ event, top, bottom, col, cols }) => {
          const task = planned.find((item) => item.id === event.task_id);
          const box = { top: share(top - HOURS.start * 60), height: share(bottom - top), left: `${(col / cols) * 100}%`, width: `${100 / cols}%` };
          if (!task) {
            return (
              <div className={`lp-block ${bottom - top <= 30 ? 'is-short' : ''}`} data-calendar={event.calendar} style={box} key={event.id}>
                <strong>{event.title}</strong><span>{range(event)}</span>
              </div>
            );
          }
          return (
            <div className={`lp-block is-task ${task.done ? 'is-done' : ''} ${dragging === task.id ? 'is-held' : ''}`} style={box} key={task.id} data-task={task.id}>
              <button type="button" className="lp-tick" aria-pressed={task.done} aria-label={`Mark ${task.title} done`} onClick={() => onDone(task)}>
                <i className={`ti ${task.done ? 'ti-circle-check-filled' : 'ti-circle'}`} aria-hidden="true" />
              </button>
              <button type="button" className="lp-grip" onPointerDown={(e) => onDrag(e, task)} onKeyDown={(e) => onKeyDown(e, task)}
                aria-label={`${task.title}, ${range(event)}. Drag it or use the up and down arrows to move it.`}>
                <strong>{task.title}</strong><span>{clock(top)}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
