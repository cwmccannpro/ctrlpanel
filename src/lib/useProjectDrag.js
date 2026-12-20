import { useCallback, useRef, useState } from 'react';

const MIME = 'application/x-ctrlpanel-project';

/**
 * Native drag-and-drop of projects onto status targets (board columns, status pills, list
 * rows' strip). `onDrop(id, status)` makes the change. Clicks that land right after a drag
 * are swallowed so dropping a card never also opens it. Keyboard users change status through
 * the row's status select or the ⋯ menu instead.
 */
export function useProjectDrag(onDrop) {
  const [state, setState] = useState({ id: null, over: null });
  const ended = useRef(0);

  const end = useCallback(() => { setState({ id: null, over: null }); ended.current = Date.now(); }, []);

  const source = (id) => ({
    draggable: true,
    onDragStart: (event) => {
      if (event.target.closest?.('button, select, input, a, textarea')) { event.preventDefault(); return; }
      event.dataTransfer.setData(MIME, id);
      event.dataTransfer.effectAllowed = 'move';
      setState({ id, over: null });
    },
    onDragEnd: end,
  });

  const target = (status) => ({
    onDragOver: (event) => {
      if (!state.id) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (state.over !== status) setState((current) => ({ ...current, over: status }));
    },
    onDragLeave: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setState((current) => (current.over === status ? { ...current, over: null } : current));
    },
    onDrop: (event) => {
      event.preventDefault();
      const id = event.dataTransfer.getData(MIME) || state.id;
      end();
      if (id) onDrop(id, status);
    },
  });

  const justDragged = () => Date.now() - ended.current < 250;
  return { dragging: state.id, over: state.over, source, target, justDragged };
}
