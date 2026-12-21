import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthProvider.jsx';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import { useToast } from '../Toaster.jsx';
import { createBusiness } from '../../lib/businessStore.js';
import { projectPath } from '../../lib/projectRoutes.js';
import Modal from '../shared/Modal.jsx';
import ProjectColorPicker from './ProjectColorPicker.jsx';
import { columnsOf } from '../../lib/boards.js';
import { KANBAN_COLUMNS } from '../../lib/mockData.js';
import { PROJECT_COLORS, PROJECT_STATUSES } from '../../lib/projectsOverview.js';

/**
 * New-project dialog. Linking a To Do column is optional but is what lights up the
 * open / overdue / next-task signals on the overview.
 */
export default function ProjectCreate({ initialStatus = 'Active', onCreate, onClose }) {
  const formId = useId();
  const { user } = useAuth();
  const { todoBoards } = useWorkspace();
  const navigate = useNavigate();
  const toast = useToast();
  const [asBusiness, setAsBusiness] = useState(true);
  const [draft, setDraft] = useState({
    name: '', status: PROJECT_STATUSES.includes(initialStatus) ? initialStatus : 'Active', description: '', goal: '',
    color: PROJECT_COLORS[0], todo_board_id: '', todo_column_name: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const boards = todoBoards.rows.filter((board) => board.user_id === user?.id && !String(board.id).startsWith('tmp-'));
  const board = boards.find((option) => option.id === draft.todo_board_id);
  const columns = board ? columnsOf(board, KANBAN_COLUMNS) : [];
  const canSave = !saving && draft.name.trim() && (!draft.todo_board_id || columns.includes(draft.todo_column_name));
  const change = (fields) => { setError(''); setDraft((current) => ({ ...current, ...fields })); };

  async function submit(event) {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      const row = {
        name: draft.name.trim(), status: draft.status, description: draft.description.trim(), goal: draft.goal.trim(),
        color: draft.color, notes: '', files: [],
        ...(draft.todo_board_id ? { todo_board_id: draft.todo_board_id, todo_column_name: draft.todo_column_name } : {}),
      };
      const created = await onCreate(row);
      if (!created) throw new Error('Could not create the project. Try again.');
      if (asBusiness) {
        // Business tools: contacts, pipeline, lead form, review requests and starter automations,
        // with tasks landing in this project's list (a new Clients board column when none is linked).
        createBusiness(created, { name: created.name, boards: todoBoards.rows })
          .then(() => navigate(projectPath(created.id, 'business')))
          .catch((reason) => toast({ tone: 'error', message: reason.message }));
      }
    } catch (reason) {
      setError(reason.message || 'Could not create the project.');
      setSaving(false);
    }
  }

  const close = () => { if (!saving) onClose(); };
  return (
    <Modal title="New project" className="project-create" onClose={close} footer={<>
      <button type="button" className="btn btn--ghost" disabled={saving} onClick={close}>Cancel</button>
      <button type="submit" form={formId} className="btn btn--accent" disabled={!canSave}>{saving ? 'Creating…' : 'Create project'}</button>
    </>}>
      <form id={formId} className="project-form" onSubmit={submit} aria-busy={saving}>
        <div className="project-form-row project-form-row--name">
          <label className="field"><span className="field-label">Project name</span>
            <input className="input" value={draft.name} onChange={(event) => change({ name: event.target.value })} required autoFocus maxLength={120} placeholder="e.g. Website relaunch" />
          </label>
          <label className="field"><span className="field-label">Status</span>
            <select className="select" value={draft.status} onChange={(event) => change({ status: event.target.value })}>
              {PROJECT_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
        </div>
        <label className="field"><span className="field-label">Description</span>
          <textarea className="input" rows={2} value={draft.description} onChange={(event) => change({ description: event.target.value })} placeholder="What is this project about?" />
        </label>
        <label className="field"><span className="field-label">Goal</span>
          <input className="input" value={draft.goal} onChange={(event) => change({ goal: event.target.value })} placeholder="What does done look like?" />
        </label>
        <ProjectColorPicker value={draft.color} onChange={(color) => change({ color })} />
        <label className="project-business-toggle">
          <button type="button" role="switch" aria-checked={asBusiness} className={`switch ${asBusiness ? 'on' : ''}`} onClick={() => setAsBusiness(!asBusiness)} />
          <span>Business tools <span className="field-optional">contacts, pipeline, lead form, reviews and automations</span></span>
        </label>
        <fieldset className="project-settings-section">
          <legend>Link Calendar tasks <span className="field-optional">optional</span></legend>
          <div className="project-settings-board">
            <label className="field"><span className="field-label">Board</span>
              <select className="select" value={draft.todo_board_id} disabled={todoBoards.loading}
                onChange={(event) => change({ todo_board_id: event.target.value, todo_column_name: '' })}>
                <option value="">Not linked</option>
                {boards.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </label>
            <label className="field"><span className="field-label">Column</span>
              <select className="select" value={draft.todo_column_name} disabled={!board}
                onChange={(event) => change({ todo_column_name: event.target.value })}>
                <option value="">Choose a column</option>
                {columns.map((name) => <option key={name}>{name}</option>)}
              </select>
            </label>
          </div>
        </fieldset>
        {error && <p className="project-error" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
