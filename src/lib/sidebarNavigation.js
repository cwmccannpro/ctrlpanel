import { socialSections } from './socialPlatforms.js';
import { workspacePath } from './projectRoutes.js';
import { iconOf } from './projectKinds.js';
import { projectColor } from './projectsOverview.js';

// Stable route/folder IDs keep visibility choices intact after a rename.
// `dock: true` links start at the bottom until the user changes their placement.
export const TOP_LINKS = [
  { to: '/', label: 'Dashboard', icon: 'ti-layout-dashboard', end: true },
  { to: '/inbox', label: 'Inbox', icon: 'ti-inbox' },
  { to: '/calendar', label: 'Calendar', icon: 'ti-calendar' },
  { to: '/health', label: 'Health', icon: 'ti-heart' },
  { to: '/finance', label: 'Finance', icon: 'ti-coin' },
  { to: '/context', label: 'Knowledge graph', icon: 'ti-topology-star-3', dock: true },
  { to: '/read', label: 'Read', icon: 'ti-book-2', dock: true },
  { to: '/drive', label: 'Drive', icon: 'ti-car', dock: true },
  { to: '/room', label: 'Room Control', icon: 'ti-bulb', dock: true },
];

export const SIDEBAR_ROOT = 'root';
export const SIDEBAR_PINNED = 'sidebar:pinned';
export const SOCIAL_FOLDER_PREFIX = 'folder:socials:';
export const sidebarEntryId = (entry) => entry.id || entry.to;

const PINNED_DIVIDER = { id: SIDEBAR_PINNED, label: 'Pinned to bottom' };

function orderEntries(entries, saved) {
  if (!Array.isArray(saved)) return entries;
  const remaining = new Map(entries.map((entry) => [sidebarEntryId(entry), entry]));
  const ordered = [];
  for (const id of saved) {
    if (!remaining.has(id)) continue;
    ordered.push(remaining.get(id));
    remaining.delete(id);
  }
  return [...ordered, ...remaining.values()];
}

export function orderedSidebarEntries(navigation, order) {
  let saved = order?.[SIDEBAR_ROOT];
  if (Array.isArray(saved) && saved.includes('/drive') && !saved.includes('/read')) {
    const drive = saved.indexOf('/drive');
    saved = [...saved.slice(0, drive), '/read', ...saved.slice(drive)];
  }
  // Businesses split off from Projects on 2026-12-27; a saved order keeps them together.
  if (Array.isArray(saved) && saved.includes('folder:projects') && !saved.includes('folder:businesses')) {
    const at = saved.indexOf('folder:projects');
    saved = [...saved.slice(0, at), 'folder:businesses', ...saved.slice(at)];
  }
  const dividerIndex = Array.isArray(saved) ? saved.indexOf(SIDEBAR_PINNED) : -1;
  const orderedIds = new Set(dividerIndex < 0 ? [] : saved);
  const aboveDivider = new Set(dividerIndex < 0 ? [] : saved.slice(0, dividerIndex));
  const pinned = (entry) => {
    const id = sidebarEntryId(entry);
    return orderedIds.has(id) ? !aboveDivider.has(id) : Boolean(entry.dock);
  };
  const entries = [...navigation.links, ...navigation.folders];
  const orderChildren = (entry) => entry.items
    ? { ...entry, items: orderEntries(entry.items, order?.[entry.id]).map(orderChildren) }
    : entry;
  return [
    ...orderEntries(entries.filter((entry) => !pinned(entry)), saved),
    PINNED_DIVIDER,
    ...orderEntries(entries.filter(pinned), saved),
  ].map(orderChildren);
}

// Keep the saved slots of pages that haven't loaded or are temporarily unavailable.
export function mergeSidebarOrder(saved, moved) {
  if (!Array.isArray(saved)) return moved;
  const known = new Set(moved);
  let index = 0;
  const retained = [...new Set(saved.filter((id) => typeof id === 'string'))]
    .map((id) => known.has(id) ? moved[index++] : id);
  return [...retained, ...moved.slice(index)];
}

export function socialSidebarFolders(preferences) {
  return Object.entries(preferences || {})
    .filter(([id, label]) => id.startsWith(SOCIAL_FOLDER_PREFIX) && typeof label === 'string' && label.trim())
    .map(([id, label]) => ({ id, label, icon: 'ti-folder', emptyLabel: 'No accounts in this folder', items: [] }));
}

// CRM sheets are not a nav entry: each one lives in its project's Contacts section.
export function sidebarNavigation({ projects = [], socials, socialFolders } = {}) {
  const folders = socialSidebarFolders(socialFolders);
  const folderItems = new Map(folders.map((folder) => [folder.id, folder.items]));
  const socialItems = [...folders];
  for (const { label, to } of socialSections(socials)) {
    const items = folderItems.get(socialFolders?.[to]) || socialItems;
    items.push({ label, to });
  }
  const pages = (list) => list.map((p) => ({ label: p.name || 'Untitled', icon: iconOf(p), color: projectColor(p.color), to: workspacePath(p), contextTo: workspacePath(p, 'context') }));
  return {
    links: TOP_LINKS,
    folders: [
      {
        id: 'folder:businesses', label: 'Businesses', icon: 'ti-building-store', indexTo: '/businesses', emptyLabel: 'No businesses yet',
        items: pages(projects.filter((p) => p.kind === 'business')),
      },
      {
        // Plain projects and channels.
        id: 'folder:projects', label: 'Projects', icon: 'ti-briefcase', indexTo: '/projects', emptyLabel: 'No projects yet',
        items: pages(projects.filter((p) => p.kind !== 'business')),
      },
      {
        id: 'folder:socials', label: 'Socials', icon: 'ti-share', indexTo: '/socials', emptyLabel: 'No accounts yet',
        items: socialItems,
      },
    ],
  };
}

// Absence means visible, so existing accounts and newly added sections keep
// their current navigation. Only an explicit false hides an entry.
export const sidebarItemVisible = (visibility, id) => (visibility?.[id] ?? (id === '/context' ? visibility?.['/knowledge'] : undefined)) !== false;

export function visibleSidebarNavigation(navigation, visibility) {
  const visible = (entry) => sidebarItemVisible(visibility, sidebarEntryId(entry));
  const filterChildren = (folder) => {
    const items = folder.items.filter(visible).map((item) => item.items ? filterChildren(item) : item);
    return { ...folder, items, emptyLabel: folder.items.length && !items.length ? 'All pages hidden' : folder.emptyLabel };
  };
  return {
    links: navigation.links.filter(visible),
    folders: navigation.folders
      .filter(visible)
      .map(filterChildren)
      // An empty static folder has no destinations; dynamic folders retain
      // their Manage link, including when no pages/accounts exist yet.
      .filter((folder) => folder.items.length || folder.indexTo),
  };
}
