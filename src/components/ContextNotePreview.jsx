import { useEffect, useId, useRef, useState } from 'react';
import ContextMarkdown from './ContextMarkdown.jsx';
import NoteConnections from './ContextConnections.jsx';

export default function ContextNotePreview({ note, notes, mobile, onOpen, onEdit, onClose }) {
  const panel = useRef(null);
  const drag = useRef(null);
  const id = useId();
  const [sizePercent, setSizePercent] = useState(0);
  const dimension = mobile ? 'height' : 'width';
  const property = '--ctx-preview-' + dimension;

  useEffect(() => {
    const preview = panel.current;
    const stage = preview.parentElement;
    const measure = () => {
      const available = stage.getBoundingClientRect()[dimension];
      if (available) setSizePercent(Math.round(100 * preview.getBoundingClientRect()[dimension] / available));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(preview);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [dimension]);

  function resize(percentage) {
    panel.current.parentElement.style.setProperty(property, Math.min(100, Math.max(0, percentage)) + '%');
  }

  function beginResize(event) {
    if (!event.isPrimary || event.button !== 0) return;
    const widthOrHeight = panel.current.parentElement.getBoundingClientRect()[dimension];
    if (!widthOrHeight) return;
    drag.current = {
      axis: mobile ? 'clientY' : 'clientX',
      start: mobile ? event.clientY : event.clientX,
      size: panel.current.getBoundingClientRect()[dimension],
      available: widthOrHeight,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveResize(event) {
    if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const { axis, start, size, available } = drag.current;
    resize(100 * (size + start - event[axis]) / available);
  }

  function resizeByKey(event) {
    let next;
    switch (event.key) {
      case mobile ? 'ArrowUp' : 'ArrowLeft': next = sizePercent + 5; break;
      case mobile ? 'ArrowDown' : 'ArrowRight': next = sizePercent - 5; break;
      case 'Home': next = 0; break;
      case 'End': next = 100; break;
      default: return;
    }
    event.preventDefault();
    resize(next);
  }

  return <aside className="ctx-preview" ref={panel} id={id} aria-label="Note preview">
    <div className="ctx-preview-resizer" role="separator" tabIndex={0} aria-label="Resize note preview"
      aria-controls={id} aria-orientation={mobile ? 'horizontal' : 'vertical'} aria-valuenow={sizePercent}
      title="Drag or use arrow keys to resize. Double-click to reset."
      onPointerDown={beginResize} onPointerMove={moveResize} onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={resizeByKey} onDoubleClick={() => panel.current.parentElement.style.removeProperty(property)} />
    <div className="ctx-preview-bar"><span><i className="ti ti-file-text" /> Note preview</span>
      <button className="btn btn--icon btn--ghost" aria-label="Close preview" onClick={onClose}><i className="ti ti-x" /></button></div>
    <div className="ctx-preview-scroll"><small>{note.folder || 'Library'}</small><h2>{note.title}</h2>
      <NoteConnections note={note} notes={notes} onOpen={onOpen} hideEmpty />
      <article className="ctx-prose"><ContextMarkdown content={note.content} onOpen={onOpen} /></article></div>
    <button className="btn btn--accent ctx-edit" onClick={onEdit}><i className="ti ti-pencil" /> Edit note</button>
  </aside>;
}
