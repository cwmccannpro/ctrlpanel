import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useCommandPalette } from './CommandPalette.jsx';

const CaptureDialog = lazy(() => import('./CaptureDialog.jsx'));

/** The + in the top bar: one place to add a task, meal, lead, expense or video idea. */
export default function CaptureMenu() {
  const palette = useCommandPalette();
  const location = useLocation();
  const root = useRef(null);
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState('');
  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (!open) return undefined;
    root.current?.querySelector('.account-options button')?.focus({ preventScroll: true });
    const dismiss = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    const keys = (e) => {
      if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const items = [...root.current.querySelectorAll('.account-options :is(a,button)')];
      const at = items.indexOf(document.activeElement);
      e.preventDefault();
      items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', keys);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', keys);
    };
  }, [open]);
  const pick = (action) => { setOpen(false); action(); };

  return <div className="account-menu" ref={root}>
    <button ref={trigger} className="bar-tool" aria-label="Add" title="Add (C to capture)" aria-expanded={open}
      aria-controls={open ? 'capture-options' : undefined} onClick={() => setOpen((value) => !value)}><i className="ti ti-plus" aria-hidden="true" /></button>
    {open && <div className="account-options" id="capture-options">
      <button onClick={() => pick(palette.open)}><i className="ti ti-checkbox" aria-hidden="true" />Task<kbd className="cmdk-kbd">C</kbd></button>
      <Link to="/health?log=text"><i className="ti ti-salad" aria-hidden="true" />Meal</Link>
      <button onClick={() => pick(() => setDialog('lead'))}><i className="ti ti-user-plus" aria-hidden="true" />Lead</button>
      <Link to="/finance#cashflow"><i className="ti ti-receipt" aria-hidden="true" />Expense</Link>
      <button onClick={() => pick(() => setDialog('video'))}><i className="ti ti-movie" aria-hidden="true" />Video idea</button>
    </div>}
    {dialog && <Suspense fallback={null}><CaptureDialog kind={dialog} onClose={() => { setDialog(''); trigger.current?.focus(); }} /></Suspense>}
  </div>;
}
