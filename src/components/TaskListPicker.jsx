import { useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from './shared/Modal.jsx';
import { useWorkspace } from './WorkspaceProvider.jsx';
import { OTHER } from '../lib/calendarTasks.js';
import { columnsOf } from '../lib/boards.js';
import { doneColumn } from '../lib/commandPalette.js';
import { KANBAN_COLUMNS } from '../lib/mockData.js';

export default function TaskListPicker({ sources, widgets, onToggle, onClose }) {
  const { projects, todoBoards } = useWorkspace();
  const [linking, setLinking] = useState(null);
  const [choice, setChoice] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const options = todoBoards.rows.filter(board => !board.id.startsWith('tmp-')).flatMap(board =>
    columnsOf(board, KANBAN_COLUMNS).filter(column => column !== doneColumn(board))
      .map(column => ({ board, column })));
  const target = options.find(({ board, column }) => board.id + ':' + column === choice);
  const back = () => { setLinking(null); setChoice(''); setError(''); };

  // A project link is a separate explicit save. Canceling layout edits only
  // changes which lists are displayed, never the project's board or its tasks.
  async function link() {
    if (!target || saving) return;
    setSaving(true);
    try {
      const result = await projects.patch(linking.id, {
        todo_board_id: target.board.id, todo_column_name: target.column,
      });
      if (result.error) {
        setError('Could not link the column. Try again.');
        return;
      }
      onToggle(linking.id);
      back();
    } finally { setSaving(false); }
  }

  if (linking) return <Modal key="link" title={'Link ' + linking.name} onClose={() => !saving && back()} footer={<>
    <button className="btn btn--ghost" disabled={saving} onClick={back}>Back</button>
    {options.length > 0 && <button className="btn btn--accent" disabled={saving || !target} onClick={link}>
      {saving ? 'Saving…' : 'Save project link'}
    </button>}
  </>}>
    <div className="task-link-form">
      {options.length ? <>
        <label className="field-label" htmlFor="project-list-target">Board and column</label>
        <select id="project-list-target" className="select" autoFocus value={choice} disabled={saving} onChange={e => setChoice(e.target.value)}>
          <option value="">Choose a column</option>
          {options.map(({ board, column }) => <option key={board.id + ':' + column} value={board.id + ':' + column}>{board.name} · {column}</option>)}
        </select>
        <p className="body-text">This saves the column on the project immediately. Its tasks will appear here and on the project page.</p>
        {target && sources.some(s => s.board?.id === target.board.id && s.column === target.column) &&
          <p className="body-text">Another project already uses this column. Both projects will show the same tasks.</p>}
      </> : <Link className="btn" to="/calendar/board">Create a board or add a column ↗</Link>}
      {error && <p role="alert">{error}</p>}
    </div>
  </Modal>;

  const choices = [...sources, { id: OTHER, name: 'Other tasks', linked: true }]
    .filter(source => source.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <Modal title="Choose task lists" onClose={onClose} footer={
    <button className="btn btn--accent" onClick={onClose}>Arrange lists</button>}>
    {sources.length > 6 && <input type="search" className="input" placeholder="Find a project" aria-label="Find a project" value={search} onChange={e => setSearch(e.target.value)} />}
    <div className="task-picker">
      {choices.map(source => {
        const { id, name, board, column, linked, completed } = source;
        const selected = widgets.some(w => w.id === id);
        const available = linked && !completed;
        const detail = id === OTHER ? 'Open tasks outside the selected lists' :
          !linked ? 'Link a task column' : completed ? 'Choose an open column' : board.name + ' · ' + column;
        return <button key={id} aria-pressed={available ? selected : undefined}
          onClick={() => available ? onToggle(id) : setLinking(source)}>
          <i className={'ti ' + (id === OTHER ? 'ti-stack-2' : 'ti-folder')} style={{ color: source.project?.color }} />
          <span>{name}<small>{detail}</small></span>
          <i className={'ti ' + (!available ? 'ti-link' : selected ? 'ti-circle-check-filled' : 'ti-circle')} />
        </button>;
      })}
      {!choices.length && <p>No matching projects</p>}
      {!sources.length && <Link to="/projects"><i className="ti ti-folder-plus" /> Create a project ↗</Link>}
    </div>
  </Modal>;
}
