import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { dashboardWriter } from '../lib/dashboardLayout.js';
import { saveUserSettings } from '../lib/supabase.js';
import { useCrud } from '../lib/useData.js';
import { socialApi } from '../lib/api.js';
import { useAuth } from './AuthProvider.jsx';
import { iconOf } from '../lib/projectKinds.js';

// Shared per-user projects, CRM pages, boards + socials so the sidebar
// sub-pages and their pages read/write the same state (stay in sync live).
const WorkspaceContext = createContext(null);

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}

/**
 * Social lists come from the backend and are shared by the sidebar and pages.
 * Keep YouTube's top-level fields for existing panels.
 */
const errorText = (reason, fallback) => reason?.message || fallback;

const emptySocialState = () => ({ loaded: false, platforms: Object.fromEntries(Object.keys(socialApi).map(key => [key, { ready: false, accounts: [], error: '', setup: null }])) });
function useSocials() {
  const { session } = useAuth();
  const userId = session?.user?.id;
  const activeUser = useRef(userId);
  const revision = useRef(0);
  activeUser.current = userId;
  const [state, setState] = useState(emptySocialState);
  const reload = useCallback(async () => {
    const pending = ++revision.current;
    const keys = Object.keys(socialApi);
    const results = await Promise.allSettled(keys.map(key => socialApi[key].status()));
    if (activeUser.current !== userId || pending !== revision.current) return;
    setState(previous => ({ owner: userId, loaded: true, platforms: Object.fromEntries(keys.map((key, index) => {
      const result = results[index];
      return [key, result.status === 'fulfilled'
        ? { ready: !!result.value.ready, accounts: result.value.channels || result.value.accounts || [], error: result.value.error || '', setup: result.value.setup }
        : { ...previous.platforms[key], error: errorText(result.reason, `Could not reach ${key}.`) }];
    })) }));
  }, [userId]);
  useEffect(() => { activeUser.current = userId; setState(emptySocialState()); if (userId) reload(); return () => { activeUser.current = null; revision.current++; }; }, [userId, reload]);
  useEffect(() => {
    if (!userId || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(`ctrlpanel-socials-${userId}`);
    channel.onmessage = (event) => { if (event.data === 'connected') reload(); };
    const params = new URLSearchParams(window.location.search);
    if (window.location.pathname.startsWith('/socials') && Object.keys(socialApi).some(key => params.get(key) === 'connected')) {
      channel.postMessage('connected');
    }
    return () => channel.close();
  }, [userId, reload]);
  const visibleState = state.owner === userId ? state : emptySocialState();
  const actions = Object.fromEntries(Object.keys(socialApi).map(key => [key, {
    ...visibleState.platforms[key],
    rename: async (id, label) => {
      const saved = await socialApi[key].rename(id, label || '');
      if (activeUser.current !== userId) return saved;
      revision.current++;
      setState(previous => ({ ...previous, platforms: { ...previous.platforms, [key]: { ...previous.platforms[key],
        accounts: previous.platforms[key].accounts.map(a => a.id === id ? { ...a, ...saved } : a) } } }));
      return saved;
    },
    disconnect: async id => {
      await socialApi[key].disconnect(id);
      if (activeUser.current !== userId) return;
      revision.current++;
      setState(previous => ({ ...previous, platforms: { ...previous.platforms, [key]: { ...previous.platforms[key],
        accounts: previous.platforms[key].accounts.filter(a => a.id !== id) } } }));
    },
  }]));
  return { loaded: visibleState.loaded, reload, ...actions.youtube, channels: actions.youtube.accounts,
    instagram: actions.instagram, x: actions.x, tiktok: actions.tiktok };
}
export function WorkspaceProvider({ children }) {
  const { user, settings } = useAuth();
  const dashboard = useMemo(() => dashboardWriter(user?.id, saveUserSettings), [user?.id]);
  const projectData = useCrud('projects', 'created_at');
  // Every project carries the icon to show. Choices are saved per project id in preferences.
  const icons = settings?.ui_preferences?.projectIcons;
  const projectRows = useMemo(() => projectData.rows.map((row) => ({ ...row, icon: iconOf(row, icons?.[row.id]) })), [projectData.rows, icons]);
  const projects = { ...projectData, rows: projectRows };
  const crmBoards = useCrud('crm_boards', 'created_at');
  const todoBoards = useCrud('boards', 'created_at');
  const socials = useSocials();
  return (
    <WorkspaceContext.Provider value={{ projects, crmBoards, todoBoards, socials, dashboard }}>
      {children}
    </WorkspaceContext.Provider>
  );
}
