import { useState } from 'react';
import { NEW_BUSINESS_TABS } from '../../lib/businessTabs.js';
import BusinessTabPicker from './BusinessTabPicker.jsx';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import { useToast } from '../Toaster.jsx';
import { createBusiness } from '../../lib/businessStore.js';

/** Shown on a project that is not a business yet. */
export default function BusinessEnable({ project, onCreated }) {
  const { todoBoards } = useWorkspace();
  const toast = useToast();
  const [name, setName] = useState(project.name);
  const [kind, setKind] = useState('client');
  const [tabs, setTabs] = useState(NEW_BUSINESS_TABS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const linked = Boolean(project.todo_board_id && project.todo_column_name);

  async function enable(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await createBusiness(project, { name, kind, tabs, boards: todoBoards.rows });
      toast(`${name} is a business now`);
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
      <p>It moves to Businesses, with the tabs you pick.{linked ? ' Its tasks stay in the list they are in.' : ''}</p>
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
      <BusinessTabPicker tabs={tabs} onChange={setTabs} />
      {error && <p className="project-error" role="alert">{error}</p>}
      <button className="btn btn--accent" type="submit" disabled={busy || !name.trim()}>{busy ? 'Setting up…' : 'Make it a business'}</button>
    </form>
  );
}
