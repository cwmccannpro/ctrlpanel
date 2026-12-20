import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useWorkspace } from './WorkspaceProvider.jsx';
import { columnsOf } from '../lib/boards.js';
import { KANBAN_COLUMNS } from '../lib/mockData.js';
import TaskQuickAdd from './TaskQuickAdd.jsx';

export default function QuickTask({ onClose }) {
  const { todoBoards } = useWorkspace();
  const [boardId, setBoardId] = useState('');
  const [columnName, setColumnName] = useState('');
  const boards = todoBoards.rows.filter(row => !String(row.id).startsWith('tmp-'));
  const board = boards.find(row => row.id === boardId) || boards[0];
  const columns = columnsOf(board, KANBAN_COLUMNS);
  const column = columns.includes(columnName) ? columnName : columns[0];
  return <div className="employee-form">
    {todoBoards.loading ? <p role="status">Loading boards…</p> : board ? <>
      <label className="field"><span className="field-label">Board</span><select className="select" autoFocus value={board.id} onChange={e => { setBoardId(e.target.value); setColumnName(''); }}>{boards.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <label className="field"><span className="field-label">Column</span><select className="select" value={column} onChange={e => setColumnName(e.target.value)}>{columns.map(name => <option key={name}>{name}</option>)}</select></label>
      <TaskQuickAdd board={board} column={column} />
    </> : <p><Link className="btn" to="/calendar/board" onClick={onClose}>Create a task board ↗</Link></p>}
    {todoBoards.error && <p role="alert">Could not load your boards. <button className="btn" onClick={todoBoards.reload}>Retry</button></p>}
  </div>;
}
