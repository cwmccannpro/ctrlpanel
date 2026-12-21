import { useId, useLayoutEffect, useRef } from 'react';
import { lensMap } from '../lib/glass.js';

// One small lens is shared by controls. A drag gets its own map sized at
// pickup. Neither needs to rebuild on pointer movement.
export default function GlassLens({ controls = false }) {
  const id = 'lens-' + useId().replaceAll(':', '');
  const map = useRef(null);
  useLayoutEffect(() => {
    const image = map.current;
    const surface = image.ownerSVGElement.parentElement;
    if (!getComputedStyle(surface).getPropertyValue('--edge-light') && !controls) return;
    if (!window.CSS?.supports('backdrop-filter', 'url(#lens)') ||
        matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active)').matches) return;
    const w = controls ? 120 : surface.offsetWidth;
    const h = controls ? 38 : surface.offsetHeight;
    if (!w || !h) return;
    const scale = Math.min(1, 640 / w, 400 / h);
    const canvas = document.createElement('canvas');
    const width = canvas.width = Math.max(1, Math.round(w * scale));
    const height = canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const radius = controls ? h / 2 : parseFloat(getComputedStyle(surface).borderTopLeftRadius) * scale;
    ctx.putImageData(new ImageData(lensMap(width, height, radius), width, height), 0, 0);
    image.setAttribute('href', canvas.toDataURL());
    const property = controls ? '--control-refraction' : '--refraction';
    surface.style.setProperty(property, `url("#${id}")`);
    if (controls) return () => surface.style.removeProperty(property);
    const shine = event => {
      surface.style.setProperty('--edge-light', (100 * event.clientX / innerWidth) + '%');
    };
    window.addEventListener('pointermove', shine);
    window.addEventListener('dragover', shine);
    return () => {
      window.removeEventListener('pointermove', shine);
      window.removeEventListener('dragover', shine);
      surface.style.removeProperty(property);
      surface.style.removeProperty('--edge-light');
    };
  }, [id, controls]);

  return <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
    <defs>
      <filter id={id} x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage ref={map} width="100%" height="100%" preserveAspectRatio="none" result="lens" />
        <feDisplacementMap in="SourceGraphic" in2="lens" scale={controls ? 16 : 42} xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  </svg>;
}
