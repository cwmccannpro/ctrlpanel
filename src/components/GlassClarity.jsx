import { useEffect, useRef, useState } from 'react';
import { applyClarity, glassClarity } from '../lib/glass.js';

// Moves the glass live while dragging, then saves once the slider rests.
export default function GlassClarity({ appearance, solid, onSave, onError }) {
  const saved = glassClarity(appearance);
  const [value, setValue] = useState(saved);
  const pending = useRef(null);
  const latest = useRef({});
  latest.current = { saved, onSave, onError };

  const save = async () => {
    const next = pending.current?.value;
    clearTimeout(pending.current?.timer);
    pending.current = null;
    if (next === undefined || next === latest.current.saved) return;
    try { await latest.current.onSave(next); }
    catch (error) {
      if (pending.current) return; // Moved again since: that save decides.
      applyClarity(latest.current.saved);
      setValue(latest.current.saved);
      latest.current.onError(error);
    }
  };
  const change = (next) => {
    clearTimeout(pending.current?.timer);
    setValue(next);
    applyClarity(next);
    pending.current = { value: next, timer: setTimeout(save, 400) };
  };
  useEffect(() => { if (!pending.current) setValue(saved); }, [saved]);
  useEffect(() => () => { save(); }, []);

  const reduced = window.matchMedia?.('(prefers-reduced-transparency: reduce), (forced-colors: active)').matches;
  return <div className="glass-clarity">
    <div className="spread">
      <label className="body-text" htmlFor="glass-clarity">Glass translucency</label>
      <span className="row">
        {value !== 50 && <button type="button" className="btn btn--ghost btn--sm" onClick={() => change(50)}>Reset</button>}
        <output className="body-text" htmlFor="glass-clarity">{value}%</output>
      </span>
    </div>
    <input id="glass-clarity" type="range" min="0" max="100" step="5" value={value} style={{ '--fill': value + '%' }}
      aria-valuetext={`${value}%`} onChange={e => change(Number(e.target.value))} />
    <div className="spread glass-clarity-ends" aria-hidden="true"><span>More solid</span><span>More see-through</span></div>
    {reduced ? <p className="body-text">Your device is set to reduce transparency, so surfaces stay solid.</p>
      : solid && <p className="body-text">This applies to pages that use Glass.</p>}
  </div>;
}
