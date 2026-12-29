import { useEffect, useRef } from 'react';

/** One tab list for every demo: click, arrow keys, and (with `hover`) resting the pointer on a tab. */
export default function Tabs({ id, items, value, onChange, label, vertical = false, hover = false, className = '', children }) {
  const rest = useRef(null);
  useEffect(() => () => clearTimeout(rest.current), []);
  const onKeyDown = (event) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    const index = items.findIndex((item) => item.id === value);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : step ? (index + step + items.length) % items.length : -1;
    if (next < 0) return;
    event.preventDefault();
    onChange(items[next].id);
    event.currentTarget.children[next].focus();
  };
  return (
    <div role="tablist" aria-label={label} aria-orientation={vertical ? 'vertical' : 'horizontal'} className={className} onKeyDown={onKeyDown}>
      {items.map((item) => (
        <button key={item.id} type="button" role="tab" id={`${id}-tab-${item.id}`} aria-controls={`${id}-panel`}
          aria-selected={item.id === value} tabIndex={item.id === value ? 0 : -1} onClick={() => onChange(item.id)}
          onPointerEnter={hover ? (event) => {
            if (event.pointerType !== 'mouse') return;
            clearTimeout(rest.current);
            rest.current = setTimeout(() => onChange(item.id), 130);
          } : undefined}
          onPointerLeave={hover ? () => clearTimeout(rest.current) : undefined}>
          {children ? children(item) : <>{item.icon && <i className={`ti ${item.icon}`} aria-hidden="true" />}{item.label}</>}
        </button>
      ))}
    </div>
  );
}
