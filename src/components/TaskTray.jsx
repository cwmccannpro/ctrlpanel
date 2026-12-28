import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useAuth } from './AuthProvider.jsx';
import { useWorkspace } from './WorkspaceProvider.jsx';
import { useToast } from './Toaster.jsx';
import { dimension, sizes, taskLayout, taskLists, taskSources } from '../lib/calendarTasks.js';
import CalendarTaskList from './CalendarTaskList.jsx';
import TaskListResize from './TaskListResize.jsx';
import TaskListPicker from './TaskListPicker.jsx';

export default function TaskTray({ planner, expanded, onExpand, canDrag, ...scheduling }) {
  const { settings, updateUiPreferences } = useAuth();
  const { projects, todoBoards } = useWorkspace();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('open');
  const [draft, setDraft] = useState(null);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const sources = useMemo(() => taskSources(projects.rows, todoBoards.rows), [projects.rows, todoBoards.rows]);
  const saved = settings?.ui_preferences?.calendar?.taskLayout;
  const layout = useMemo(() => taskLayout(saved, sources), [saved, sources]);
  const { widgets, width } = draft || layout;
  const [preview, setPreview] = useState({});
  const [pendingSize, setPendingSize] = useState(false);
  const prefs = settings?.ui_preferences?.calendar;
  const fields = { width: 'paneWidth', height: 'paneHeight' };
  const paneSize = axis => preview[axis] ?? dimension(axis, prefs?.[fields[axis]] ?? (axis === 'width' ? width : sizes.height.initial));
  const savePaneSize = async (axis, value) => {
    setPendingSize(true);
    try { await updateUiPreferences('calendar', { [fields[axis]]: value ?? sizes[axis].initial }); }
    catch { toast({ tone: 'error', message: 'Task pane size could not be saved.' }); }
    finally { setPendingSize(false); setPreview({}); }
  };
  const lists = useMemo(() => taskLists(widgets, sources, planner.openTasks, planner.planned, scope, query),
    [widgets, sources, planner.openTasks, planner.planned, scope, query]);
  const pending = projects.loading || todoBoards.loading || (planner.loading && !planner.tasks.length);
  const failed = projects.error || todoBoards.error || planner.error;
  const edit = () => setDraft(draft || layout);
  const pick = () => { edit(); setPicking(true); };
  const toggle = id => setDraft(prev => ({ ...prev, widgets: prev.widgets.some(w => w.id === id)
    ? prev.widgets.filter(w => w.id !== id) : [...prev.widgets, { id }] }));
  const save = async () => {
    setSaving(true);
    try {
      await updateUiPreferences('calendar', { taskLayout: taskLayout(draft, sources) });
      setDraft(null);
    } catch {
      toast({ tone: 'error', message: 'Layout could not be saved. Your changes are still here.' });
    } finally { setSaving(false); }
  };
  const move = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const index = id => widgets.findIndex(w => w.id === id);
    setDraft({ ...draft, widgets: arrayMove(widgets, index(active.id), index(over.id)) });
  };
  return <aside className={'task-tray' + (draft ? ' editing' : '')} aria-label="Task lists"
    style={{ '--tray-width': paneSize('width') + 'px', '--tray-height': paneSize('height') + 'px' }}>
    {!expanded && ['width', 'height'].map(axis => <TaskListResize key={axis} axis={axis} reverse={axis === 'width'}
      value={paneSize(axis)} label={'Resize task pane ' + axis} disabled={pendingSize}
      onChange={value => setPreview({ [axis]: value })}
      onCommit={value => savePaneSize(axis, value)} />)}
    <div className="tray-toolbar">
      <header className="tray-heading">
        <h2>Tasks</h2>
        <button className="btn btn--ghost btn--sm" onClick={onExpand} title={expanded ? 'Return to calendar' : 'Expand task lists'}>
          <i className={'ti ' + (expanded ? 'ti-arrows-minimize' : 'ti-arrows-maximize')} />
          {expanded ? 'Calendar' : 'Full view'}
        </button>
        {!draft && <Link className="btn btn--ghost btn--sm" to="/calendar/board"><i className="ti ti-layout-kanban" /> Board</Link>}
      </header>
      <div className="tray-actions">
        <button className="btn btn--sm" onClick={pick} disabled={pending || !!failed || saving}><i className="ti ti-plus" /> Add list</button>
        {draft ? <>
          <button className="btn btn--sm btn--ghost" disabled={saving} onClick={() => setDraft(null)}>Cancel</button>
          <button className="btn btn--sm btn--accent" disabled={saving || !widgets.length || pending || !!failed} onClick={save}>
            <i className="ti ti-check" /> {saving ? 'Saving…' : 'Done'}
          </button>
        </> : <button className="btn btn--sm btn--ghost" onClick={edit} disabled={pending || !!failed}>
          <i className="ti ti-adjustments-horizontal" /> Customize
        </button>}
      </div>
    </div>
    {draft ? <p className="tray-tip">Drag the grips to reorder. Pull an edge to resize.</p> :
      <div className="tray-filters">
        <label><i className="ti ti-search" /><input type="search" className="input" placeholder="Find a task" aria-label="Filter tasks" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <select className="select" aria-label="Task filter" value={scope} onChange={e => setScope(e.target.value)}>
          <option value="open">All open</option><option value="unplanned">Unscheduled</option><option value="soon">Due soon</option>
        </select>
      </div>}
    {failed ? <p role="alert" className="tray-tip">Some task data could not load. <button className="btn" onClick={() => {
      projects.reload(); todoBoards.reload(); planner.reload(); planner.reloadBoards();
    }}>Retry</button></p> : pending ? <p className="tray-tip">Loading tasks…</p> :
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={move}>
        <SortableContext items={widgets} strategy={rectSortingStrategy}>
          <div className="task-lists" inert={saving ? '' : undefined}>
            {lists.map(list => <CalendarTaskList key={list.id} {...scheduling} list={list} editing={!!draft}
              expanded={expanded} planner={planner} canDrag={canDrag} filtered={!!query || scope !== 'open'}
              onAdd={pick} onRemove={() => toggle(list.id)} onComplete={planner.toggleDone}
              onResize={patch => setDraft({ ...draft, widgets: widgets.map(w => w.id === list.id ? { ...w, ...patch } : w) })} />)}
            {!lists.length && <button className="btn" onClick={pick}>Choose a list to continue</button>}
          </div>
        </SortableContext>
      </DndContext>}
    {!draft && !failed && !pending && <footer className="tray-tip">
      {!todoBoards.rows.length ? <Link to="/calendar/board">Create a board to add tasks ↗</Link> :
        <>{canDrag ? 'Drag a task onto the calendar' : 'Select a task to set an exact time'}, or use <i className="ti ti-bolt" role="img" aria-label="the bolt button" /> for the next free slot.</>}
    </footer>}
    {picking && <TaskListPicker sources={sources} widgets={widgets} onToggle={toggle} onClose={() => setPicking(false)} />}
  </aside>;
}
