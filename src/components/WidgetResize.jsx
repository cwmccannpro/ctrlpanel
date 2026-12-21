import { useRef } from 'react';

const steps = { ArrowUp: [0, -16], ArrowDown: [0, 16], ArrowLeft: [-16, 0], ArrowRight: [16, 0] };
const hint = 'Drag to resize or use arrow keys. Double-click or press Enter for automatic height.';

export default function WidgetResize({ title, onStart, onReset }) {
  const drag = useRef(null);
  function start(button) {
    const panel = button.closest('.dash2-panel');
    return onStart(panel.querySelector('.dash2-panel-body').getBoundingClientRect().height);
  }
  function begin(event) {
    if (event.button !== 0 || !event.isPrimary || drag.current) return;
    const button = event.currentTarget;
    button.focus({ preventScroll: true });
    button.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, resize: start(button) };
  }
  function change(event, finish) {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (finish) drag.current = null;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 4) d.moved = true;
    if (d.moved) d.resize(dx, dy, finish);
  }
  function cancel() {
    if (drag.current?.moved) drag.current.resize(0, 0, false);
    drag.current = null;
  }
  function key(event) {
    if (event.key === 'Escape') return cancel();
    if (!Object.hasOwn(steps, event.key) || drag.current) return;
    event.preventDefault();
    start(event.currentTarget)(...steps[event.key], true);
  }
  return <button type="button" className="widget-resize" aria-label={'Resize ' + title}
    aria-description={hint} title={hint} onPointerDown={begin}
    onPointerMove={event => change(event, false)} onPointerUp={event => change(event, true)}
    onPointerCancel={cancel} onLostPointerCapture={cancel} onKeyDown={key}
    onDoubleClick={onReset} onClick={event => { if (!event.detail) onReset(); }} />;
}
