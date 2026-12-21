import QuickTask from './QuickTask.jsx';
import Modal from './shared/Modal.jsx';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DEFAULT_MINS, DURATIONS, durationLabel, tintFor } from '../lib/taskBlocks.js';
import { dayKey, relativeDay } from '../lib/helpers.js';
import { todoColumnPath } from '../lib/links.js';
import TaskQuickAdd from './TaskQuickAdd.jsx';
import TaskListResize from './TaskListResize.jsx';
import GlassLens from './GlassLens.jsx';

export default function CalendarTaskList({ list, editing, expanded, onResize, onRemove, planner, drag, setDrag,
  onSnap, onOpenTask, canDrag, filtered, onAdd, onComplete }) {
  const { id, project, board, column, name, rows, height, width } = list;
  const [adding, setAdding] = useState(false);
  const [lengths, setLengths] = useState({});
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled: !editing });
  const today = dayKey(new Date());
  return <section ref={setNodeRef} aria-label={name}
    className={`task-widget${isDragging ? ' moving drag-lens' : ''}${height ? ' sized-height' : ''}${width ? ' sized-width' : ''}`}
    style={{ '--list-color': project?.color || 'var(--accent)', '--list-width': width && width + 'px',
      height, transform: CSS.Translate.toString(transform), transition }}>
    {isDragging && <GlassLens />}
    <header>
      {editing && <button ref={setActivatorNodeRef} {...attributes} {...listeners}
        className="list-grip" aria-label={'Move ' + name} title="Drag to reorder or press Space and use arrow keys"><i className="ti ti-grip-vertical" /></button>}
      <i className={'ti ' + (project ? 'ti-folder' : 'ti-stack-2')} />
      <h3>{project ? <Link to={'/projects/' + id} title={'Open ' + name}>{name}</Link> : name}</h3>
      <small>{rows.length}</small>
      {!editing && !project && <button className="plan-add" title="New task" aria-label="New task" onClick={() => setAdding(true)}><i className="ti ti-plus" /></button>}
      {editing ? <button title="Remove list" aria-label={'Remove ' + name} onClick={onRemove}><i className="ti ti-x" /></button>
        : project ? <Link title={'Open ' + column + ' on ' + board.name} aria-label={'Open board for ' + name}
          to={todoColumnPath(board.id, column)}><i className="ti ti-arrow-up-right" /></Link>
        : <button title="Choose projects" aria-label="Choose projects" onClick={onAdd}><i className="ti ti-adjustments-horizontal" /></button>}
    </header>
    {adding && <Modal title="New task" onClose={() => setAdding(false)}><QuickTask onClose={() => setAdding(false)} /></Modal>}
    {project && <TaskQuickAdd key={board.id + column} board={board} column={column} />}
    <ul>
      {!rows.length && <li className="list-empty">{filtered ? 'No matching tasks' : 'No open tasks'}</li>}
      {rows.map(task => {
        // A block whose day passed without the task being done reads as missed, and the
        // row offers duration + snap again so it can be re-planned.
        const missed = planner.missed?.[task.id];
        const block = missed ? null : planner.blocks[task.id];
        const mins = block?.mins || lengths[task.id] || planner.blocks[task.id]?.mins || DEFAULT_MINS;
        const time = block && new Date(block.start).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
        const missedOn = missed && new Date(missed).toLocaleDateString([], { month: 'short', day: 'numeric' });
        const due = task.due_date && relativeDay(task.due_date);
        return <li key={task.id} className={'plan-row' + (drag?.taskId === task.id ? ' dragging' : '')}
          style={{ '--priority': tintFor(task.priority) }}
          draggable={!editing && canDrag} data-drag-label={task.title}
          onDragStart={e => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', task.title || 'Task');
            setDrag({ taskId: task.id, mins, grabMin: Math.min(10, mins / 2), from: 'tray' });
          }}
          onDragEnd={() => setDrag(null)}>
          <button className="plan-check" aria-label={'Complete ' + task.title} onClick={() => onComplete(task)}>
            <i className="ti ti-check" />
          </button>
          <button className="plan-title" title={task.title} onClick={() => onOpenTask(task, mins)}>
            <strong>{task.title}</strong>
            <small>
              {time && <span className="plan-time"><i className="ti ti-clock" /> {time}</span>}
              {missedOn && <span className="late"><i className="ti ti-clock-x" /> Missed {missedOn}</span>}
              {due && <span className={task.due_date < today ? 'late' : ''}>{due}</span>}
              {!project && <span>{task.column_name}</span>}
              {!time && <span>{task.priority}</span>}
            </small>
          </button>
          {!block && <>
            <button className="plan-duration" aria-label={'Change duration of ' + task.title + ', ' + durationLabel(mins)} title="Change duration"
              onClick={() => setLengths(prev => ({ ...prev, [task.id]: DURATIONS[(DURATIONS.indexOf(mins) + 1) % DURATIONS.length] }))}>{durationLabel(mins)}</button>
            <button className="plan-snap" title="Schedule in next free slot" aria-label={'Schedule ' + task.title + ' in next free slot'}
              onClick={() => onSnap(task, mins)}><i className="ti ti-bolt" /></button>
          </>}
        </li>;
      })}
    </ul>
    {editing && <>
      <TaskListResize axis="height" value={height} label={'Resize height of ' + name} onChange={height => onResize({ height })} />
      {expanded && <TaskListResize axis="width" value={width} label={'Resize width of ' + name} onChange={width => onResize({ width })} />}
    </>}
  </section>;
}
