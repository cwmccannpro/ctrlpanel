import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

export default function ProjectNavItem({ item, linkClass }) {
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState(pathname === item.contextTo);
  return <div className="project-nav-item">
    <NavLink className={linkClass} to={item.to} title={item.label} end>
      {item.icon && <i className={'ti ' + item.icon + ' project-nav-icon'} style={{ '--pcolor': item.color }} aria-hidden="true" />}{item.label}
    </NavLink>
    <button type="button" aria-label={item.label + ' options'} aria-expanded={expanded}
      onClick={event => {
        event.stopPropagation();
        setExpanded(value => !value);
      }}>
      <i className={expanded ? 'ti ti-chevron-down' : 'ti ti-chevron-right'} aria-hidden="true" />
    </button>
    {expanded && <NavLink className={linkClass} to={item.contextTo} aria-label={item.label + ' context'}>
      <i className="ti ti-notebook" aria-hidden="true" /> Context
    </NavLink>}
  </div>;
}
