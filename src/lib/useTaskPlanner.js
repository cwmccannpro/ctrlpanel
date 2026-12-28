import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../components/AuthProvider.jsx';
import { useToast } from '../components/Toaster.jsx';
import { useCrud, useRows } from './useData.js';
import { doneColumn } from './commandPalette.js';
import { DEFAULT_MINS, clampDuration, findFreeSlot, missedBlocks, pruneDeletedBlocks, sanitizeBlocks, taskItems } from './taskBlocks.js';

/**
 * To Do tasks as calendar time blocks. Blocks live in
 * user_settings.ui_preferences.calendar.blocks ({ taskId: { start, mins } });
 * edits apply instantly and are saved in the background (reverted on failure).
 * Shared by the Calendar page and the Day Plan dashboard panel.
 */
export function useTaskPlanner() {
  const tasks = useCrud('tasks');
  const boards = useRows('boards', []);
  return useTaskPlannerFor(tasks, boards);
}

export function useTaskPlannerFor(taskStore, boardStore) {
  const { settings, updateUiPreferences } = useAuth();
  const toast = useToast();
  const { rows: tasks, patch, loading, error, reload } = taskStore;
  const { rows: boards, loading: loadingBoards, error: boardsError, reload: reloadBoards } = boardStore;

  const saved = settings?.ui_preferences?.calendar?.blocks;
  const [local, setLocal] = useState(null); // optimistic copy until the save lands
  useEffect(() => setLocal(null), [saved]);
  const blocks = useMemo(() => sanitizeBlocks(local ?? saved), [local, saved]);
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;

  const doneOf = useCallback(
    (task) => {
      const board = boards.find((b) => b.id === task.board_id);
      return String(task.column_name || '') === doneColumn(board);
    },
    [boards]
  );

  const commit = useCallback(
    async (next) => {
      const previous = blocksRef.current;
      blocksRef.current = next;
      setLocal(next);
      try {
        await updateUiPreferences('calendar', { blocks: next });
      } catch {
        blocksRef.current = previous;
        setLocal(previous);
        toast({ tone: 'error', message: 'Couldn’t save that change. Check your connection.' });
      }
    },
    [updateUiPreferences, toast]
  );

  const items = useMemo(() => taskItems(blocks, tasks, doneOf), [blocks, tasks, doneOf]);
  const openTasks = useMemo(() => tasks.filter((t) => !doneOf(t)), [tasks, doneOf]);
  // A block whose day has passed while the task is still open counts as missed:
  // the task goes back to the tray so it can be planned again.
  const missed = useMemo(() => missedBlocks(blocks, openTasks), [blocks, openTasks]);
  const unscheduled = useMemo(() => openTasks.filter((t) => !blocks[t.id] || missed[t.id]), [openTasks, blocks, missed]);
  // Blocks still worth showing as a plan (missed ones left out).
  const planned = useMemo(() => {
    const out = { ...blocks };
    for (const id of Object.keys(missed)) delete out[id];
    return out;
  }, [blocks, missed]);

  // Drop past blocks left behind by deleted tasks, once the task list has really loaded.
  useEffect(() => {
    if (loading || error || !tasks.length || local) return;
    const next = pruneDeletedBlocks(blocks, tasks);
    if (next) updateUiPreferences('calendar', { blocks: next }).catch(() => {});
  }, [loading, error, tasks, blocks, local, updateUiPreferences]);

  const schedule = useCallback(
    (taskId, start, mins) => {
      const cur = blocksRef.current[taskId];
      return commit({ ...blocksRef.current, [taskId]: { start: new Date(start).toISOString(), mins: clampDuration(mins ?? cur?.mins ?? DEFAULT_MINS) } });
    },
    [commit]
  );
  const unschedule = useCallback(
    (taskId) => {
      const { [taskId]: _gone, ...rest } = blocksRef.current;
      return commit(rest);
    },
    [commit]
  );
  const resize = useCallback(
    (taskId, mins) => {
      const cur = blocksRef.current[taskId];
      if (!cur) return undefined;
      return commit({ ...blocksRef.current, [taskId]: { ...cur, mins: clampDuration(mins) } });
    },
    [commit]
  );

  const toggleDone = useCallback(
    async (task) => {
      const board = boards.find((b) => b.id === task.board_id);
      const done = doneOf(task);
      const reopen = (Array.isArray(board?.columns) && board.columns.find((c) => c !== doneColumn(board))) || 'Backlog';
      const result = await patch(task.id, { column_name: done ? reopen : doneColumn(board) });
      if (!result.error && !done) toast({
        message: 'Completed “' + task.title + '”',
        action: { label: 'Undo', onClick: () => patch(task.id, { column_name: task.column_name }) },
      });
      return result;
    },
    [boards, doneOf, patch, toast]
  );

  /** Schedule or move a task and offer Undo. `title` names it when this hook hasn't loaded the row yet. */
  const place = useCallback(
    (taskId, start, mins, title) => {
      const prev = blocksRef.current[taskId];
      const task = tasks.find((t) => t.id === taskId);
      schedule(taskId, start, mins);
      const when = new Date(start).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
      toast({
        message: `${prev ? 'Moved' : 'Scheduled'} “${task?.title || title || 'task'}” · ${when}`,
        action: { label: 'Undo', onClick: () => (prev ? schedule(taskId, prev.start, prev.mins) : unschedule(taskId)) },
      });
    },
    [tasks, schedule, unschedule, toast]
  );

  /** Put a task in the first free gap at/after now (or `from`), around everything in `busyItems`. */
  const snapToNextFree = useCallback(
    (task, busyItems, { mins, from } = {}) => {
      const length = clampDuration(mins ?? blocksRef.current[task.id]?.mins ?? DEFAULT_MINS);
      const slot = findFreeSlot({ items: busyItems, from: from || new Date(), mins: length, skipTaskId: task.id });
      if (!slot) {
        toast({ tone: 'error', message: 'No free slot in the next 7 days.' });
        return null;
      }
      place(task.id, slot, length);
      return slot;
    },
    [place, toast]
  );

  return { tasks, openTasks, unscheduled, missed, planned, blocks, items, loading: loading || loadingBoards,
    error: error || boardsError, reload, reloadBoards, doneOf, schedule, place, unschedule, resize, toggleDone, snapToNextFree };
}
