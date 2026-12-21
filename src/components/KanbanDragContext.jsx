import { useState } from 'react';
import {
  DndContext, DragOverlay, PointerSensor, pointerWithin, rectIntersection, useSensor, useSensors,
} from '@dnd-kit/core';
import GlassLens from './GlassLens.jsx';
import { settleDrag } from '../lib/interaction.js';

// A wide card grabbed near its edge can overlap the next column more
// than the one under the pointer. Use overlap only between columns.
function columnAtPointer(args) {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
}

export default function KanbanDragContext({ children, onDragEnd }) {
  const [preview, setPreview] = useState(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  return <DndContext sensors={sensors} collisionDetection={columnAtPointer}
    onDragStart={({ active }) => setPreview(active.data.current?.content)}
    onDragCancel={() => setPreview(null)}
    onDragEnd={event => { setPreview(null); onDragEnd(event); }}>
    {children}
    <DragOverlay dropAnimation={settleDrag} style={{ pointerEvents: 'none' }}>
      {preview && <div className="kanban-card drag-lens" aria-hidden="true">
        <GlassLens />
        {preview}
      </div>}
    </DragOverlay>
  </DndContext>;
}
