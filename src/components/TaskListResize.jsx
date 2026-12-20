import { useRef } from 'react';
import { dimension, sizes } from '../lib/calendarTasks.js';

export default function TaskListResize({ axis, value, label, onChange, reverse = false }) {
  const start = useRef(null);
  const horizontal = axis === 'width';
  const property = horizontal ? 'clientX' : 'clientY';
  const sign = reverse ? -1 : 1;
  const change = next => onChange(dimension(axis, next));
  return <div className={'task-resize resize-' + axis} role="separator" tabIndex={0}
    aria-label={label} title={label + ' · Drag or use arrow keys. Double-click to reset.'}
    aria-orientation={horizontal ? 'vertical' : 'horizontal'}
    aria-valuemin={sizes[axis].min} aria-valuemax={sizes[axis].max}
    aria-valuenow={value ?? sizes[axis].initial}
    onDoubleClick={() => onChange(undefined)}
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      start.current = { pos: e[property], size: e.currentTarget.parentElement.getBoundingClientRect()[axis] };
    }}
    onPointerMove={e => {
      if (!start.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
      change(start.current.size + sign * (e[property] - start.current.pos));
    }}
    onLostPointerCapture={() => { start.current = null; }}
    onKeyDown={e => {
      if (e.key === 'Home') { e.preventDefault(); onChange(undefined); return; }
      const direction = horizontal ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 };
      if (!direction[e.key]) return;
      e.preventDefault();
      change((value ?? e.currentTarget.parentElement.getBoundingClientRect()[axis]) + sign * direction[e.key] * 20);
    }} />;
}
