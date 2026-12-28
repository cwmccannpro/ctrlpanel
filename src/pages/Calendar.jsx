import useSectionSettings from '../lib/useSectionSettings.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Modal from '../components/shared/Modal.jsx';
import { loadCalendarEvents } from '../lib/calendarData.js';
import CalendarFeeds from '../components/CalendarFeeds.jsx';
import CalendarGoogle from '../components/CalendarGoogle.jsx';
import CalendarICloud from '../components/CalendarICloud.jsx';
import CalendarEventEditor from '../components/CalendarEventEditor.jsx';
import CalendarWeekGrid from '../components/CalendarWeekGrid.jsx';
import TaskTray from '../components/TaskTray.jsx';
import TaskBlockDetail from '../components/TaskBlockDetail.jsx';
import { useAuth } from '../components/AuthProvider.jsx';
import { useTaskPlanner } from '../lib/useTaskPlanner.js';
import { gcal, ical, icloud } from '../lib/api.js';
import { canEditEvent, mergeCalendarSources, newDraft, writableCalendarProviders } from '../lib/calendarEdit.js';
import { calendarDays, dateKey, eventsForDay, moveCalendar, sameDate } from '../lib/calendarView.js';
import { feedName } from '../lib/icalFeeds.js';
import { calendarHours } from '../lib/weekLayout.js';
import { useIcalFeeds } from '../lib/useIcalFeeds.js';
import { refreshCalendarEvents, useCalendarRevision } from '../lib/useCalendarEvents.js';
import { useToast } from '../components/Toaster.jsx';
import '../styles/calendar.css';
import '../styles/calendarWorkspace.css';
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const time = value => new Date(value).toLocaleTimeString([], {
  hour: 'numeric',
  minute: '2-digit'
});
const allDay = e => e.all_day || /^\d{4}-\d{2}-\d{2}$/.test(e.starts_at || '');
const eventTime = e => allDay(e) ? 'All day' : `${time(e.starts_at)}${e.ends_at ? ` – ${time(e.ends_at)}` : ''}`;
export default function Calendar() {
  const [params, setParams] = useSearchParams();
  const [cursor, setCursor] = useState(() => new Date());
  const [selected, setSelected] = useState(() => new Date());
  const [view, setView] = useState(() => window.innerWidth <= 760 ? 'Day' : 'Week');
  const toast = useToast();
  const expanded = params.get('view') === 'tasks';
  const toggleFull = () => {
    const next = new URLSearchParams(params);
    if (expanded) next.delete('view');
    else next.set('view', 'tasks');
    setParams(next);
    setTray(true);
  };
  const [events, setEvents] = useState([]);
  const { settings, updateUiPreferences } = useAuth();
  const hours = calendarHours(settings?.ui_preferences?.calendar?.hours);
  const [savingHours, setSavingHours] = useState(false);
  const saveHours = async patch => {
    setSavingHours(true);
    try { await updateUiPreferences('calendar', { hours: { ...hours, ...patch } }); }
    catch { toast({ tone: 'error', message: 'Calendar hours could not be saved.' }); }
    finally { setSavingHours(false); }
  };
  const pan = useRef(null);
  const feeds = useIcalFeeds();
  const feedKey = JSON.stringify(feeds);
  const [feedHealth, setFeedHealth] = useState({});
  const [settingsPanel, setSettingsPanel] = useState(null);
  useSectionSettings('calendar', setSettingsPanel, 'sources');
  const [googleMessage, setGoogleMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [status, setStatus] = useState({
    connected: false,
    ready: false
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useCalendarRevision();
  const [detail, setDetail] = useState(null);
  const [icloudStatus, setIcloudStatus] = useState({ connected: false, configured: true });
  const [editing, setEditing] = useState(null); // { event } to edit, { draft } to create
  const planner = useTaskPlanner();
  const [drag, setDrag] = useState(null);
  const [tray, setTray] = useState(true);
  const grid = useRef(null);
  const days = useMemo(() => calendarDays(cursor, view), [cursor, view]);
  const firstDay = dateKey(days[0]),
    lastDay = dateKey(days.at(-1));
  useEffect(() => {
    const result = params.get('google');
    if (!result) return;
    if (result === 'error') {
      setGoogleMessage(params.get('message') || 'Could not connect Google Calendar.');
      setSettingsPanel('google');
    }
    const next = new URLSearchParams(params);
    next.delete('google');
    next.delete('message');
    setParams(next, {
      replace: true
    });
  }, [params, setParams]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [connection, apple] = await Promise.all([
          gcal.status().catch(e => ({ connected: false, ready: false, error: e.message })),
          icloud.status().catch(() => ({ connected: false, configured: true })),
        ]);
        if (!active) return;
        setStatus(connection);
        setIcloudStatus(apple);
        let rows;
        const until = new Date(`${lastDay}T00:00:00`);
        // Include the six following days for the next-free-slot action.
        until.setDate(until.getDate() + 7);
        const from = new Date(`${firstDay}T00:00:00`).toISOString();
        let sourceNote = '';
        try {
          if (connection.connected) {
            const result = await gcal.list({
              timeMin: from,
              timeMax: until.toISOString()
            });
            if (!result.connected) throw new Error('Reconnect Google Calendar to load events.');
            rows = result.events || [];
            if (connection.writable === false) rows = rows.map(e => ({ ...e, editable: false }));
            if (result.errors?.length) sourceNote = result.errors.map(x => `${x.calendar}: ${x.error}`).join(' · ');
          } else {
            rows = await loadCalendarEvents(from, until.toISOString());
          }
        } catch (e) {
          // With feeds or iCloud configured, a broken Google/saved source must not hide them.
          if (!feeds.length && !apple.connected) throw e;
          rows = [];
          sourceNote = e.message || 'Events could not load.';
        }
        // iCloud (read + write). A failure is reported, never fatal.
        let appleRows = [];
        if (apple.connected) {
          try {
            const res = await icloud.list({ timeMin: from, timeMax: until.toISOString() });
            appleRows = res.events || [];
            if (res.errors?.length) sourceNote = [sourceNote, ...res.errors.map(x => `${x.calendar}: ${x.error}`)].filter(Boolean).join(' · ');
          } catch (e) {
            sourceNote = [sourceNote, `iCloud: ${e.message || 'events could not load.'}`].filter(Boolean).join(' · ');
          }
          if (!active) return;
        }
        if (active) setNotice(sourceNote);
        // Read-only .ics feeds. One broken feed is reported, never fatal.
        let feedRows = [];
        if (feeds.length) {
          try {
            const feedResult = await ical.events(feeds, { timeMin: from, timeMax: until.toISOString() });
            if (!active) return;
            feedRows = feedResult.events || [];
            setFeedHealth(Object.fromEntries((feedResult.feeds || []).map(f => [f.id, f])));
          } catch (e) {
            if (!active) return;
            setFeedHealth(Object.fromEntries(feeds.map(f => [f.id, { ok: false, error: e.message || 'Feed failed to load.' }])));
          }
        } else if (active) {
          setFeedHealth({});
        }
        // Keep the connected account's copy of any event mirrored by a feed.
        if (active) setEvents(mergeCalendarSources({ base: rows, icloud: appleRows, feeds: feedRows }));
      } catch (e) {
        if (active) {
          setError(e.message || 'Events could not load.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
    // feedKey carries the feed list's content; `feeds` is derived from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstDay, lastDay, revision, feedKey]);
  const saveFeeds = async next => {
    await updateUiPreferences('calendar', {
      feeds: next
    });
  };
  const brokenFeeds = feeds.filter(f => feedHealth[f.id] && !feedHealth[f.id].ok);
  // Calendar events plus the To Do tasks the user has time-blocked.
  const items = useMemo(() => [...events, ...planner.items], [events, planner.items]);
  const selectedEvents = useMemo(() => eventsForDay(items, selected), [items, selected]);
  const timeGrid = view !== 'Month';
  const toggleTask = id => {
    const task = planner.tasks.find(t => t.id === id);
    if (task) planner.toggleDone(task);
  };
  const snapTask = (task, mins) => {
    const now = new Date();
    if (loading || error || notice || brokenFeeds.length) {
      toast({ tone: 'info', message: 'Wait for all calendars to load or choose a time manually.' });
      return;
    }
    if (dateKey(days.at(-1)) < dateKey(now)) {
      toast({ tone: 'info', message: 'Go to today or a future date to find a free slot.' });
      return;
    }
    const from = selected > now ? new Date(selected.getFullYear(), selected.getMonth(), selected.getDate()) : now;
    const slot = planner.snapToNextFree(task, items, { mins, from });
    if (slot) choose(slot);
  };
  const openTask = (task, mins = 30) => {
    const block = planner.items.find(i => i.task_id === task.id);
    setDetail(block || {
      kind: 'task',
      task_id: task.id,
      title: task.title,
      priority: task.priority,
      due_date: task.due_date,
      calendar: 'To Do',
      color: 'var(--accent)',
      unplaced: true,
      mins
    });
  };
  const providers = writableCalendarProviders(status, icloudStatus);
  const writable = providers.length > 0;
  const openEvent = e => canEditEvent(e) ? setEditing({ event: e }) : setDetail(e);
  const createAt = (date, startMin, mins) => setEditing({ draft: newDraft(date, { startMin, mins }) });
  const newEvent = () => {
    const now = new Date();
    const next = Math.min(22 * 60 + 30, Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 30) * 30);
    createAt(selected, sameDate(selected, now) ? next : 9 * 60);
  };
  useEffect(() => {
    if (params.get('action') !== 'new' || (loading && !writable)) return;
    if (writable) newEvent();
    else setSettingsPanel('sources');
    const next = new URLSearchParams(params);
    next.delete('action');
    setParams(next, { replace: true });
  }, [params, setParams, loading, writable, selected]);
  const saved = refreshCalendarEvents;
  const closeSettings = () => {
    setSettingsPanel(null);
    setGoogleMessage('');
  };
  const choose = date => {
    setSelected(date);
    if (!days.some(d => sameDate(d, date))) setCursor(date);
  };
  const move = direction => {
    const next = moveCalendar(cursor, direction, view);
    setCursor(next);
    setSelected(next);
  };
  const panHandlers = {
    onPointerDownCapture(e) {
      const sheet = e.target.closest('.calendar-sheet');
      if (e.button !== 1 || !sheet) return;
      e.preventDefault();
      e.stopPropagation();
      pan.current = { id: e.pointerId, x: e.clientX, sheet, scroll: sheet.scrollLeft };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e) {
      const g = pan.current;
      if (g?.id === e.pointerId) g.sheet.scrollLeft = g.scroll + g.x - e.clientX;
    },
    onPointerUp(e) {
      const g = pan.current;
      if (g?.id !== e.pointerId) return;
      const remaining = g.x - e.clientX - (g.sheet.scrollLeft - g.scroll);
      pan.current = null;
      if (Math.abs(remaining) >= 48) move(Math.sign(remaining));
    },
    onLostPointerCapture() { pan.current = null; },
    onAuxClick(e) { if (e.button === 1 && e.target.closest('.calendar-sheet')) e.preventDefault(); },
  };
  const today = () => {
    const now = new Date();
    setCursor(now);
    setSelected(now);
  };
  const keyboard = (event, date) => {
    const offset = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7
    }[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
    choose(next);
    requestAnimationFrame(() => grid.current?.querySelector(`[data-date="${dateKey(next)}"]`)?.focus());
  };
  const rangeLabel = () => {
    const a = days[0], b = days.at(-1);
    const m = d => d.toLocaleDateString([], {
      month: 'short'
    });
    return a.getMonth() === b.getMonth() ? `${m(a)} ${a.getDate()} – ${b.getDate()}` : `${m(a)} ${a.getDate()} – ${m(b)} ${b.getDate()}`;
  };
  const connectedCalendars = [...new Map(events.filter(e => e.source === 'icloud' || e.source === 'google').map(e => [`${e.source}:${e.cal_id}`, {
    id: `${e.source}:${e.cal_id}`,
    name: e.calendar,
    color: e.color
  }])).values()];
  const legend = [...connectedCalendars, ...feeds.map(f => ({
    id: f.id,
    name: feedName(f),
    color: f.color
  })), ...(planner.items.length || planner.unscheduled.length ? [{
    id: 'tasks',
    name: 'To Do blocks',
    color: 'var(--accent)',
    dashed: true
  }] : [])];
  const sources = [
    { id: 'google', icon: 'ti-brand-google', name: 'Google Calendar', detail: status.connected ? status.email || 'Connected' : 'Connect account' },
    { id: 'icloud', icon: 'ti-brand-apple', name: 'iCloud', detail: icloudStatus.connected ? icloudStatus.username || 'Connected' : 'Connect account' },
    { id: 'feeds', icon: 'ti-rss', name: 'iCal feeds', detail: feeds.length ? `${feeds.length} subscribed` : 'Add a read-only subscription' },
  ];
  return <section className="calendar-page fade-in" aria-label="Calendar">
    {!expanded && <header className="calendar-toolbar">
      <div className="calendar-period">
        <h1 aria-live="polite" key={view + firstDay}>
          {view === 'Week' ? rangeLabel() : cursor.toLocaleDateString([], { month: 'long', day: view === 'Day' ? 'numeric' : undefined })}{' '}
          <span>{(view === 'Week' ? days.at(-1) : cursor).getFullYear()}</span>
        </h1>
        <div className="period-step">
          <button className="btn btn--ghost btn--icon" aria-label={`Previous ${view.toLowerCase()}`} onClick={() => move(-1)}><i className="ti ti-chevron-left" /></button>
          <button className="btn btn--ghost" onClick={today}>Today</button>
          <button className="btn btn--ghost btn--icon" aria-label={`Next ${view.toLowerCase()}`} onClick={() => move(1)}><i className="ti ti-chevron-right" /></button>
        </div>
      </div>
      <div className="calendar-controls">
        <div className="segmented" role="group" aria-label="Calendar view">
          {['Day', 'Week', 'Month'].map(v => <button key={v} aria-pressed={view === v} className={view === v ? 'active' : ''} onClick={() => {
            setCursor(selected);
            setView(v);
          }}>{v}</button>)}
        </div>
        {writable && <button className="btn btn--accent calendar-new" onClick={newEvent} aria-label="New event"><i className="ti ti-plus" /><span>New event</span></button>}
        <button className="btn btn--ghost btn--icon" aria-label="Calendar settings" title="Calendar settings" onClick={() => setSettingsPanel('sources')}><i className="ti ti-settings" /></button>
        <button className={`btn btn--ghost calendar-tray-toggle ${tray ? 'on' : ''}`} aria-pressed={tray} onClick={() => setTray(t => !t)}>
          <i className="ti ti-layout-sidebar-right" /> Tasks
        </button>
        <button className="btn btn--ghost btn--icon calendar-mobile-full" aria-label="Full task view" onClick={toggleFull}><i className="ti ti-arrows-maximize" /></button>
      </div>
    </header>}
    {error && <div className="calendar-error" role="alert">{error}<button className="btn btn--sm" onClick={saved}>Retry</button></div>}
    {!error && notice && <div className="calendar-error" role="status"><span>{notice}</span></div>}
    {!error && brokenFeeds.length > 0 && <div className="calendar-error" role="alert"><span>{brokenFeeds.map(f => `${feedName(f)}: ${feedHealth[f.id].error}`).join(' · ')}</span><button className="btn btn--sm" onClick={() => setSettingsPanel('feeds')}>Feeds</button></div>}
    <div {...panHandlers} className={`calendar-workspace ${expanded ? 'tasks-full' : tray ? 'with-tasks' : 'tasks-hidden'}`}>
    {!expanded && (timeGrid ? <div className={`calendar-layout calendar-layout--week ${view === 'Day' ? 'single-day' : ''}`}>
      <div className="calendar-sheet" aria-busy={loading}>
        <CalendarWeekGrid grid={hours} days={days} events={items} selected={selected} onSelect={choose} onOpen={openEvent} onCreateAt={writable ? createAt : undefined} loading={loading} drag={drag} setDrag={setDrag} onDropTask={(id, date, startMin, mins) => planner.place(id, new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, startMin), mins)} onResizeTask={planner.resize} onToggleTask={toggleTask} onUnscheduleTask={planner.unschedule} />
      </div>
    </div> : <div className="calendar-layout calendar-layout--month"><div className="calendar-sheet" aria-busy={loading}><div className="calendar-weekdays">{weekdays.map(day => <span key={day}>{day}</span>)}</div><div className="calendar-dates" ref={grid}>
      {days.map(date => {
            const list = eventsForDay(items, date),
              chosen = sameDate(date, selected),
              limit = 2;
            return <button key={dateKey(date)} data-date={dateKey(date)} className={`calendar-date ${date.getMonth() !== cursor.getMonth() ? 'outside' : ''} ${sameDate(date, new Date()) ? 'today' : ''} ${chosen ? 'selected' : ''}`} aria-pressed={chosen} tabIndex={chosen ? 0 : -1} aria-label={`${date.toLocaleDateString([], {
              dateStyle: 'full'
            })}, ${list.length} events`} onClick={() => choose(date)} onKeyDown={e => keyboard(e, date)}><span className="calendar-day-number">{date.getDate()}</span><span className="calendar-cell-events">{list.slice(0, limit).map(e => <span className="calendar-cell-event" key={`${e.cal_id || ''}-${e.id}`} style={{
                  '--event-color': e.color || 'var(--accent)'
                }}><i style={{
                    background: e.color || 'var(--accent)'
                  }} /><span>{e.title || 'Untitled event'}</span></span>)}{list.length > limit && <small>+{list.length - limit} more</small>}</span>{list.length > 0 && <span className="calendar-mobile-dot" />}</button>;
          })}
    </div></div><aside className="calendar-agenda"><header><span>{selected.toLocaleDateString([], {
              weekday: 'long'
            })}</span><h2>{selected.toLocaleDateString([], {
              month: 'long',
              day: 'numeric'
            })}</h2>{writable && <button className="btn btn--sm calendar-agenda-add" onClick={newEvent} aria-label="Add an event on this day"><i className="ti ti-plus" /> Add</button>}</header><div className="calendar-agenda-events" aria-live="polite">{loading ? <p className="calendar-empty">Loading events…</p> : error ? <p className="calendar-empty">Events are unavailable.</p> : !selectedEvents.length ? <div className="calendar-empty"><i className="ti ti-sun" /><p>No events scheduled.</p></div> : selectedEvents.map(e => <button className="calendar-agenda-event" key={`${e.cal_id || ''}-${e.id}`} style={{
            '--event-color': e.color || 'var(--accent)'
          }} onClick={() => openEvent(e)}><time>{eventTime(e)}</time><strong>{e.title || 'Untitled event'}</strong>{e.calendar && <span>{e.calendar}</span>}</button>)}</div></aside></div>)}
      <TaskTray planner={planner} drag={drag} setDrag={setDrag} onSnap={snapTask} onOpenTask={openTask}
        expanded={expanded} onExpand={toggleFull} canDrag={timeGrid && !expanded} />
    </div>
    {detail && (detail.kind === 'task' ? <TaskBlockDetail item={detail} planner={planner} onSnap={snapTask} onClose={() => setDetail(null)} /> : <Modal title={detail.title || 'Event'} onClose={() => setDetail(null)}><div className="calendar-detail"><p>{allDay(detail) ? detail.starts_at.slice(0, 10) : new Date(detail.starts_at).toLocaleDateString([], {
            dateStyle: 'full'
          })}</p><p>{eventTime(detail)}</p>{detail.location && <p><i className="ti ti-map-pin" /> {detail.location}</p>}{detail.calendar && <p>{detail.calendar}</p>}{detail.notes && <p className="calendar-detail-notes">{detail.notes}</p>}{detail.source === 'icloud' && <p className="calendar-detail-note"><i className="ti ti-lock" /> {detail.recurring ? 'Repeating event: edit it in Apple Calendar.' : 'This iCloud calendar is read-only.'}</p>}{detail.html_link && /^https:\/\//.test(detail.html_link) && <a className="btn" href={detail.html_link} target="_blank" rel="noopener noreferrer">Open event ↗</a>}</div></Modal>)}
    {settingsPanel === 'sources' && <Modal title="Calendar settings" onClose={closeSettings} footer={
      <button type="button" className="btn btn--ghost btn--sm" disabled={loading} onClick={saved}>
        <i className="ti ti-refresh" aria-hidden="true" /> {loading ? 'Refreshing…' : 'Refresh events'}
      </button>
    }>
      <div className="calendar-settings">
        <fieldset className="calendar-hours" disabled={savingHours}>
          <legend>Day and week display hours</legend>
          {['start', 'end'].map(key => <label key={key}>{key === 'start' ? 'From' : 'Until'}
            <select className="select" aria-label={key === 'start' ? 'Start hour' : 'End hour'} value={hours[key]} onChange={e => saveHours({ [key]: Number(e.target.value) })}>
              {Array.from({ length: 25 }, (_, h) => h).filter(h => key === 'start' ? h < hours.end : h > hours.start)
                .map(h => <option key={h} value={h}>{h === 24 ? 'Midnight (end of day)' : new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</option>)}
            </select>
          </label>)}
        </fieldset>
        {!writable && !loading && <p>Connect a writable Google or iCloud calendar to create events.</p>}
        {sources.map((source, index) => <button key={source.id} type="button" className="btn btn--ghost calendar-settings-row" autoFocus={index === 0} onClick={() => setSettingsPanel(source.id)}>
          <i className={`ti ${source.icon}`} aria-hidden="true" />
          <span><strong>{source.name}</strong><small>{source.detail}</small></span>
          <i className="ti ti-chevron-right" aria-hidden="true" />
        </button>)}
        {legend.length > 0 && <div className="calendar-legend" role="group" aria-label="Calendar colors">
          {legend.map(l => <span key={l.id} className={l.dashed ? 'dashed' : ''} style={{ '--event-color': l.color }}><i />{l.name}</span>)}
        </div>}
      </div>
    </Modal>}
    {settingsPanel === 'feeds' && <CalendarFeeds feeds={feeds} health={feedHealth} onSave={saveFeeds} onClose={closeSettings} />}
    {settingsPanel === 'google' && <CalendarGoogle status={status} message={googleMessage} onDisconnected={() => {
      setStatus({ ...status, connected: false, writable: false, email: null });
      setEvents(current => current.filter(e => e.source !== 'google'));
      saved();
    }} onClose={closeSettings} />}
    {settingsPanel === 'icloud' && <CalendarICloud status={icloudStatus} onChanged={next => {
      setIcloudStatus(next);
      saved();
    }} onClose={closeSettings} />}
    {editing && <CalendarEventEditor event={editing.event} draft={editing.draft} providers={providers} onSaved={saved} onClose={() => setEditing(null)} />}
  </section>;
}
