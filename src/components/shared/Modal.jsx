import { useEffect, useLayoutEffect, useRef } from 'react';

const focusable = 'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]';

// Generic modal. Closes on overlay click and Escape. `wide` widens it for
// content like charts.
export default function Modal({ title, onClose, children, footer, wide = false, className = '' }) {
  const dialog = useRef(null);
  const opener = useRef(document.activeElement);
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el.contains(document.activeElement)) el.querySelector('button')?.focus({ preventScroll: true });
    return () => {
      if (el.contains(document.activeElement)) opener.current?.focus?.({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.key !== 'Escape') return;
      const dialogs = document.querySelectorAll('.modal[aria-modal=true]');
      if (dialogs[dialogs.length - 1] !== dialog.current) return;
      e.preventDefault();
      onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const keepFocus = e => {
    if (e.key !== 'Tab' || e.defaultPrevented || e.target.closest('[role=dialog]') !== dialog.current) return;
    const items = [...dialog.current.querySelectorAll(focusable)].filter(el =>
      el.tabIndex >= 0 && !el.closest('[inert]') && el.getClientRects().length);
    if (e.target !== (e.shiftKey ? items[0] : items.at(-1))) return;
    e.preventDefault();
    (e.shiftKey ? items.at(-1) : items[0])?.focus();
  };
  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div ref={dialog} onKeyDown={keepFocus} className={`modal ${wide ? 'modal--wide' : ''} ${className}`} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">{title}</h3>
          <button className="btn btn--ghost btn--icon" onClick={onClose} aria-label="Close">
            <i className="ti ti-x" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}
