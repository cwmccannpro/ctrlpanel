import { sidebarNavigation } from './sidebarNavigation.js';

export const lifePages = [
  { to: '/calendar', label: 'Calendar', icon: 'ti-calendar' },
  { to: '/calendar?view=tasks', label: 'To-do', icon: 'ti-list-check' },
  { to: '/health', label: 'Health', icon: 'ti-heart' },
  { to: '/finance', label: 'Finance', icon: 'ti-coin' },
  { to: '/socials', label: 'Socials', icon: 'ti-share' },
  { to: '/read', label: 'Reading', icon: 'ti-book' },
];

// `dock` marks the tools a computer shows as top-bar icons (BarTools.jsx) and a phone lists in its menu.
const tools = [
  { to: '/context', label: 'Knowledge', icon: 'ti-topology-star-3', dock: true },
  { to: '/room', label: 'Room Control', icon: 'ti-bulb', dock: true },
  { to: '/drive', label: 'Car Control', icon: 'ti-car', dock: true },
];
export const barTools = [...tools, { to: '/settings', label: 'Settings', icon: 'ti-settings' }];

export function velvetNavigation(workspace) {
  const legacy = sidebarNavigation(workspace);
  return {
    links: [
      { to: '/dashboard', label: 'Dashboard', icon: 'ti-layout-dashboard' },
      { to: '/today', label: 'Today', icon: 'ti-sun', items: [{ to: '/inbox', label: 'Inbox' }] },
      { to: '/ventures', label: 'Ventures', icon: 'ti-briefcase', items: legacy.folders.slice(0, 2).flatMap(f => f.items) },
      { to: '/studio', label: 'Studio', icon: 'ti-movie' },
      ...tools,
    ],
    folders: [{ id: 'folder:life', indexTo: '/life', label: 'Life', icon: 'ti-heart', items: lifePages }],
  };
}
