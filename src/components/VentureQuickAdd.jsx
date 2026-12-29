import { useRef, useState } from 'react';
import { useWorkspace } from './WorkspaceProvider.jsx';
import { NEW_BUSINESS_TABS } from '../lib/businessTabs.js';
import { createBusiness } from '../lib/businessStore.js';
import { KINDS, channelDefaults } from '../lib/projectKinds.js';
import { PROJECT_COLORS } from '../lib/projectsOverview.js';

const KIND_ORDER = ['business', 'channel', 'project'];

/** Name it, say what it is, press Enter. Repeat for everything you run. */
export default function VentureQuickAdd() {
  const { projects, todoBoards } = useWorkspace();
  const input = useRef(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState('business');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function add(e) {
    e.preventDefault();
    const label = name.trim();
    if (busy || !label) return;
    if (projects.rows.some((p) => p.name?.trim().toLowerCase() === label.toLowerCase())) { setError(`You already have “${label}”.`); return; }
    setBusy(true); setError('');
    try {
      const project = await projects.add({ name: label, status: 'Active', description: '', goal: '', notes: '', files: [], color: PROJECT_COLORS[projects.rows.length % PROJECT_COLORS.length],
        ...(kind === 'project' ? {} : { kind }), ...(kind === 'channel' ? { channel: { ...channelDefaults({ name: label }), guessed: true } } : {}) });
      if (!project) throw new Error('Could not add it. Try again.');
      setName('');
      if (kind === 'business') await createBusiness(project, { name: label, kind: 'own', tabs: NEW_BUSINESS_TABS, boards: todoBoards.rows, addSetupTasks: false });
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); requestAnimationFrame(() => input.current?.focus()); }
  }
  return <form className="vx-quick" onSubmit={add}>
    <input ref={input} className="input" aria-label="Name" placeholder="Name of a business, channel or project" autoFocus maxLength={120} value={name} onChange={(e) => { setName(e.target.value); setError(''); }} />
    <div className="segmented" role="group" aria-label="Type">{KIND_ORDER.map((id) => <button key={id} type="button" className={kind === id ? 'active' : ''} aria-pressed={kind === id} onClick={() => setKind(id)}>{KINDS[id].label}</button>)}</div>
    <button className="btn" disabled={busy || !name.trim()}>{busy ? 'Adding…' : 'Add'}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}
