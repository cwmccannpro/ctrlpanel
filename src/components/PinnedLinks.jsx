import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthProvider.jsx';
import PinIcon from './PinIcon.jsx';
import { pinnedLinks } from '../lib/pinnedLinks.js';
import '../styles/pinnedLinks.css';

const PinnedLinksEditor = lazy(() => import('./PinnedLinksEditor.jsx'));

function Pins({ items, names, onOpen }) {
  return items.map(item => item.line
    ? <span key={item.id} className="pin-line" aria-hidden="true" />
    : <a key={item.id} className="pin-link" href={item.url} target="_blank" rel="noreferrer"
      title={item.label} aria-label={item.label} onClick={onOpen}>
      <PinIcon item={item} />{names && <span className="pin-name">{item.label}</span>}
    </a>);
}

// Links that don't fit (always, on a phone) are all in the menu instead of being cut off.
export default function PinnedLinks() {
  const { settings } = useAuth();
  const saved = settings?.ui_preferences?.topbar;
  const { items, names } = useMemo(() => pinnedLinks(saved), [saved]);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const row = useRef(null);
  const menu = useRef(null);
  const trigger = useRef(null);
  const hasLinks = items.some(item => !item.line);

  useEffect(() => {
    if (!row.current) return undefined;
    const observer = new ResizeObserver(() => {
      const el = row.current;
      if (el) setOverflow(el.firstElementChild.offsetWidth > el.clientWidth + 1);
    });
    observer.observe(row.current);
    observer.observe(row.current.firstElementChild);
    return () => observer.disconnect();
  }, [hasLinks]);
  useEffect(() => {
    if (!open) return undefined;
    const away = e => { if (!menu.current?.contains(e.target)) setOpen(false); };
    const escape = e => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('focusin', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('focusin', away);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  if (!settings) return <div className="pinned-links" />;
  const edit = () => { setOpen(false); setEditing(true); };
  return <nav className={'pinned-links' + (overflow ? ' is-overflowing' : '')} aria-label="Pinned links">
    {hasLinks && <div className="pin-row" ref={row}><div className="pin-track"><Pins items={items} names={names} /></div></div>}
    {hasLinks && <div className="account-menu pin-more" ref={menu}>
      <button className="pin-button" ref={trigger} aria-label="All pinned links" title="All pinned links"
        aria-expanded={open} onClick={() => setOpen(value => !value)}><i className="ti ti-bookmarks" aria-hidden="true" /></button>
      {open && <div className="account-options pin-menu">
        <Pins items={items} names onOpen={() => setOpen(false)} />
        <button className="pin-menu-edit" onClick={edit}><i className="ti ti-pencil" aria-hidden="true" />Edit links</button>
      </div>}
    </div>}
    <button className={'pin-button pin-edit' + (hasLinks ? '' : ' is-empty')} onClick={edit}
      aria-label={hasLinks ? 'Edit pinned links' : 'Pin links'} title={hasLinks ? 'Edit pinned links' : 'Pin websites here'}>
      <i className={'ti ' + (hasLinks ? 'ti-pencil' : 'ti-plus')} aria-hidden="true" />{!hasLinks && <span>Pin links</span>}
    </button>
    {editing && <Suspense fallback={null}><PinnedLinksEditor items={items} names={names} onClose={() => setEditing(false)} /></Suspense>}
  </nav>;
}
