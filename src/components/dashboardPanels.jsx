import { CodexUsage, ClaudeUsage } from './AgentUsage.jsx';
// ============================================================
// CTRLpanel — Dashboard panel registry
//
// Every panel is self-contained: it fetches its own per-user data and renders
// directly onto the column surface (no per-widget Card — the dashboard is
// card-less by design). Each receives `cfg` (its saved per-instance settings)
// and `onCfg(patch)` to persist changes alongside the layout.
//
// Add a panel here and it automatically appears in the "Add panel" picker.
// ============================================================
import { createContext, useContext, useState, useEffect, useId, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import KnowledgePanel from './KnowledgePanel.jsx';
import DayPlanPanel from './DayPlanPanel.jsx';
import { useTaskPlannerFor } from '../lib/useTaskPlanner.js';
import TaskQuickAdd from './TaskQuickAdd.jsx';
import FinancePanel from './FinancePanel.jsx';
import NutritionPanel from './NutritionPanel.jsx';
import RoomControlPanel from './RoomControlPanel.jsx';
import DrivePanel from './DrivePanel.jsx';
import DashboardCalls from './DashboardCalls.jsx';
import NextTaskPanel from './NextTaskPanel.jsx';
import NutritionMacrosPanel from './NutritionMacrosPanel.jsx';
import InstagramPanel from './InstagramPanel.jsx';
import XPanel from './XPanel.jsx';
import TikTokPanel from './TikTokPanel.jsx';
import '../styles/dashboardOptions.css';
import '../styles/fitness.css';
import {
  LineChart, Line, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { useAuth } from './AuthProvider.jsx';
import { useToast } from './Toaster.jsx';
import { useMasterController } from './MasterController.jsx';
import { projectForTask, todoColumnPath } from '../lib/links.js';
import { planMyDayPrompt } from '../lib/prompts.js';
import { projectSignals } from '../lib/projectsOverview.js';
import { useWorkspace } from './WorkspaceProvider.jsx';
import { useRows, useCrud } from '../lib/useData.js';
import { useTaskDragSource } from '../lib/useTaskDragSource.js';
import { finance, youtube } from '../lib/api.js';
import { KANBAN_COLUMNS, SUPPLEMENT_TIMINGS } from '../lib/mockData.js';
import { planByDay, dayPlan, dayKeyFor, dayLabel, setsReps } from '../lib/fitnessPlan.js';
import {
  relativeDay, formatDate, parseLocalDate, currency, percent, compactCurrency, compactNumber, number, lifeStats, channelLabel,
} from '../lib/helpers.js';
import { RANGES, computeTrend, recentDays, dayKey, currentStreak } from '../lib/habits.js';
import { parseCapture, taskRowFromCapture, doneColumn, readCaptureBoard, writeCaptureBoard } from '../lib/commandPalette.js';
import { primaryBoard } from '../lib/boards.js';

const todayKey = () => dayKey(new Date());
const TIP = { background: 'var(--bg-elevated)', border: '0.5px solid var(--border-bright)', borderRadius: 8, fontSize: 12 };

const PRIORITY_RANK = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
const PRIORITY_COLOR = { Urgent: '#ef4444', High: '#f59e0b', Medium: '#3b82f6', Low: '#10b981' };
const byPriority = (a, b) =>
  (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) ||
  String(a.created_at || '').localeCompare(String(b.created_at || ''));

/* ---------- shared bits ---------- */
function PanelTitle({ children, to }) {
  const navigate = useNavigate();
  if (!to) return <div className="dash2-panel-title">{children}</div>;
  return (
    <button className="dash2-panel-title dash2-link" onClick={() => navigate(to)}>{children}</button>
  );
}
const Empty = ({ children }) => <div className="dash2-empty">{children}</div>;

// Marks a task row that already has a time on the Day Plan (dragging it again moves it).
function PlannedMark({ at }) {
  if (!at) return null;
  const when = at.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return <i className="ti ti-clock dash2-planned" title={`On your Day Plan · ${when}`} aria-label={`Planned for ${when}`} />;
}

/* ============================================================
   Tasks
   ============================================================ */
// One optimistic task list per dashboard, including during cross-column moves.
const TaskContext = createContext(null);

export function DashboardTasks({ children }) {
  const tasks = useCrud('tasks');
  return <TaskContext.Provider value={tasks}>{children}</TaskContext.Provider>;
}

function SchedulePanel(props) {
  const tasks = useContext(TaskContext);
  const { todoBoards } = useWorkspace();
  const planner = useTaskPlannerFor(tasks, todoBoards);
  return <DayPlanPanel {...props} planner={planner} />;
}

// The one task board every dashboard panel reads from (see lib/boards.js).
function usePrimaryBoard() {
  const { user } = useAuth();
  const { todoBoards, projects } = useWorkspace();
  const { rows: taskRows } = useContext(TaskContext);
  const tasks = useMemo(() => taskRows.filter((t) => t.user_id === user?.id), [taskRows, user?.id]);
  const board = useMemo(
    () => primaryBoard(todoBoards.rows.filter((b) => b.user_id === user?.id), { tasks, projects: projects.rows }),
    [todoBoards.rows, user?.id, tasks, projects.rows]
  );
  const columns = board?.columns?.length ? board.columns : KANBAN_COLUMNS;
  return { board, columns, tasks: board ? tasks.filter((t) => t.board_id === board.id) : [] };
}

const isDoneTask = (t, board) => {
  const col = t.column_name || '';
  return /^done$/i.test(col.trim()) || col === doneColumn(board);
};

function TaskRow({ t, board, meta, plan }) {
  const navigate = useNavigate();
  return (
    <button className={`dash2-task ${plan.rowClass(t)}`} onClick={() => navigate(board ? todoColumnPath(board.id, t.column_name, t.id) : '/calendar?view=tasks')} title={`${t.title}
Drag onto the Day Plan to give it a time`} {...plan.dragProps(t)}>
      <span className="dash2-dot" style={{ background: PRIORITY_COLOR[t.priority] || 'var(--text-secondary)' }} />
      <span className="dash2-task-title">{t.title}</span>
      <PlannedMark at={plan.plannedAt(t)} />
      {meta && <span className="dash2-task-meta">{meta}</span>}
    </button>
  );
}

// One column of the task board, with quick add.
function BoardPanel({ cfg = {}, onCfg = () => {} }) {
  const plan = useTaskDragSource();
  const { board, columns, tasks } = usePrimaryBoard();
  const column = columns.includes(cfg.column) ? cfg.column : columns[0];
  const items = tasks.filter((t) => (t.column_name || columns[0]) === column).sort(byPriority);

  return (
    <>
      <div className="dash2-panel-head dash2-panel-head--task">
        <select
          className="dash2-select"
          aria-label="Task column"
          value={column}
          onChange={(e) => onCfg({ column: e.target.value })}
          disabled={!board}
        >
          {columns.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <span className="dash2-count">{items.length}</span>
      </div>
      {board && <TaskQuickAdd board={board} column={column} />}
      <div className="dash2-tasks">
        {!board ? (
          <Empty>Create a task board in Calendar to show it here.</Empty>
        ) : items.length === 0 ? (
          <Empty>Nothing in {column}.</Empty>
        ) : (
          items.map((t) => <TaskRow key={t.id} t={t} board={board} plan={plan} meta={t.due_date && relativeDay(t.due_date)} />)
        )}
      </div>
    </>
  );
}

// Every open Urgent / High task on the board, whatever column it sits in.
function HighPriorityPanel() {
  const plan = useTaskDragSource();
  const { board, tasks } = usePrimaryBoard();
  const items = tasks
    .filter((t) => (t.priority === 'Urgent' || t.priority === 'High') && !isDoneTask(t, board))
    .sort((a, b) => byPriority(a, b) || String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')));

  return (
    <>
      <div className="dash2-panel-head">
        <PanelTitle to={board ? `/calendar/board/${board.id}` : '/calendar/board'}>High Priority</PanelTitle>
        <span className="dash2-count">{items.length}</span>
      </div>
      <div className="dash2-tasks">
        {!board ? (
          <Empty>Create a task board in Calendar to show it here.</Empty>
        ) : items.length === 0 ? (
          <Empty>No high-priority tasks open.</Empty>
        ) : (
          items.map((t) => (
            <TaskRow
              key={t.id}
              t={t}
              board={board}
              plan={plan}
              meta={[t.column_name, t.due_date && relativeDay(t.due_date)].filter(Boolean).join(' · ')}
            />
          ))
        )}
      </div>
    </>
  );
}

// Everything due soon across every board, soonest first.
function UpcomingTasksPanel({ hasToday, cfg = {}, onCfg = () => {} }) {
  const navigate = useNavigate();
  const plan = useTaskDragSource();
  const { user } = useAuth();
  const { rows: taskRows } = useContext(TaskContext);
  const tasks = taskRows.filter((t) => t.user_id === user?.id);
  const { todoBoards } = useWorkspace();
  const boards = new Map(todoBoards.rows.map(board => [board.id, board]));
  const days = Number(cfg.days) || 14;
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  const end = new Date(cutoff);
  end.setDate(end.getDate() + days);

  const items = tasks
    .filter(t => t.due_date && !isDoneTask(t, boards.get(t.board_id)))
    .filter((t) => {
      const d = parseLocalDate(t.due_date);
      return d <= end && (!hasToday || d > cutoff);
    })
    .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))
    .slice(0, 12);

  const overdue = items.filter((t) => parseLocalDate(t.due_date) < cutoff).length;

  return (
    <>
      <div className="dash2-panel-head">
        <PanelTitle to="/calendar?view=tasks">{hasToday ? 'Upcoming' : 'Due soon'}</PanelTitle>
        <div className="segmented segmented--xs">
          {[7, 14, 30].map((d) => (
            <button key={d} className={days === d ? 'active' : ''} onClick={() => onCfg({ days: d })}>{d}d</button>
          ))}
        </div>
      </div>
      {overdue > 0 && <div className="dash2-invest-row" style={{ marginBottom: 4 }}><span className="text-red">{overdue} overdue</span></div>}
      <div className="dash2-tasks">
        {items.length === 0 ? (
          <Empty>No upcoming deadlines.</Empty>
        ) : (
          items.map((t) => {
            const late = parseLocalDate(t.due_date) < cutoff;
            return (
              <button className={`dash2-task ${plan.rowClass(t)}`} key={t.id} onClick={() => navigate(t.board_id ? todoColumnPath(t.board_id, t.column_name, t.id) : '/calendar?view=tasks')} title={`${t.title}\nDrag onto the Day Plan to give it a time`} {...plan.dragProps(t)}>
                <span className="dash2-dot" style={{ background: PRIORITY_COLOR[t.priority] || 'var(--text-secondary)' }} />
                <span className="dash2-task-title">{t.title}</span>
                <PlannedMark at={plan.plannedAt(t)} />
                <span className={`dash2-task-meta ${late ? 'text-red' : ''}`}>{relativeDay(t.due_date)}</span>
              </button>
            );
          })
        )}
      </div>
    </>
  );
}

/* ============================================================
   Health
   ============================================================ */
function WeightPanel({ cfg = {}, onCfg = () => {} }) {
  const { rows } = useRows('weight_logs', [], 'logged_at');
  const days = Number(cfg.days) || 90;
  const cutoff = Date.now() - days * 86400000;
  const data = rows
    .filter((r) => r.logged_at && new Date(r.logged_at).getTime() >= cutoff)
    .map((r) => ({ t: new Date(r.logged_at).getTime(), weight: Number(r.weight || 0) }))
    .sort((a, b) => a.t - b.t);

  const latest = data.at(-1)?.weight ?? 0;
  const first = data[0]?.weight ?? 0;
  const change = latest - first;

  return (
    <>
      <div className="dash2-panel-head">
        <PanelTitle to="/health#weight">Weight</PanelTitle>
        <div className="segmented segmented--xs">
          {[30, 90, 365].map((d) => (
            <button key={d} className={days === d ? 'active' : ''} onClick={() => onCfg({ days: d })}>{d === 365 ? '1y' : `${d}d`}</button>
          ))}
        </div>
      </div>
      {data.length === 0 ? (
        <Empty>Log your weight under Health → Weight.</Empty>
      ) : (
        <>
          <div className="dash2-invest-value">{latest.toFixed(1)} <span style={{ fontSize: 13 }}>lbs</span></div>
          {data.length > 1 && (
            <div className="dash2-invest-row">
              <span className={change <= 0 ? 'text-green' : 'text-red'}>
                {change > 0 ? '+' : ''}{change.toFixed(1)} lbs
              </span>
              <span className="dash2-invest-sep">·</span>
              <span className="list-row-meta">last {days === 365 ? 'year' : `${days} days`}</span>
            </div>
          )}
          {data.length > 1 && (
            <ResponsiveContainer width="100%" height={100}>
              <LineChart data={data} margin={{ top: 6, right: 4, left: -30, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <YAxis domain={['auto', 'auto']} hide />
                <Tooltip contentStyle={TIP} labelFormatter={(t) => formatDate(new Date(t))} formatter={(v) => [`${v} lbs`, 'Weight']} />
                <Line type="monotone" dataKey="weight" stroke="var(--accent)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </>
      )}
    </>
  );
}

function SupplementsPanel() {
  const { rows: supplements } = useRows('supplements', []);
  const enabled = supplements.filter((s) => s.enabled !== false);
  const groups = SUPPLEMENT_TIMINGS.map((timing) => ({
    timing,
    items: enabled.filter((s) => (s.timing || 'Morning') === timing),
  })).filter((g) => g.items.length);

  return (
    <>
      <PanelTitle to="/health#supplements">Today’s Stack</PanelTitle>
      {enabled.length === 0 ? (
        <Empty>No supplements assigned. Add them under Health → Supplements.</Empty>
      ) : (
        <div className="dash2-supps">
          {groups.map((g) => (
            <div className="dash2-supp-row" key={g.timing}>
              <span className="dash2-supp-timing">{g.timing}</span>
              <span className="dash2-supp-names">
                {g.items.map((s) => (s.dose ? `${s.name} (${s.dose})` : s.name)).join(', ')}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// Today's routine from the weekly plan (Health → Fitness): the split and each exercise's sets × reps.
function FitnessPanel() {
  const { rows: schedule, loading } = useRows('fitness_schedule', []);
  const byDay = planByDay(schedule);
  const today = dayKeyFor();
  const plan = dayPlan(byDay[today]);
  return (
    <>
      <div className="dash2-train-head">
        <PanelTitle to="/health#fitness">Today’s Training · {dayLabel(today)}</PanelTitle>
        {plan.planned && !plan.rest && <span className="dash2-fit-badge"><i className="ti ti-barbell" /> {plan.type}</span>}
      </div>
      {loading ? null : !plan.planned ? (
        <Empty>Nothing planned for today. Set up your week under Health → Fitness.</Empty>
      ) : plan.rest ? (
        <div className="dash2-fit">
          <span className="dash2-fit-badge dash2-fit-badge--rest"><i className="ti ti-bed" /> Rest day</span>
        </div>
      ) : plan.exercises.length === 0 ? (
        <Empty>{plan.type} day — add your exercises under Health → Fitness.</Empty>
      ) : (
        <ol className="dash2-train-list">
          {plan.exercises.map((ex) => (
            <li className="dash2-train-ex" key={ex.id}>
              <span className="dash2-train-name">{ex.name}{ex.weight ? <span className="muted"> · {ex.weight}</span> : null}</span>
              <span className="dash2-train-sets">{setsReps(ex)}</span>
            </li>
          ))}
        </ol>
      )}
      {!loading && plan.notes && <p className="dash2-train-next">{plan.notes}</p>}
    </>
  );
}

/* ============================================================
   Habits
   ============================================================ */
function HabitsGridPanel() {
  const { rows: habits } = useRows('habits', []);
  const logs = useCrud('habit_logs');
  const active = habits.filter((h) => h.active !== false);
  const days = recentDays(7);
  const logMap = {};
  logs.rows.forEach((l) => { logMap[`${l.habit_id}|${l.log_date}`] = l; });
  const isDone = (id, dk) => Boolean(logMap[`${id}|${dk}`]?.completed);
  const toggle = (id, dk) => {
    const ex = logMap[`${id}|${dk}`];
    if (ex) logs.remove(ex.id);
    else logs.add({ habit_id: id, log_date: dk, completed: true });
  };

  return (
    <>
      <PanelTitle to="/health#habits">Habits · This Week</PanelTitle>
      {active.length === 0 ? (
        <Empty>No habits yet.</Empty>
      ) : (
        <div className="dash2-habits">
          <div className="dash2-habit-row dash2-habit-head">
            <span />
            {days.map((d) => (
              <span className="dash2-habit-dow" key={dayKey(d)}>{d.toLocaleDateString('en-US', { weekday: 'narrow' })}</span>
            ))}
          </div>
          {active.map((h) => (
            <div className="dash2-habit-row" key={h.id}>
              <span className="dash2-habit-name" title={h.name}>{h.name}</span>
              {days.map((d) => {
                const dk = dayKey(d);
                const done = isDone(h.id, dk);
                return (
                  <button
                    key={dk}
                    className={`dash2-habit-cell ${done ? 'done' : ''}`}
                    onClick={() => toggle(h.id, dk)}
                    title={`${h.name} · ${dk}`}
                    aria-label={`Toggle ${h.name} on ${dk}`}
                  >
                    {done && <i className="ti ti-check" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function HabitsTrendPanel({ cfg = {}, onCfg = () => {} }) {
  const { rows: habits } = useRows('habits', []);
  const { rows: logs } = useRows('habit_logs', []);
  const range = RANGES.includes(cfg.range) ? cfg.range : '3M';
  const trend = useMemo(() => computeTrend({ logs, habits, chartHabit: 'all', range }), [logs, habits, range]);
  return (
    <>
      <div className="dash2-panel-head" style={{ marginBottom: 6 }}>
        <PanelTitle to="/health#habits">Consistency</PanelTitle>
        <div className="segmented segmented--xs">
          {RANGES.map((r) => (
            <button key={r} className={range === r ? 'active' : ''} onClick={() => onCfg({ range: r })}>{r}</button>
          ))}
        </div>
      </div>
      {trend.length === 0 ? (
        <Empty>Track habits to see your trend.</Empty>
      ) : (
        <ResponsiveContainer width="100%" height={130}>
          <LineChart data={trend} margin={{ top: 6, right: 6, left: -26, bottom: 0 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={10} interval="preserveStartEnd" minTickGap={24} tickLine={false} axisLine={false} />
            <YAxis stroke="var(--text-secondary)" fontSize={10} domain={[0, 100]} tickFormatter={(v) => `${v}%`} tickLine={false} axisLine={false} width={30} />
            <Tooltip contentStyle={TIP} formatter={(v) => [`${v}%`, 'Completion']} />
            <Line type="monotone" dataKey="rate" stroke="var(--accent)" strokeWidth={2} dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </>
  );
}

function LifePanel() {
  const { settings } = useAuth();
  const birthdate = settings?.birthdate || localStorage.getItem('ctrlpanel-birthdate');
  const stats = lifeStats(birthdate, settings?.life_expectancy || 90);
  return (
    <>
      <PanelTitle to="/health#habits">Life</PanelTitle>
      {!stats ? (
        <Empty>Set your birthdate on Habits → Life View.</Empty>
      ) : (
        <>
          <div className="dash2-invest-row" style={{ marginBottom: 6 }}>
            <span className="dash2-yt-num">{stats.ageYears} yrs</span>
            <span className="dash2-invest-sep">·</span>
            <span className="list-row-meta">{stats.pctLived.toFixed(1)}% lived</span>
          </div>
          <div className="progress"><div className="progress-fill" style={{ width: `${stats.pctLived}%` }} /></div>
          <div className="list-row-meta" style={{ marginTop: 6 }}>
            {stats.daysRemaining.toLocaleString()} days remaining (~{Math.round(stats.daysRemaining / 365)} yrs)
          </div>
        </>
      )}
    </>
  );
}

/* ============================================================
   Finance
   ============================================================ */
function ProjectsPanel() {
  const navigate = useNavigate();
  const { projects, todoBoards } = useWorkspace();
  const tasks = useContext(TaskContext);
  const active = projects.rows.filter(p => p.status !== 'Complete');
  const ready = !tasks.loading && !tasks.error && !todoBoards.loading && !todoBoards.error;
  const signals = ready ? projectSignals({
    projects: active.slice(0, 8), tasks: tasks.rows, boards: todoBoards.rows, today: todayKey(),
  }) : {};
  return (
    <>
      <div className="dash2-panel-head">
        <PanelTitle to="/projects">Projects</PanelTitle>
        <span className="dash2-count">{active.length}</span>
      </div>
      <div className="dash2-tasks">
        {active.length === 0 ? (
          <Empty>No active projects.</Empty>
        ) : (
          active.slice(0, 8).map(p => {
            const signal = signals[p.id];
            const linked = signal?.linked && p.status !== 'Paused';
            return <button className="dash2-task dash2-project" key={p.id} onClick={() => navigate(`/projects/${p.id}`)} title={p.name}>
              <i className="ti ti-folder" style={{ color: p.color || 'var(--text-secondary)' }} aria-hidden="true" />
              <span className="dash2-task-title">{p.name}</span>
              {linked && signal.overdue > 0 && <span className="dash2-late" title={signal.overdue + ' overdue'}>
                <i className="ti ti-clock-exclamation" aria-hidden="true" />{signal.overdue}<span className="sr-only"> overdue</span>
              </span>}
              <span className="dash2-task-meta">{linked ? signal.open + ' open' : p.status || 'Active'}</span>
            </button>;
          })
        )}
      </div>
    </>
  );
}

function CrmPanel() {
  const navigate = useNavigate();
  const { rows: contacts } = useRows('crm_contacts', []);
  const temps = ['Hot', 'Warm', 'Cold'];
  const colors = { Hot: '#ef4444', Warm: '#f59e0b', Cold: '#3b82f6' };
  const counts = temps.map((t) => ({ t, n: contacts.filter((c) => c.lead_temp === t).length }));
  const recent = [...contacts]
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, 4);

  return (
    <>
      <div className="dash2-panel-head">
        <PanelTitle to="/crm">Pipeline</PanelTitle>
        <span className="dash2-count">{contacts.length}</span>
      </div>
      {contacts.length === 0 ? (
        <Empty>No contacts yet.</Empty>
      ) : (
        <>
          <div className="dash2-yt-stats" style={{ marginBottom: 8 }}>
            {counts.map(({ t, n }) => (
              <div key={t}>
                <span className="dash2-yt-num" style={{ color: colors[t] }}>{n}</span>
                <span className="dash2-yt-lbl">{t}</span>
              </div>
            ))}
          </div>
          <div className="dash2-tasks">
            {recent.map((c) => (
              <div className="dash2-task" key={c.id} onClick={() => navigate('/crm')} title={c.business_name}>
                <span className="dash2-dot" style={{ background: colors[c.lead_temp] || 'var(--text-secondary)' }} />
                <span className="dash2-task-title">{c.business_name}</span>
                <span className="dash2-task-meta">{c.service || ''}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function YouTubePanel({ cfg = {}, onCfg = () => {} }) {
  // Channels come from the shared Socials list (one fetch for the whole app).
  const { socials } = useWorkspace();
  const status = { ready: socials.ready, channels: socials.channels, loaded: socials.loaded };
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const gradientId = useId();

  // Socials is modular, so pin this panel to one channel; add a second panel
  // for a second channel. Falls back to the first if the pinned one is gone.
  const first = status.channels.find((c) => c.id === cfg.channel_id) || status.channels[0];
  const firstId = first?.id;

  useEffect(() => {
    if (!firstId) return;
    let active = true;
    setErr(false);
    youtube.analytics(firstId, '28d')
      .then((d) => active && setData(d))
      .catch(() => active && setErr(true));
    return () => { active = false; };
  }, [firstId]);
  return (
    <>
      <div className="dash2-panel-head" style={{ marginBottom: 8 }}>
        <PanelTitle to={first ? `/socials/youtube/${first.id}` : '/socials'}>YouTube</PanelTitle>
        {status.channels.length > 1 && (
          <select className="dash2-select" value={firstId || ''} onChange={(e) => onCfg({ channel_id: e.target.value })}>
            {status.channels.map((c) => <option key={c.id} value={c.id}>{channelLabel(c)}</option>)}
          </select>
        )}
        {first && <span className="dash2-count"><i className="ti ti-users" /> {compactNumber(data?.channel?.subscribers ?? first.subscriber_count ?? 0)}</span>}
      </div>
      {!status.loaded ? (
        <Empty>Loading…</Empty>
      ) : !status.ready ? (
        <Empty>YouTube not configured on the server.</Empty>
      ) : !first ? (
        <Link className="btn btn--sm btn--accent" to="/socials"><i className="ti ti-brand-youtube" /> Connect channel</Link>
      ) : (
        <>
          <div className="dash2-yt-title">{channelLabel(first)}</div>
          {data?.totals ? (
            <>
              <div className="dash2-yt-stats">
                <div><span className="dash2-yt-num">{compactNumber(data.totals.views)}</span><span className="dash2-yt-lbl">views 28d</span></div>
                <div><span className={`dash2-yt-num ${data.totals.netSubs >= 0 ? 'text-green' : 'text-red'}`}>{data.totals.netSubs >= 0 ? '+' : ''}{number(data.totals.netSubs)}</span><span className="dash2-yt-lbl">subs 28d</span></div>
                <div><span className="dash2-yt-num">{number(data.totals.watchHours)}</span><span className="dash2-yt-lbl">watch hrs</span></div>
              </div>
              {data.series?.length > 0 && (
                <ResponsiveContainer width="100%" height={90}>
                  <AreaChart data={data.series} margin={{ top: 4, right: 4, left: -34, bottom: 0 }}>
                    <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--accent)" stopOpacity={0.3} /><stop offset="100%" stopColor="var(--accent)" stopOpacity={0} /></linearGradient></defs>
                    <YAxis hide domain={['auto', 'auto']} />
                    <Tooltip contentStyle={TIP} labelFormatter={() => ''} formatter={(v) => [number(v), 'Views']} />
                    <Area type="monotone" dataKey="views" stroke="var(--accent)" strokeWidth={2} fill={`url(#${gradientId})`} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </>
          ) : err || data ? (
            <Empty>Couldn’t load analytics. Open YouTube to retry.</Empty>
          ) : (
            <Empty>Loading analytics…</Empty>
          )}
        </>
      )}
    </>
  );
}

/* ============================================================
   Capture
   ============================================================ */
function QuickAddPanel({ cfg = {}, onCfg = () => {} }) {
  const { board, columns } = usePrimaryBoard();
  const column = columns.includes(cfg.column) ? cfg.column : columns[0];

  return (
    <>
      <div className="dash2-panel-head dash2-panel-head--wrap">
        <PanelTitle to="/calendar/board">Quick Add</PanelTitle>
      </div>
      {!board ? (
        <Empty>Create a task board in Calendar first.</Empty>
      ) : (
        <>
          <div className="dash2-panel-head dash2-panel-head--task">
            <select className="dash2-select" aria-label="Quick add column" value={column} onChange={(e) => onCfg({ column: e.target.value })}>
              {columns.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <TaskQuickAdd board={board} column={column} />
        </>
      )}
    </>
  );
}

/* ============================================================
   Today — what needs doing right now, actionable in place
   ============================================================ */
// Overdue + due-today tasks with one-click complete (Undo in the toast) and a
// capture box that understands "@fri" / "!high" and defaults to due today.
function TodayTasksPanel() {
  const navigate = useNavigate();
  const plan = useTaskDragSource();
  const toast = useToast();
  const { send } = useMasterController();
  const { projects, todoBoards: { rows: boardRows } } = useWorkspace();
  const tasks = useContext(TaskContext);
  const [text, setText] = useState('');
  const today = dayKey(new Date());
  const boards = boardRows.filter((b) => !String(b.id).startsWith('tmp-'));
  const boardById = Object.fromEntries(boards.map((b) => [b.id, b]));
  const isDone = t => isDoneTask(t, boardById[t.board_id]);

  const focus = tasks.rows
    .filter((t) => t.due_date && t.due_date <= today && !isDone(t))
    .sort(
      (a, b) =>
        (a.due_date < today ? 0 : 1) - (b.due_date < today ? 0 : 1) ||
        String(a.due_date).localeCompare(String(b.due_date)) ||
        byPriority(a, b)
    );
  const overdue = focus.filter((t) => t.due_date < today).length;

  const complete = (t) => {
    const from = t.column_name;
    tasks.patch(t.id, { column_name: doneColumn(boardById[t.board_id]) });
    toast({
      message: `Done: ${t.title}`,
      action: { label: 'Undo', onClick: () => tasks.patch(t.id, { column_name: from }) },
    });
  };

  const [saving, setSaving] = useState(false);
  const submit = async () => {
    const capture = parseCapture(text);
    if (!capture.title || saving) return;
    const board = boards.find((b) => b.id === readCaptureBoard()) || boards[0] || null;
    setSaving(true);
    try {
      const saved = await tasks.add(taskRowFromCapture(capture, board, today));
      if (!saved) return;
      if (board) writeCaptureBoard(board.id);
      setText(current => current === text ? '' : current);
    } finally { setSaving(false); }
  };

  return (
    <>
      <div className="dash2-panel-head">
        <PanelTitle to="/calendar?view=tasks">Today</PanelTitle>
        <span className="dash2-count">
          {focus.length > 0 && (overdue === focus.length ? `${overdue} overdue` : `${focus.length} left${overdue ? ` · ${overdue} overdue` : ''}`)}
        </span>
        <button className="dash2-ai" onClick={() => send(planMyDayPrompt())} title="Plan my day with the Master Controller" aria-label="Plan my day">
          <i className="ti ti-sparkles" />
        </button>
      </div>
      <div className="dash2-capture">
        <i className="ti ti-plus" aria-hidden="true" />
        <input
          className="input"
          placeholder="Add task…"
          aria-label="Add a task for today"
          aria-busy={saving}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => !e.nativeEvent.isComposing && e.key === 'Enter' && submit()}
        />
      </div>
      <div className="dash2-tasks dash2-tasks--tall">
        {focus.length === 0 ? (
          <Empty>Nothing due today.</Empty>
        ) : (
          focus.map((t) => {
            const project = projectForTask(t, projects.rows);
            return (
            <div className={`dash2-task ${plan.rowClass(t)}`} key={t.id} {...plan.dragProps(t)}>
              <button className="dash2-check" onClick={() => complete(t)} aria-label={`Mark done: ${t.title}`} title="Mark done">
                <i className="ti ti-check" />
              </button>
              <span className="dash2-dot" style={{ background: PRIORITY_COLOR[t.priority] || 'var(--text-secondary)' }} />
              <button
                className="dash2-task-title"
                onClick={() => navigate(t.board_id ? todoColumnPath(t.board_id, t.column_name, t.id) : '/calendar?view=tasks')}
                title={t.title}
              >
                {t.title}
              </button>
              {project && (
                <button className="dash2-chip" title={`Open project: ${project.name}`} onClick={() => navigate(`/projects/${project.id}`)}>
                  {project.name}
                </button>
              )}
              <PlannedMark at={plan.plannedAt(t)} />
              <span className={`dash2-task-meta ${t.due_date < today ? 'text-red' : ''}`}>{relativeDay(t.due_date)}</span>
            </div>
            );
          })
        )}
      </div>
    </>
  );
}

// Today's habits as a checklist with a progress bar and live streaks.
function TodayHabitsPanel() {
  const { rows: habits } = useRows('habits', []);
  const logs = useCrud('habit_logs');
  const today = dayKey(new Date());
  const active = habits.filter((h) => h.active !== false);
  const logMap = {};
  logs.rows.forEach((l) => { logMap[`${l.habit_id}|${l.log_date}`] = l; });
  const doneOn = (id, dk) => Boolean(logMap[`${id}|${dk}`]?.completed);
  const toggle = (id) => {
    const ex = logMap[`${id}|${today}`];
    if (ex) logs.remove(ex.id);
    else logs.add({ habit_id: id, log_date: today, completed: true });
  };

  // Not-yet-done first; the sort is stable so the user's habit order holds.
  const rows = active
    .map((h) => ({ h, done: doneOn(h.id, today), streak: currentStreak((dk) => doneOn(h.id, dk)) }))
    .sort((a, b) => Number(a.done) - Number(b.done));
  const doneCount = rows.filter((r) => r.done).length;

  return (
    <>
      <div className="dash2-panel-head">
        <PanelTitle to="/health#habits">Habits</PanelTitle>
        {!!rows.length && <span className="dash2-count">{doneCount}/{rows.length}</span>}
      </div>
      {rows.length === 0 ? (
        <Empty>No habits yet.</Empty>
      ) : (
        <>
          <div className="dash2-progress" aria-hidden="true">
            <span style={{ width: `${Math.round((doneCount / rows.length) * 100)}%` }} />
          </div>
          <div className="dash2-tasks dash2-tasks--tall">
            {rows.map(({ h, done, streak }) => (
              <div
                className="dash2-task"
                key={h.id}
                role="checkbox"
                aria-checked={done}
                tabIndex={0}
                onClick={() => toggle(h.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggle(h.id);
                  }
                }}
              >
                <span className={`dash2-check ${done ? 'done' : ''}`}><i className="ti ti-check" /></span>
                <span className={`dash2-task-title ${done ? 'is-done' : ''}`} title={h.name}>{h.name}</span>
                {streak >= 2 && (
                  <span className="dash2-streak" title={`${streak}-day streak`}><i className="ti ti-flame" />{streak}</span>
                )}
              </div>
            ))}
          </div>
          {doneCount === rows.length && <Empty>All done for today.</Empty>}
        </>
      )}
    </>
  );
}

/* ============================================================
   Registry
   ============================================================ */
export const PANELS = [
  { id: 'codex_usage', title: 'ChatGPT · Codex usage', description: 'Codex usage windows and reset times from your desktop.', icon: 'ti-brand-openai', group: 'Work', usesAgentUsage: true, Component: CodexUsage },
  { id: 'claude_usage', title: 'Claude Code usage', description: 'Claude Code usage windows and reset times from your desktop.', icon: 'ti-chart-bar', group: 'Work', usesAgentUsage: true, Component: ClaudeUsage },
  { id: 'drive', title: 'CTRLpanel Drive', description: 'Open the landscape tablet dashboard with your synced center display.', icon: 'ti-car', group: 'Home', Component: DrivePanel },
  { id: 'room_control', title: 'Room Control', description: 'Room lights, desktop connection, and all-on / all-off controls.', icon: 'ti-bulb', group: 'Home', Component: RoomControlPanel },
  // Today
  { id: 'today_tasks', title: 'Today', description: 'Tasks due today, overdue work, and your next priorities.', icon: 'ti-sun', group: 'Today', usesTasks: true, Component: TodayTasksPanel },
  { id: 'next_task', title: 'Suggested next task', description: 'Kimi’s next action from your tasks, Calendar, CRM, and Projects.', icon: 'ti-bulb', group: 'Today', Component: NextTaskPanel },
  { id: 'today_habits', title: 'Habits Today', description: 'Tick off today’s habits and see what remains.', icon: 'ti-circle-check', group: 'Today', Component: TodayHabitsPanel },
  { id: 'knowledge', title: 'Notes', description: 'Pinned and recently updated notes.', icon: 'ti-notebook', group: 'Work', Component: KnowledgePanel },
  // Tasks & work
  { id: 'board', title: 'Task Board Column', description: 'One column of your task board, with quick add.', icon: 'ti-layout-kanban', group: 'Work', usesTasks: true, Component: BoardPanel },
  { id: 'high_priority', title: 'High Priority Tasks', description: 'Every open urgent and high-priority task on your board.', icon: 'ti-flag', group: 'Work', usesTasks: true, Component: HighPriorityPanel },
  { id: 'upcoming_tasks', title: 'Due Soon', description: 'Upcoming deadlines across all your task boards.', icon: 'ti-alarm', group: 'Work', usesTasks: true, Component: UpcomingTasksPanel },
  { id: 'quick_add', title: 'Quick Add', description: 'Capture a task without leaving the dashboard.', icon: 'ti-plus', group: 'Work', usesTasks: true, Component: QuickAddPanel },
  { id: 'schedule', title: 'Day Plan', description: 'Calendar events and draggable task time blocks.', icon: 'ti-timeline-event', group: 'Work', usesTasks: true, Component: SchedulePanel },
  { id: 'projects', title: 'Projects', description: 'Active projects, progress, and linked work.', icon: 'ti-folder', group: 'Work', usesTasks: true, Component: ProjectsPanel },
  { id: 'crm', title: 'CRM Pipeline', description: 'A snapshot of contacts in your CRM pages.', icon: 'ti-users', group: 'Work', Component: CrmPanel },
  { id: 'todays_calls', title: 'Today’s Calls', description: 'Log outcomes for the five highest-priority calls across linked lead sheets.', icon: 'ti-phone', group: 'Work', Component: DashboardCalls },
  // Finance
  { id: 'networth', title: 'Assets', description: 'Account balances and total assets.', icon: 'ti-wallet', group: 'Finance', Component: (props) => <FinancePanel {...props} kind="networth" /> },
  { id: 'cashflow', title: 'Cashflow', description: 'Income, spending, and what remains this month.', icon: 'ti-arrows-exchange', group: 'Finance', Component: (props) => <FinancePanel {...props} kind="cashflow" /> },
  { id: 'budget', title: 'Spending Plan', description: 'Category budgets and actual spending.', icon: 'ti-receipt', group: 'Finance', Component: (props) => <FinancePanel {...props} kind="budget" /> },
  { id: 'investing', title: 'Investments', description: 'Recorded holdings and portfolio allocation.', icon: 'ti-chart-line', group: 'Finance', Component: (props) => <FinancePanel {...props} kind="investing" /> },
  { id: 'finance_reserve', title: 'Cash Reserve', description: 'Cash available and reserve coverage.', icon: 'ti-shield', group: 'Finance', Component: (props) => <FinancePanel {...props} kind="reserve" /> },
  // Health
  { id: 'nutrition', title: 'Nutrition · Complete', description: 'Calories, macros, micronutrients, daily limits, editable targets, and recent meals.', icon: 'ti-tools-kitchen-2', group: 'Health', Component: NutritionPanel },
  { id: 'nutrition_macros', title: 'Nutrition · Macros', description: 'A compact view of calories, protein, carbs, and fat with editable progress targets.', icon: 'ti-chart-bar', group: 'Health', Component: NutritionMacrosPanel },
  { id: 'weight', title: 'Weight', description: 'Recent weigh-ins and your weight trend.', icon: 'ti-scale', group: 'Health', Component: WeightPanel },
  { id: 'supplements', title: 'Supplement Stack', description: 'Your supplements grouped by time of day.', icon: 'ti-pill', group: 'Health', Component: SupplementsPanel },
  { id: 'fitness', title: 'Today’s Training', description: 'Today’s split and exercises, with sets and reps.', icon: 'ti-barbell', group: 'Health', Component: FitnessPanel },
  // Habits
  { id: 'habits_grid', title: 'Habits Week', description: 'A week of habit check-ins at a glance.', icon: 'ti-checkbox', group: 'Habits', Component: HabitsGridPanel },
  { id: 'habits_trend', title: 'Consistency Trend', description: 'Habit completion rates over time.', icon: 'ti-chart-dots', group: 'Habits', Component: HabitsTrendPanel },
  { id: 'life', title: 'Life Progress', description: 'Weeks of life and progress toward your life expectancy.', icon: 'ti-hourglass', group: 'Habits', Component: LifePanel },
  // Socials
  { id: 'youtube', title: 'YouTube', description: 'Channel subscribers, views, and watch hours.', icon: 'ti-brand-youtube', group: 'Socials', Component: YouTubePanel },
  { id: 'instagram', title: 'Instagram', description: 'Account followers, views, reach, and engagement.', icon: 'ti-brand-instagram', group: 'Socials', Component: InstagramPanel },
  { id: 'x', title: 'X', description: 'Account followers and content analytics loaded on request.', icon: 'ti-brand-x', group: 'Socials', Component: XPanel },
  { id: 'tiktok', title: 'TikTok', description: 'Profile stats and a shortcut to public video analytics.', icon: 'ti-brand-tiktok', group: 'Socials', Component: TikTokPanel },
];

export const PANELS_BY_ID = Object.fromEntries(PANELS.map((p) => [p.id, p]));

// Layout presets (Customize -> Today layout / Work layout). The Today layout is
// the default for fresh accounts and for dashboards still on the old default.
export const LAYOUTS = {
  today: [
    ['today_tasks', 'upcoming_tasks'],
    ['schedule'],
    ['projects', 'today_habits'],
  ],
  work: [
    ['quick_add', 'upcoming_tasks', 'board'],
    ['schedule', 'projects'],
    ['knowledge', 'crm', 'todays_calls'],
  ],
};
export const DEFAULT_LAYOUT = LAYOUTS.today;
