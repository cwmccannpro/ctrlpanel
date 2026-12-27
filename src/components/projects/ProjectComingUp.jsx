import { Link } from 'react-router-dom';
import { useCalendarEvents } from '../../lib/useCalendarEvents.js';
import { eventsMentioning } from '../../lib/links.js';
import { relativeDay } from '../../lib/helpers.js';

const time = (value) => (/T\d/.test(String(value)) ? new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

/** Project dashboard widget: calendar events whose title names this project. */
export default function ProjectComingUp({ project }) {
  const events = eventsMentioning(useCalendarEvents(), project, { limit: 6 });
  return <>
    {events.length ? <ul className="project-widget-list">
      {events.map((event) => <li key={`${event.id}:${event.starts_at}`} className="project-task-row">
        <span>{event.title}</span>
        <span className="list-row-meta">{relativeDay(String(event.starts_at).slice(0, 10))} {time(event.starts_at)}</span>
      </li>)}
    </ul> : <p className="project-widget-empty">Nothing on the calendar mentions “{project.name}”.</p>}
    <Link className="project-widget-link" to="/calendar">Open Calendar<i className="ti ti-arrow-right" /></Link>
  </>;
}
