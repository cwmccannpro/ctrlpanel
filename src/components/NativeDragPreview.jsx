import { useEffect, useRef, useState } from 'react';
import GlassLens from './GlassLens.jsx';

// Native drag images are frozen bitmaps. Keep the browser's drag/drop events
// and data transfer, but draw the preview in the live workspace instead.
export default function NativeDragPreview() {
  const [label, setLabel] = useState('');
  const preview = useRef(null);
  useEffect(() => {
    function move({ clientX, clientY }) {
      const node = preview.current;
      if (!node) return;
      const x = Math.max(8, Math.min(clientX - 28, innerWidth - node.offsetWidth - 8));
      const y = clientY < 74 ? clientY + 18 : clientY - 64;
      node.style.transform = `translate3d(${x}px,${y}px,0)`;
    }
    function end() {
      setLabel('');
      window.removeEventListener('dragover', move);
      window.removeEventListener('dragend', end, true);
      window.removeEventListener('drop', end, true);
    }
    function start(event) {
      const title = event.target.dataset?.dragLabel;
      if (!title || event.defaultPrevented || !event.dataTransfer?.setDragImage ||
          !getComputedStyle(event.target).getPropertyValue('--lens') ||
          matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const blank = document.createElement('canvas');
      blank.width = blank.height = 1;
      event.dataTransfer.setDragImage(blank, 0, 0);
      setLabel(title);
      window.addEventListener('dragover', move);
      window.addEventListener('dragend', end, true);
      window.addEventListener('drop', end, true);
    }
    window.addEventListener('dragstart', start);
    return () => {
      window.removeEventListener('dragstart', start);
      end();
    };
  }, []);

  return label && <div ref={preview} className="native-preview drag-lens" aria-hidden="true">
    <GlassLens />
    <i className="ti ti-grip-vertical" />
    <span>{label}</span>
  </div>;
}
