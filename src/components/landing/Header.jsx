import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Brand from './Brand.jsx';
import GetStarted from './GetStarted.jsx';

const SECTIONS = [['day', 'Day'], ['business', 'Business'], ['automations', 'Automations'], ['studio', 'Studio'], ['life', 'Life']];

export default function Header() {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    addEventListener('keydown', close);
    return () => removeEventListener('keydown', close);
  }, [open]);

  return (
    <header className="lp-header">
      <div className="lp-width">
        <Brand />
        <nav id="lp-menu" className={open ? 'is-open' : ''} aria-label="Main" onClick={() => setOpen(false)}>
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
          <Link className="lp-menu-login" to="/login">Sign in</Link>
        </nav>
        <div className="lp-account">
          <Link className="lp-login" to="/login">Sign in</Link>
          <GetStarted />
          <button ref={toggle} type="button" className="lp-menu-button" aria-expanded={open} aria-controls="lp-menu"
            aria-label="Menu" onClick={() => setOpen(!open)}>
            <i className={`ti ${open ? 'ti-x' : 'ti-menu-2'}`} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
