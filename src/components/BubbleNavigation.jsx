import { useMediaQuery, MOBILE_QUERY } from '../lib/useMediaQuery.js';
import { settingsPath } from '../lib/sectionSettings.js';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider.jsx';
import { useWorkspace } from './WorkspaceProvider.jsx';
import SidebarCreate from './SidebarCreate.jsx';
import ProjectNavItem from './ProjectNavItem.jsx';
import { employeeProfiles } from '../lib/employees.js';
import { orderedSidebarEntries, sidebarNavigation, visibleSidebarNavigation, SIDEBAR_PINNED } from '../lib/sidebarNavigation.js';

const event = { label: 'New event', to: '/calendar?action=new' };
const task = { label: 'New task', dialog: 'task' };
const note = { label: 'New note', dialog: 'note' };
const shortcuts = {
  '/': [event, task, note],
  '/calendar': [event, task, { label: 'Task lists', to: '/calendar?view=tasks', icon: 'ti-list-check' },
    { label: 'Task board', to: '/calendar/board', icon: 'ti-layout-kanban' }],
  '/businesses': [{ label: 'New business', dialog: 'business' }],
  '/projects': [{ label: 'New project', dialog: 'project' }, { label: 'New channel', dialog: 'channel' }],
  '/health': [
    { label: 'Habits', to: '/health#habits', icon: 'ti-repeat' },
    { label: 'Log a meal', to: '/health?log=text' },
    { label: 'Log a photo', to: '/health?log=photo' },
  ],
};

function Pages({ items }) {
  return items.map(item => item.items
    ? <div key={item.id}><strong>{item.label}</strong><Pages items={item.items} /></div>
    : item.contextTo ? <ProjectNavItem key={item.to} item={item} />
    : <Link key={item.to} to={item.to}>{item.label}</Link>);
}

export default function BubbleNavigation() {
  const { projects, socials } = useWorkspace();
  const prefs = useAuth().settings?.ui_preferences;
  const location = useLocation();

  const strip = useRef(null);
  const timer = useRef();
  const [menu, setMenu] = useState(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const tree = sidebarNavigation({ projects: projects.rows, socials, socialFolders: prefs?.socialFolders });
  const ordered = orderedSidebarEntries(visibleSidebarNavigation(tree, prefs?.sidebarVisibility), prefs?.sidebarOrder);
  const mobile = useMediaQuery(MOBILE_QUERY);
  const graph = ordered.find(entry => entry.to === '/context');
  const entries = ordered.filter(entry => entry !== graph && (mobile || !entry.dock));
  const tools = ordered.filter(entry => entry !== graph && !mobile && entry.dock);
  const employees = employeeProfiles(prefs?.employees);
  const divider = entries.findIndex(entry => entry.id === SIDEBAR_PINNED);
  entries.splice(divider, 1, {
    id: 'employees', label: 'Employees', icon: 'ti-user-circle',
    items: employees.map(person => ({ label: person.name, to: '/employees/' + person.id })),
  });

  const measure = () => {
    const row = strip.current;
    setEdges({ left: row.scrollLeft > 1, right: row.scrollWidth - row.scrollLeft > row.clientWidth + 1 });
  };
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      strip.current?.querySelector('.current')?.scrollIntoView({ block: 'nearest', inline: 'center' });
      measure();
    });
    observer.observe(strip.current);
    observer.observe(strip.current.firstElementChild);
    return () => { observer.disconnect(); clearTimeout(timer.current); };
  }, []);
  useEffect(() => {
    setMenu(null);
    strip.current.querySelector('.current')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [location]);
  useEffect(() => {
    if (!menu) return;
    const dismiss = () => setMenu(null);
    const away = e => { if (!menu.trigger.parentElement?.contains(e.target)) dismiss(); };
    const escape = e => {
      if (e.key === 'Escape') { dismiss(); menu.trigger.focus({ preventScroll: true }); }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', dismiss);
    };
  }, [menu]);

  function reveal(trigger, id, mode) {
    clearTimeout(timer.current);
    const rect = trigger.parentElement.getBoundingClientRect();
    setMenu({ id, trigger, mode, scroll: strip.current.scrollLeft,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 256)), top: rect.bottom + 7 });
    if (mode === 'keyboard') requestAnimationFrame(() =>
      trigger.parentElement?.querySelector('.bubble-menu a, .bubble-menu button')?.focus({ preventScroll: true }));
  }

  function step(direction) {
    strip.current.scrollBy({ left: direction * strip.current.clientWidth * .8 });
  }

  const renderEntry = (entry, create) => {
    const to = entry.to || entry.indexTo;
    const id = entry.id || to;
    const actions = id === 'employees' ? [{ label: 'New employee', dialog: 'employee' }] : shortcuts[to] || [];
    const open = menu?.id === id;
    const path = id === 'employees' ? '/employees' : to.split('?')[0];
    const active = location.pathname === path || location.pathname.startsWith(path + '/');
    return <div key={id} className={'bubble' + (active ? ' current' : '')}
      onPointerEnter={e => {
        clearTimeout(timer.current);
        if (e.pointerType !== 'mouse' || open || menu?.mode === 'keyboard') return;
        reveal(e.currentTarget.querySelector('button'), id, 'hover');
      }}
      onPointerLeave={() => {
        if (open && menu.mode === 'hover') timer.current = setTimeout(() => setMenu(current => current === menu ? null : current), 220);
      }}
      onBlur={e => { if (open && !e.currentTarget.contains(e.relatedTarget)) setMenu(null); }}
      onKeyDown={e => {
        if (e.target.closest('.bubble-menu')) {
          if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
          e.preventDefault();
          const items = [...e.currentTarget.querySelectorAll('.bubble-menu a, .bubble-menu button')];
          const index = items.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1);
          items[(index + items.length) % items.length].focus();
          return;
        }
        if (e.key !== 'ArrowDown') return;
        e.preventDefault();
        reveal(e.currentTarget.querySelector('button'), id, 'keyboard');
      }}>
      {to && <Link to={to} aria-label={entry.label} title={entry.label} aria-current={active ? 'page' : undefined} onClick={() => setMenu(null)}>
        <i className={'ti ' + entry.icon} aria-hidden="true" />{(mobile || !entry.dock) && entry.label}
      </Link>}
      <button aria-label={entry.label + ' options'} aria-expanded={open}
        onClick={e => {
          if (open && menu.mode !== 'hover') setMenu(null);
          else reveal(e.currentTarget, id, e.detail === 0 ? 'keyboard' : 'click');
        }}>
        {!to && <><i className={'ti ' + entry.icon} />{entry.label}</>}
        <i className="ti ti-chevron-down" />
      </button>
      {open && <div className="bubble-menu" style={{ top: menu.top, left: menu.left }}
        onPointerEnter={() => clearTimeout(timer.current)} onClick={() => setMenu(null)}>
        {to && <Link to={to}><i className={'ti ' + entry.icon} />Open {entry.label}</Link>}
        {actions.map(action => action.to
          ? <Link key={action.label} to={action.to}><i className={'ti ' + (action.icon || 'ti-plus')} />{action.label}</Link>
          : <button key={action.label} onClick={() => create(action.dialog)}><i className="ti ti-plus" />{action.label}</button>)}
        {!!entry.items?.length && <div className="bubble-pages"><Pages items={entry.items} /></div>}
        <Link className="section-settings-link" aria-label={entry.label + " settings"} to={settingsPath(entry, location)}><i className="ti ti-settings" />Settings</Link>
      </div>}
    </div>;
  };

  return <nav aria-label="Sections" className="bubble-nav">
    {(edges.left || edges.right) && <button className="bubble-prev" aria-label="Previous sections" disabled={!edges.left} onClick={() => step(-1)}><i className="ti ti-chevron-left" /></button>}
    {(edges.left || edges.right) && <button className="bubble-next" aria-label="Next sections" disabled={!edges.right} onClick={() => step(1)}><i className="ti ti-chevron-right" /></button>}
    <SidebarCreate>{create => <div className="bubble-scroll" ref={strip}
      data-left={edges.left} data-right={edges.right} onScroll={() => {
      measure();
      if (menu && menu.scroll !== strip.current.scrollLeft) setMenu(null);
    }}>
      <div className="bubble-list">
        {entries.map(entry => renderEntry(entry, create))}
      </div>
    </div>}</SidebarCreate>
    {graph && <Link to={graph.to} aria-label={graph.label} title={graph.label}
      aria-current={location.pathname === graph.to ? 'page' : undefined}>
      <i className={'ti ' + graph.icon} aria-hidden="true" />
    </Link>}
    {tools.map(entry => <Link key={entry.to} to={entry.to} aria-label={entry.label} title={entry.label}
      aria-current={location.pathname === entry.to || location.pathname.startsWith(entry.to + '/') ? 'page' : undefined}>
      <i className={'ti ' + entry.icon} aria-hidden="true" />
    </Link>)}
    <Link to="/settings" aria-label="Settings" title="Settings"><i className="ti ti-settings" /></Link>
  </nav>;
}

