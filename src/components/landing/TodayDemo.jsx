import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { HOURS, LEAD, MESSAGES, SPAN, clock, dropSlot, minuteOf, newTask, nextSlot, nudge, readTask, replyTitle } from '../../lib/landingDemo.js';
import { useInView } from '../../lib/useInView.js';
import { useMediaQuery } from '../../lib/useMediaQuery.js';
import DayGrid from './DayGrid.jsx';
import InboxList from './InboxList.jsx';
import QuickSend from './QuickSend.jsx';
import TaskShelf from './TaskShelf.jsx';

const OPENING = 'Send Marcus the quote !high';

/** Moves an element from where it was sent to where it landed. */
function fly(element, from) {
  const to = element.getBoundingClientRect();
  element.animate?.([
    { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`, opacity: 0.5, zIndex: 9 },
    { transform: 'none', opacity: 1, zIndex: 9 },
  ], { duration: 560, easing: 'cubic-bezier(.22, .8, .2, 1)' });
}

export default function TodayDemo({ ready }) {
  const root = useRef(null);
  const grid = useRef(null);
  const origins = useRef(new Map()); // task id → where it was on screen before this change
  const script = useRef(null);
  const count = useRef(0);
  const release = useRef(null);
  const follow = useRef(null); // the task that keeps keyboard focus after it moves
  const day = useMemo(() => new Date(), []);
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const seen = useInView(root);
  const [tasks, setTasks] = useState([]);
  const [text, setText] = useState('');
  const [leads, setLeads] = useState([]);
  const [drag, setDrag] = useState(null);
  const [status, setStatus] = useState('');
  const live = useRef(tasks);
  live.current = tasks;

  const rectOf = (selector) => root.current?.querySelector(selector)?.getBoundingClientRect();
  const change = (id, patch) => setTasks((list) => list.map((task) => (task.id === id ? { ...task, ...patch } : task)));
  const add = useCallback((fields, from) => {
    const id = `task-${count.current += 1}`;
    if (from) origins.current.set(id, from);
    setTasks((list) => [...list, newTask({ id, ...fields })]);
    return id;
  }, []);
  const place = useCallback((id) => {
    const task = live.current.find((item) => item.id === id);
    const start = nextSlot(live.current, id, day);
    if (!task) return;
    if (!start) { setStatus('Today is full. Drag the task where you want it.'); return; }
    const from = rectOf(`[data-task="${id}"]`);
    if (from) origins.current.set(id, from);
    change(id, { start, today: true });
    setStatus(`${task.title} is planned for ${clock(minuteOf(start))}.`);
  }, [day]);
  const send = useCallback((line) => {
    const task = readTask(line, day);
    if (!task) return null;
    setText('');
    setStatus(`${task.title} added${task.today ? '' : ` for ${task.due}`}.`);
    return add(task, rectOf('.lp-send input'));
  }, [add, day]);
  const reply = useCallback((message) => {
    setStatus(`Task added: reply to ${message.from}.`);
    return add({ title: replyTitle(message), from: message.id }, rectOf(`[data-message="${message.id}"]`));
  }, [add]);

  useLayoutEffect(() => {
    if (!still) {
      for (const [id, from] of origins.current) {
        const element = root.current.querySelector(`[data-task="${id}"]`);
        if (element) fly(element, from);
      }
    }
    origins.current.clear();
    if (follow.current) root.current.querySelector(`[data-task="${follow.current}"] :is(.lp-grip, .lp-plan)`)?.focus({ preventScroll: true });
    follow.current = null;
  }, [tasks, still]);

  // The page sends two tasks by itself, once. The first click, key or drag hands over control.
  useEffect(() => {
    if (!ready || !seen || script.current) return undefined;
    if (still) {
      script.current = 'done';
      const quote = newTask({ id: 'sample-quote', ...readTask(OPENING, day) });
      quote.start = nextSlot([], quote.id, day);
      const dana = newTask({ id: 'sample-dana', title: replyTitle(MESSAGES[0]), from: MESSAGES[0].id });
      dana.start = nextSlot([quote], dana.id, day);
      setTasks([quote, dana]);
      return undefined;
    }
    let timer;
    let last;
    const steps = [
      ...Array.from(OPENING, (_, i) => [i ? 34 : 900, () => setText(OPENING.slice(0, i + 1))]),
      [420, () => { last = send(OPENING); }], [900, () => place(last)],
      [900, () => { last = reply(MESSAGES[0]); }], [900, () => place(last)],
    ];
    const next = () => {
      const step = steps.shift();
      if (!step) { script.current = 'done'; return; }
      timer = setTimeout(() => { step[1](); next(); }, step[0]);
    };
    script.current = () => { clearTimeout(timer); script.current = 'done'; setText((value) => (OPENING.startsWith(value) ? '' : value)); };
    next();
    return () => { clearTimeout(timer); if (script.current !== 'done') script.current = null; };
  }, [ready, seen, still, day, send, reply, place]);
  const takeOver = () => {
    if (typeof script.current === 'function') script.current();
    else if (!script.current) script.current = 'done';
  };

  const startDrag = (event, task) => {
    if (event.button) return;
    const box = event.currentTarget.getBoundingClientRect();
    const grab = task.start ? event.clientY - box.top : 12;
    const [x, y] = [event.clientX, event.clientY];
    let start = null;
    let moved = false;
    const move = (e) => {
      if (!moved && Math.hypot(e.clientX - x, e.clientY - y) < 5) return;
      moved = true;
      const area = grid.current.getBoundingClientRect();
      const inside = e.clientX > area.left && e.clientX < area.right && e.clientY > area.top - 24 && e.clientY < area.bottom + 24;
      start = inside ? dropSlot(live.current, task.id, day, HOURS.start * 60 + ((e.clientY - grab - area.top) / area.height) * SPAN) : null;
      setDrag({ id: task.id, start, x: e.clientX, y: e.clientY, title: task.title });
    };
    const stop = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', stop);
      setDrag(null);
    };
    const up = () => {
      stop();
      if (!start) return;
      change(task.id, { start, today: true });
      setStatus(`${task.title} moved to ${clock(minuteOf(start))}.`);
    };
    release.current = stop;
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', stop);
  };
  useEffect(() => () => release.current?.(), []);

  const shown = drag?.start ? tasks.map((task) => (task.id === drag.id ? { ...task, start: drag.start } : task)) : tasks;
  return (
    <div className="lp-today lp-panel" ref={root} onPointerDownCapture={takeOver} onKeyDownCapture={takeOver}>
      <QuickSend text={text} day={day} onText={setText} onSend={send} />
      <div className="lp-today-body">
        <section className="lp-day" aria-label="Calendar">
          <header>
            <h2>{day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
            <span>Sample day</span>
          </header>
          <TaskShelf tasks={shown.filter((task) => !task.start)} onPlace={(id) => { follow.current = id; place(id); }} onDrag={startDrag} />
          <DayGrid day={day} tasks={shown} dragging={drag?.id} grid={grid} onDrag={startDrag}
            onNudge={(task, by) => {
              const start = nudge(task.start, by, day);
              change(task.id, { start });
              setStatus(`${task.title} moved to ${clock(minuteOf(start))}.`);
            }}
            onDone={(task) => change(task.id, { done: !task.done })}
            onReturn={(task) => { follow.current = task.id; change(task.id, { start: null }); setStatus(`${task.title} is back in your list.`); }} />
        </section>
        <InboxList messages={MESSAGES} taken={tasks.map((task) => task.from)} leads={leads} onTask={reply}
          onLead={(message) => {
            setLeads((list) => [...list, message.id]);
            setStatus(`${message.from} is now a lead${message.from === LEAD.name ? '. Follow the deal further down' : ''}.`);
          }} />
      </div>
      <p className="lp-status" role="status">{status || 'Nothing here is saved or sent.'}</p>
      {drag && !drag.start && <span className="lp-carry" style={{ left: drag.x, top: drag.y }} aria-hidden="true">{drag.title}</span>}
    </div>
  );
}
