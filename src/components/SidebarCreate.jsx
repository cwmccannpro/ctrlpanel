import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthProvider.jsx';
import { useWorkspace } from './WorkspaceProvider.jsx';
import { useToast } from './Toaster.jsx';
import Modal from './shared/Modal.jsx';
import { saveNote } from '../lib/knowledge.js';
import { notifyDataChanged } from '../lib/useData.js';
import '../styles/employees.css';

const EmployeeEditor = lazy(() => import('./employees/EmployeeEditor.jsx'));
const ProjectCreate = lazy(() => Promise.all([
  import('./projects/ProjectCreate.jsx'), import('../styles/projects.css'), import('../styles/projectsOverview.css'),
]).then(([component]) => component));
const BusinessCreate = lazy(() => Promise.all([
  import('./business/BusinessCreate.jsx'), import('../styles/projects.css'), import('../styles/projectsOverview.css'),
]).then(([component]) => component));
const QuickTask = lazy(() => import('./QuickTask.jsx'));

function QuickNote({ onCreated, onClose }) {
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  return <Modal title="New note" onClose={() => { if (!saving) onClose(); }}>
    <form className="employee-form" onSubmit={async e => {
      e.preventDefault(); if (saving || !title.trim()) return;
      setSaving(true); setError('');
      try { const note = await saveNote({ title: title.trim(), content: '', folder: '', tags: [], project_id: null }); notifyDataChanged('knowledge_notes'); onCreated(note); }
      catch (reason) { setError(reason.message || 'Could not create the note.'); setSaving(false); }
    }}>
      <label className="field"><span className="field-label">Title</span><input autoFocus className="input" required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></label>
      {error && <p className="employee-error" role="alert">{error}</p>}
      <button className="btn btn--accent" disabled={saving || !title.trim()}>{saving ? 'Creating…' : 'Create note'}</button>
    </form>
  </Modal>;
}

export default function SidebarCreate({ children }) {
  const [menu, setMenu] = useState(null);
  const [dialog, setDialog] = useState(null);
  const trigger = useRef(null);
  const list = useRef(null);
  const menuId = useId();
  const navigate = useNavigate();
  const { updateUiPreferences } = useAuth();
  const { projects } = useWorkspace();
  const toast = useToast();
  const closeDialog = () => { setDialog(null); trigger.current?.focus(); };
  useEffect(() => {
    if (!menu) return;
    list.current?.querySelector('button')?.focus({ preventScroll: true });
    const away = e => { if (!list.current?.contains(e.target) && !trigger.current?.contains(e.target)) setMenu(null); };
    const dismiss = () => setMenu(null);
    document.addEventListener('pointerdown', away);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', dismiss, true);
    return () => { document.removeEventListener('pointerdown', away); window.removeEventListener('resize', dismiss); window.removeEventListener('scroll', dismiss, true); };
  }, [menu]);
  const openMenu = () => {
    if (menu) { setMenu(null); return; }
    const rect = trigger.current.getBoundingClientRect();
    setMenu({ left: Math.max(8, Math.min(rect.left, window.innerWidth - 240)), top: rect.bottom + 6 });
  };
  return <>
    {children?.(setDialog)}
    <button ref={trigger} className="sidebar-create" type="button" aria-label="Create new" title="Create new" aria-haspopup="menu" aria-expanded={!!menu} aria-controls={menu ? menuId : undefined} onClick={openMenu} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); if (!menu) openMenu(); } }}><i className="ti ti-plus" aria-hidden="true" /></button>
    {menu && createPortal(<div ref={list} id={menuId} className="sidebar-create-menu" style={menu} role="menu" aria-label="Create new" onKeyDown={e => {
      if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); setMenu(null); trigger.current?.focus(); return; }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const items = [...list.current.querySelectorAll('button')];
      const index = items.indexOf(document.activeElement);
      items[e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    }}>
      {[['employee', 'New employee', 'ti-user-plus'], ['project', 'New project', 'ti-folder-plus'], ['business', 'New business', 'ti-building-store'], ['channel', 'New channel', 'ti-brand-youtube'], ['task', 'New task', 'ti-checkbox'], ['note', 'New note', 'ti-note']].map(([key, label, icon], index) => <div key={key}>{index === 1 && <div className="sidebar-create-separator" role="separator" />}<button role="menuitem" onClick={() => { setMenu(null); setDialog(key); }}><i className={`ti ${icon}`} aria-hidden="true" />{label}</button></div>)}
    </div>, document.body)}
    {dialog && createPortal(<div className="create-dialog"><Suspense fallback={<Modal title="Loading…" onClose={closeDialog}><p role="status">Loading…</p></Modal>}>
      {dialog === 'employee' && <EmployeeEditor onClose={closeDialog} onSave={async profile => {
        const id = crypto.randomUUID();
        await updateUiPreferences('employees', { [id]: profile });
        closeDialog(); navigate(`/employees/${id}`); toast(`${profile.name} created`);
      }} />}
      {dialog === 'business' && <BusinessCreate onClose={closeDialog} />}
      {['project', 'channel'].includes(dialog) && <ProjectCreate key={dialog} kind={dialog} onClose={closeDialog} onCreate={async row => { const saved = await projects.add(row); if (saved) { closeDialog(); navigate(`/projects/${saved.id}`); } return saved; }} />}
      {dialog === 'task' && <Modal title="New task" onClose={closeDialog}><QuickTask onClose={closeDialog} /></Modal>}
      {dialog === 'note' && <QuickNote onClose={closeDialog} onCreated={note => { closeDialog(); navigate(`/context?note=${note.id}`); }} />}
    </Suspense></div>, document.body)}
  </>;
}
