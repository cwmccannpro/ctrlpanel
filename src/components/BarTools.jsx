import { NavLink } from 'react-router-dom';
import { useAuth } from './AuthProvider.jsx';
import { sidebarItemVisible } from '../lib/sidebarNavigation.js';
import { barTools } from '../lib/velvetNavigation.js';

/** Knowledge, Room Control, Car Control and Settings, on the right of the top bar. Phones list them in the menu. */
export default function BarTools() {
  const visibility = useAuth().settings?.ui_preferences?.velvetMenuVisibility;
  return <nav className="bar-tools" aria-label="Tools">
    {barTools.filter((tool) => tool.to === '/settings' || sidebarItemVisible(visibility, tool.to)).map((tool) =>
      <NavLink key={tool.to} className="bar-tool" to={tool.to} aria-label={tool.label} title={tool.label}><i className={'ti ' + tool.icon} aria-hidden="true" /></NavLink>)}
  </nav>;
}
