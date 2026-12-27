import { useState } from 'react';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import { useToast } from '../Toaster.jsx';
import Modal from '../shared/Modal.jsx';
import { deleteBusinesses } from '../../lib/businessStore.js';
import { useRows } from '../../lib/useData.js';
import { ownBoard, tasksOfProject } from '../../lib/links.js';
import '../../styles/business.css';

const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Confirms deleting one or several businesses, and says exactly what goes and what stays. */
export default function BusinessDelete({ projects, onClose, onDeleted }) {
  const { todoBoards } = useWorkspace();
  const { rows: tasks, loading } = useRows('tasks', []);
  const toast = useToast();
  const [withBoards, setWithBoards] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const owners = projects.filter((project) => ownBoard(project, todoBoards.rows));
  const boards = owners.map((project) => ownBoard(project, todoBoards.rows));
  const onBoards = owners.reduce((sum, project) => sum + tasksOfProject(tasks, project, todoBoards.rows).length, 0);
  const one = projects.length === 1;
  const what = one ? `“${projects[0].name}”` : `${projects.length} businesses`;

  async function run() {
    setBusy(true);
    setError('');
    try {
      await deleteBusinesses(projects, withBoards ? boards : []);
      toast(`Deleted ${what}`);
      onDeleted?.();
      onClose();
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  }

  const close = () => { if (!busy) onClose(); };
  return (
    <Modal title={`Delete ${what}?`} className="biz-delete-modal" onClose={close} footer={<>
      <button type="button" className="btn btn--ghost" disabled={busy} onClick={close}>Cancel</button>
      <button type="button" className="btn btn--danger" disabled={busy} onClick={run}>{busy ? 'Deleting…' : 'Delete'}</button>
    </>}>
      {!one && <ul className="biz-delete-names">{projects.map((project) => <li key={project.id}>{project.name || 'Untitled'}</li>)}</ul>}
      <p className="body-text">Contacts, deals, reviews and automations are deleted for good. Notes and tasks stay.</p>
      {boards.length > 0 && (
        <label className="biz-check"><input type="checkbox" checked={withBoards} disabled={busy} onChange={(event) => setWithBoards(event.target.checked)} />
          Also delete {one ? 'its task board' : boards.length === 1 ? `the “${owners[0].name}” task board` : `their ${boards.length} task boards`} {!loading && `(${count(onBoards, 'task')})`}</label>
      )}
      {error && <p className="project-error" role="alert">{error}</p>}
    </Modal>
  );
}
