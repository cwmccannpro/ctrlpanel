import { useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthProvider.jsx';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import { useToast } from '../Toaster.jsx';
import Modal from '../shared/Modal.jsx';
import ProjectColorPicker from '../projects/ProjectColorPicker.jsx';
import ProjectIconPicker from '../projects/ProjectIconPicker.jsx';
import BusinessTabPicker from './BusinessTabPicker.jsx';
import { NEW_BUSINESS_TABS, normalizeTabs } from '../../lib/businessTabs.js';
import { createBusiness } from '../../lib/businessStore.js';
import { isEmail, normalizePhone, setupTasks } from '../../lib/business.js';
import { KINDS, iconOf } from '../../lib/projectKinds.js';
import { businessPath } from '../../lib/projectRoutes.js';
import { PROJECT_COLORS } from '../../lib/projectsOverview.js';
import '../../styles/business.css';

const blank = (color) => ({ name: '', email: '', phone: '', description: '', color });

/**
 * New business: a name and the tabs it needs. Everything else is under More details and can
 * wait. "Create and add another" keeps the dialog open for adding several in a row.
 */
export default function BusinessCreate({ onClose, stayOnPage = false }) {
  const formId = useId();
  const nameRef = useRef(null);
  const { settings, updateUiPreferences } = useAuth();
  const { projects, todoBoards } = useWorkspace();
  const navigate = useNavigate();
  const toast = useToast();
  const [draft, setDraft] = useState(() => blank(PROJECT_COLORS[0]));
  const [icon, setIcon] = useState(KINDS.business.icon);
  const [whose, setWhose] = useState('client');
  const [from, setFrom] = useState(''); // an existing project to turn into this business
  const [tabs, setTabs] = useState(() => normalizeTabs(settings?.ui_preferences?.businesses?.tabs, NEW_BUSINESS_TABS));
  const [checklist, setChecklist] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const change = (fields) => { setError(''); setDraft((current) => ({ ...current, ...fields })); };
  const plain = projects.rows.filter((row) => (row.kind || 'project') === 'project' && !String(row.id).startsWith('tmp-'))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const ids = tabs.map((tab) => tab.id);
  const hasChecklist = setupTasks('', ids).length > 0;

  function pickProject(id) {
    setFrom(id);
    const project = plain.find((row) => row.id === id);
    // Keep an icon that was chosen for the project; its plain default becomes the business one.
    setIcon(project && iconOf(project) !== KINDS.project.icon ? iconOf(project) : KINDS.business.icon);
    if (project) change({ name: project.name || '', description: project.description || '', color: project.color || PROJECT_COLORS[0] });
  }

  async function create(another) {
    const name = draft.name.trim();
    if (saving || !name) return;
    if (draft.email.trim() && !isEmail(draft.email)) { setError('Enter a valid email.'); return; }
    if (draft.phone.trim() && !normalizePhone(draft.phone)) { setError('Enter a valid phone number.'); return; }
    setSaving(true);
    setError('');
    const fields = { name, description: draft.description.trim(), color: draft.color };
    let project = plain.find((row) => row.id === from);
    if (project) {
      const { error: failed } = await projects.patch(project.id, fields);
      if (failed) { setError('Could not update the project. Try again.'); setSaving(false); return; }
      project = { ...project, ...fields };
    } else {
      project = await projects.add({ ...fields, kind: 'business', status: 'Active', goal: '', notes: '', files: [] });
      if (!project) { setError('Could not create the business. Try again.'); setSaving(false); return; }
    }
    if (icon !== KINDS.business.icon || from) {
      updateUiPreferences('projectIcons', { [project.id]: icon === KINDS.business.icon ? null : icon })
        .catch(() => toast({ tone: 'error', message: 'Created, but its icon could not be saved.' }));
    }
    try {
      await createBusiness(project, {
        name, kind: whose, email: draft.email.trim().toLowerCase(), phone: normalizePhone(draft.phone), tabs,
        boards: todoBoards.rows, addSetupTasks: checklist,
      });
      if (another) toast(`${name} added`);
    } catch (reason) {
      // The business page offers to finish the setup, so don't leave a second copy behind on retry.
      toast({ tone: 'error', message: reason.message });
    }
    if (another) {
      setDraft((current) => blank(current.color));
      setFrom('');
      setIcon(KINDS.business.icon);
      setSaving(false);
      requestAnimationFrame(() => nameRef.current?.focus());
    } else {
      onClose();
      if (!stayOnPage) navigate(businessPath(project.id));
    }
  }

  const close = () => { if (!saving) onClose(); };
  const canSave = !saving && Boolean(draft.name.trim());
  return (
    <Modal title="New business" className="project-create biz-create" onClose={close} footer={<>
      <button type="button" className="btn btn--ghost" disabled={saving} onClick={close}>Cancel</button>
      <button type="button" className="btn" disabled={!canSave} onClick={() => create(true)}>Create and add another</button>
      <button type="submit" form={formId} className="btn btn--accent" disabled={!canSave}>{saving ? 'Creating…' : 'Create'}</button>
    </>}>
      <form id={formId} className="project-form" aria-busy={saving} onSubmit={(event) => { event.preventDefault(); create(false); }}>
        <div className="biz-create-name">
          <label className="field"><span className="field-label">Name</span>
            <input ref={nameRef} className="input" value={draft.name} onChange={(event) => change({ name: event.target.value })} required autoFocus maxLength={120} placeholder="e.g. Acme Plumbing" />
          </label>
          <div className="segmented" role="group" aria-label="Whose business">
            {[['client', 'A client'], ['own', 'Mine']].map(([id, label]) => (
              <button key={id} type="button" className={whose === id ? 'active' : ''} aria-pressed={whose === id} onClick={() => setWhose(id)}>{label}</button>
            ))}
          </div>
        </div>
        <ProjectIconPicker value={icon} kind="business" color={draft.color} disabled={saving} onChange={setIcon} />
        <BusinessTabPicker tabs={tabs} onChange={setTabs} />
        <details className="biz-create-more">
          <summary>More details <span className="field-optional">optional</span></summary>
          {plain.length > 0 && (
            <label className="field"><span className="field-label">Start from a project</span>
              <select className="select" value={from} onChange={(event) => pickProject(event.target.value)}>
                <option value="">No, start fresh</option>
                {plain.map((row) => <option key={row.id} value={row.id}>{row.name || 'Untitled'}</option>)}
              </select>
            </label>
          )}
          <div className="project-form-row">
            <label className="field"><span className="field-label">Email</span>
              <input className="input" type="email" value={draft.email} onChange={(event) => change({ email: event.target.value })} placeholder="owner@business.com" /></label>
            <label className="field"><span className="field-label">Phone</span>
              <input className="input" type="tel" value={draft.phone} onChange={(event) => change({ phone: event.target.value })} /></label>
          </div>
          <label className="field"><span className="field-label">Description</span>
            <textarea className="input" rows={2} value={draft.description} onChange={(event) => change({ description: event.target.value })} placeholder="What do they do, and what are you doing for them?" />
          </label>
          <ProjectColorPicker value={draft.color} onChange={(color) => change({ color })} />
          {hasChecklist && <label className="biz-check"><input type="checkbox" checked={checklist} onChange={(event) => setChecklist(event.target.checked)} /> Add setup steps to its tasks</label>}
        </details>
        {error && <p className="project-error" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
