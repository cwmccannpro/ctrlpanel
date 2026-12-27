import { useEffect, useId, useRef, useState } from 'react';

/**
 * Small "⋯" action menu. `items` = [{ label, icon, onClick, danger, checked, disabled } | 'divider'].
 * `trigger` = { children, className, title } swaps the "⋯" button for a custom one (e.g. "New").
 * Closes on outside click, Escape, or after an item runs; arrow keys move between items.
 */
export default function ProjectMenu({ items, label = 'Project actions', align = 'end', trigger = null }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const triggerRef = useRef(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    const key = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false); triggerRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    requestAnimationFrame(() => root.current?.querySelector('[role="menuitem"]:not([disabled]), [role="menuitemradio"]')?.focus());
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  function move(event) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const list = [...root.current.querySelectorAll('[role^="menuitem"]:not([disabled])')];
    const at = list.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1
      : (at + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
    list[next]?.focus();
  }

  return (
    <div className="pmenu" ref={root} onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
      <button ref={triggerRef} type="button" className={trigger?.className || 'btn btn--ghost btn--icon pmenu-trigger'} aria-label={trigger ? undefined : label} title={trigger?.title || label}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} onClick={() => setOpen((v) => !v)}>
        {trigger?.children || <i className="ti ti-dots" aria-hidden="true" />}
      </button>
      {open && (
        <div className={`pmenu-list pmenu-list--${align}`} role="menu" id={menuId} aria-label={label} onKeyDown={move}>
          {items.filter(Boolean).map((item, index) => item === 'divider'
            ? <div key={`d${index}`} className="pmenu-divider" role="separator" />
            : item.heading
              ? <div key={`h${index}`} className="pmenu-heading">{item.heading}</div>
              : (
                <button key={item.label} type="button" disabled={item.disabled}
                  role={item.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.checked}
                  className={`pmenu-item${item.danger ? ' pmenu-item--danger' : ''}`}
                  onClick={() => { setOpen(false); item.onClick?.(); }}>
                  <i className={`ti ${item.checked ? 'ti-check' : item.icon || 'ti-point'}`} aria-hidden="true" />
                  <span>{item.label}{item.detail && <small className="pmenu-detail">{item.detail}</small>}</span>
                  {item.hint && <kbd>{item.hint}</kbd>}
                </button>
              ))}
        </div>
      )}
    </div>
  );
}
