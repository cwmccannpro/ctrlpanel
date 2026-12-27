import { useMemo, useState } from 'react';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import { useToast } from '../Toaster.jsx';
import KanbanBoard from '../KanbanBoard.jsx';
import ProjectTasks from '../ProjectTasks.jsx';
import Spinner from '../shared/Spinner.jsx';
import { columnsOf } from '../../lib/boards.js';
import { ownBoard } from '../../lib/links.js';
import { KANBAN_COLUMNS } from '../../lib/mockData.js';
import { giveOwnBoard } from '../../lib/businessStore.js';
import { updateTodoColumns } from '../../lib/supabase.js';
import { notifyDataChanged, useCrud } from '../../lib/useData.js';

/**
 * The Task board tab. A business with its own board gets the whole board here (the same board
 * as Calendar → Task board). One that still uses a column on a shared board sees that list,
 * with a button to move it to a board of its own.
 */
export default function BusinessTasks({ project }) {
  const { projects, todoBoards } = useWorkspace();
  const board = ownBoard(project, todoBoards.rows);
  const linked = todoBoards.rows.find((row) => row.id === project.todo_board_id);
  if (board) return <OwnBoard board={board} />;
  if (todoBoards.loading) return <div className="placeholder project-loading"><Spinner large /></div>;
  const shared = projects.rows.some((other) => other.id !== project.id
    && other.todo_board_id === project.todo_board_id && other.todo_column_name === project.todo_column_name);
  return <SharedList project={project} board={linked} shared={Boolean(linked) && shared} />;
}

function OwnBoard({ board }) {
  const toast = useToast();
  const { projects, todoBoards } = useWorkspace();
  const tasks = useCrud('tasks', 'created_at');
  const mine = useMemo(() => tasks.rows.filter((task) => task.board_id === board.id), [tasks.rows, board.id]);
  const columns = columnsOf(board, KANBAN_COLUMNS);

  async function saveColumns(next, previous, target) {
    try {
      await updateTodoColumns(board.id, columns, next, previous, target);
      await Promise.all([todoBoards.reload(), ...(previous ? [tasks.reload(), projects.reload()] : [])]);
    } catch (error) {
      toast({ tone: 'error', message: error.message });
      await todoBoards.reload();
    }
  }
  if (tasks.loading && !tasks.rows.length) return <div className="placeholder project-loading"><Spinner large /></div>;
  return <KanbanBoard columns={columns} tasks={mine} boardId={board.id} onColumns={saveColumns}
    addTask={tasks.add} patchTask={tasks.patch} removeTask={tasks.remove} />;
}

function SharedList({ project, board, shared }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function split() {
    setBusy(true);
    try {
      await giveOwnBoard(project, project.name, { moveTasks: Boolean(board) && !shared });
      toast(`${project.name} has its own board`);
    } catch (error) {
      toast({ tone: 'error', message: error.message });
      notifyDataChanged('projects');
    }
    setBusy(false);
  }
  return (
    <section className="biz-shared-tasks">
      <div className="biz-note">
        <span>{!board ? 'No task board yet.'
          : shared ? `Its tasks share “${project.todo_column_name}” on the ${board.name} board with another project, so they would stay there.`
            : `Its tasks are one list, “${project.todo_column_name}”, on the ${board.name} board.`}</span>
        <button type="button" className="btn btn--accent btn--sm" disabled={busy} onClick={split}>
          <i className="ti ti-layout-kanban" aria-hidden="true" /> {busy ? 'Setting up…' : board && !shared ? 'Move them to its own board' : 'Give it its own board'}
        </button>
      </div>
      {board && <ProjectTasks key={`${board.id}:${project.todo_column_name}`} board={board} column={project.todo_column_name} />}
    </section>
  );
}
