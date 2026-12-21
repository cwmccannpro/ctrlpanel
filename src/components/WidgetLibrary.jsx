import { useEffect, useRef, useState } from 'react';
import Modal from './shared/Modal.jsx';
import { MAX_COLS } from '../lib/dashboardLayout.js';

export default function WidgetLibrary({ panels, columns, initialColumn, onAdd, onClose }) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('All');
  const [column, setColumn] = useState(initialColumn);
  const results = useRef(null);
  const opener = useRef(document.activeElement);
  const groups = ['All', ...new Set(panels.map(panel => panel.group))];
  const used = new Set(columns.flat().map(item => item.id));
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = panels.filter(panel => {
    if (group !== 'All' && panel.group !== group) return false;
    const text = [panel.title, panel.group, panel.description].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  useEffect(() => { results.current.scrollTop = 0; }, [query, group]);
  useEffect(() => {
    const dialog = results.current.closest('[role="dialog"]');
    const restore = opener.current;
    const keepFocus = e => {
      if (e.key !== 'Tab') return;
      const controls = dialog.querySelectorAll('input, select, button:not(:disabled)');
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (e.shiftKey && e.target === first) { e.preventDefault(); last.focus(); }
      if (!e.shiftKey && e.target === last) { e.preventDefault(); first.focus(); }
    };
    dialog.addEventListener('keydown', keepFocus);
    return () => {
      dialog.removeEventListener('keydown', keepFocus);
      if (!dialog.isConnected) restore?.focus({ preventScroll: true });
    };
  }, []);

  return <Modal title="Add widget" onClose={onClose} className="widget-library">
    <div className="widget-filters">
      <label className="widget-search">
        <i className="ti ti-search" aria-hidden="true" />
        <input type="search" aria-label="Find a widget" placeholder="Find a widget" autoFocus value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); results.current.querySelector('button')?.focus(); }
            if (e.key === 'Enter' && matches.length === 1) onAdd(column, matches[0].id);
          }} />
      </label>
      <select className="select" aria-label="Destination column" value={column} onChange={e => setColumn(Number(e.target.value))}>
        {columns.map((_, i) => <option key={i} value={i}>Column {i + 1}</option>)}
        {columns.length < MAX_COLS && <option value={columns.length}>New column</option>}
      </select>
    </div>
    <div className="widget-catalog">
      <div className="widget-groups" role="group" aria-label="Widget category">
        {groups.map(name => <button key={name} aria-pressed={name === group} onClick={() => setGroup(name)}>{name}</button>)}
      </div>
      <div className="widget-results" ref={results} onKeyDown={e => {
        if (!['ArrowDown','ArrowUp'].includes(e.key)) return;
        e.preventDefault();
        const buttons = [...results.current.querySelectorAll('button')];
        const next = buttons.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1);
        buttons[next]?.focus();
      }}>
        {matches.map(panel => <button key={panel.id} className="widget-choice" aria-label={panel.title}
          onClick={() => onAdd(column, panel.id)}>
          <i className={'ti ' + panel.icon} aria-hidden="true" />
          <span><strong>{panel.title}</strong><small>{panel.description}</small></span>
          <i className={used.has(panel.id) ? 'ti ti-check' : 'ti ti-plus'} title={used.has(panel.id) ? 'Already on dashboard. Add another' : 'Add widget'} />
        </button>)}
        {!matches.length && <div className="widget-no-results" role="status">No matching widgets.
          <button className="btn btn--sm" onClick={() => { setQuery(''); setGroup('All'); }}>Clear filters</button>
        </div>}
      </div>
    </div>
  </Modal>;
}
