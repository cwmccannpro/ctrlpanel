import { useState } from 'react';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import { useToast } from '../Toaster.jsx';
import { CLIENT_BOARD, createBusiness } from '../../lib/businessStore.js';

/** Shown on a project that is not a business yet. */
export default function BusinessEnable({ project, onCreated }) {
  const { todoBoards } = useWorkspace();
  const toast = useToast();
  const [name, setName] = useState(project.name);
  const [kind, setKind] = useState('client');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const linked = Boolean(project.todo_board_id && project.todo_column_name);

  async function enable(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await createBusiness(project, { name, kind, boards: todoBoards.rows });
      toast('Business tools are on');
      onCreated?.();
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  }

  return (
    <form className="biz-enable card" onSubmit={enable}>
      <i className="ti ti-building-store biz-enable-icon" aria-hidden="true" />
      <h2>Run this as a business</h2>
      <p>Adds contacts, a deal pipeline, a lead form, review requests, Google reviews and starter automations.
        {linked ? ' Tasks go to this project\'s task list.' : ` Tasks go to a new list on the ${CLIENT_BOARD} board.`}</p>
      <div className="biz-enable-row">
        <label className="field"><span className="field-label">Business name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
        </label>
        <label className="field"><span className="field-label">Whose business</span>
          <select className="select" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="client">A client's</option>
            <option value="own">My own</option>
          </select>
        </label>
      </div>
      {error && <p className="project-error" role="alert">{error}</p>}
      <button className="btn btn--accent" type="submit" disabled={busy || !name.trim()}>{busy ? 'Setting up…' : 'Turn on business tools'}</button>
    </form>
  );
}
