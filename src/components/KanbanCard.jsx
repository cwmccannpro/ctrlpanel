import { useDraggable } from '@dnd-kit/core';
import Badge from './shared/Badge.jsx';
import { relativeDay } from '../lib/helpers.js';

export default function KanbanCard({ task, onClick, showProject }) {
  const content = <>
    <span className="kanban-card-title">{task.title}</span>
    <div className="kanban-card-meta">
      <Badge variant={task.priority}>{task.priority}</Badge>
      {showProject && task.project_id && <span className="badge">{task.project_id}</span>}
      {task.due_date && <span className="list-row-meta">{relativeDay(task.due_date)}</span>}
    </div>
  </>;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id, data: { content } });
  return <div ref={setNodeRef} className={`kanban-card ${isDragging ? 'dragging' : ''}`}
    onClick={onClick} {...listeners} {...attributes}
    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }}>
    {content}
  </div>;
}
