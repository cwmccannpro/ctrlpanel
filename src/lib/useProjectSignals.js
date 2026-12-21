import { useCallback, useEffect, useMemo, useState } from 'react';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import { dayKey } from './helpers.js';
import { queryTable } from './supabase.js';
import { projectSignals } from './projectsOverview.js';

const DATA_EVENT = 'ctrlpanel:data-changed';
const TASK_COLUMNS = 'id,title,board_id,column_name,due_date,priority,created_at';
const NOTE_COLUMNS = 'id,title,project_id,pinned,created_at,updated_at';

/**
 * Light task + note rows (no descriptions or note bodies) for project roll-ups, and the
 * signals derived from them. Reloads when anything announces a write to either table.
 */
export function useProjectSignals(projects) {
  const { todoBoards } = useWorkspace();
  const [data, setData] = useState({ tasks: [], notes: [], loading: true, error: null });

  const load = useCallback(async () => {
    try {
      const [tasks, notes] = await Promise.all([
        queryTable('tasks', { select: TASK_COLUMNS, order: 'created_at', limit: 5000 }),
        queryTable('knowledge_notes', { select: NOTE_COLUMNS, order: 'updated_at', limit: 3000 }),
      ]);
      const error = [tasks.error, notes.error].find((e) => e && e.message !== 'supabase-not-configured') || null;
      setData({ tasks: tasks.data || [], notes: (notes.data || []).filter((n) => n.project_id), loading: false, error });
    } catch (error) {
      setData((current) => ({ ...current, loading: false, error }));
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onChanged = (event) => ['tasks', 'knowledge_notes'].includes(event.detail?.table) && load();
    const onFocus = () => document.visibilityState === 'visible' && load();
    window.addEventListener(DATA_EVENT, onChanged);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener(DATA_EVENT, onChanged);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [load]);

  const today = dayKey(new Date());
  const signals = useMemo(
    () => projectSignals({ projects, tasks: data.tasks, boards: todoBoards.rows, notes: data.notes, today }),
    [projects, data.tasks, data.notes, todoBoards.rows, today]
  );
  return { signals, tasks: data.tasks, notes: data.notes, loading: data.loading, error: data.error, reload: load };
}
