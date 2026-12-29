import { velvetNavigation } from './velvetNavigation.js';
import { TOP_LINKS, sidebarNavigation } from './sidebarNavigation.js';

const velvet = velvetNavigation();
export const sections = [...TOP_LINKS, ...sidebarNavigation().folders,
  ...velvet.links.filter(entry => !entry.dock && entry.to !== '/dashboard'), ...velvet.folders,
  { id: 'employees', label: 'Employees', icon: 'ti-user-circle' },
].map(entry => ({ ...entry, key: (entry.to || entry.indexTo || '/employees').slice(1) || 'dashboard' }));

export const editors = {
  dashboard: 'Customize dashboard',
  calendar: 'Calendar sources',
  inbox: 'Connected accounts',
  finance: 'Finance workbook',
  context: 'Context sync',
  drive: 'Display settings',
};

export function settingsPath(entry, { pathname = '', search = '', hash = '' } = {}) {
  const path = entry.to || entry.indexTo || '/employees';
  const key = path.slice(1) || 'dashboard';
  const active = pathname === path || (path !== '/' && pathname.startsWith(path + '/'));
  const detail = active && pathname.length > path.length + 1;
  const project = ['projects', 'businesses'].includes(key) && detail;
  const contextual = detail && ['crm', 'employees'].includes(key);
  if (!project && !contextual && !editors[key]) return '/settings#' + key;
  const params = new URLSearchParams(active ? search : '');
  const board = key === 'calendar' && /^\/calendar\/board(\/|$)/.test(pathname);
  params.set('settings', board ? 'todo' : project ? 'project' : key);
  return (active ? pathname : path) + '?' + params + (active ? hash : '');
}
