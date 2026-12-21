import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthProvider.jsx';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import { useToast } from '../Toaster.jsx';
import { createBusiness, createChannel } from '../../lib/businessStore.js';
import { CHANNEL_ENGINES, CHANNEL_PLATFORMS, KINDS, channelDefaults, channelSlug, isKind } from '../../lib/projectKinds.js';
import { projectPath } from '../../lib/projectRoutes.js';
import Modal from '../shared/Modal.jsx';
import ProjectColorPicker from './ProjectColorPicker.jsx';
import { columnsOf } from '../../lib/boards.js';
import { KANBAN_COLUMNS } from '../../lib/mockData.js';
import { PROJECT_COLORS, PROJECT_STATUSES } from '../../lib/projectsOverview.js';
import '../../styles/business.css';

/**
 * New project, business or channel. Linking a To Do column is optional but is what lights up
 * the open / overdue / next-task signals on the overview. A business also gets contacts,
 * pipeline, lead form and automations; a channel gets Content Factory setup tasks.
 */
export default function ProjectCreate({ initialStatus = 'Active', kind: initialKind = 'project', onCreate, onClose }) {
  const formId = useId();
  const { user } = useAuth();
  const { todoBoards } = useWorkspace();
  const navigate = useNavigate();
  const toast = useToast();
  const kind = isKind(initialKind) ? initialKind : 'project';
  const noun = KINDS[kind].label.toLowerCase();
  const [whose, setWhose] = useState('client');
  const [channel, setChannel] = useState(() => channelDefaults({ platforms: ['youtube', 'tiktok', 'instagram'] }));
  const changeChannel = (fields) => setChannel((current) => ({ ...current, ...fields }));
  const [draft, setDraft] = useState({
    name: '', status: PROJECT_STATUSES.includes(initialStatus) ? initialStatus : 'Active', description: '', goal: '',
    color: PROJECT_COLORS[0], todo_board_id: '', todo_column_name: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const boards = todoBoards.rows.filter((board) => board.user_id === user?.id && !String(board.id).startsWith('tmp-'));
  const board = boards.find((option) => option.id === draft.todo_board_id);
  const columns = board ? columnsOf(board, KANBAN_COLUMNS) : [];
  const slug = channel.slug || channelSlug(draft.name);
  const canSave = !saving && draft.name.trim() && (!draft.todo_board_id || columns.includes(draft.todo_column_name))
    && (kind !== 'channel' || (slug && channel.platforms.length));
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
        // The kind columns arrive with the business workspaces update; a plain project doesn't need them.
        ...(kind === 'channel' ? { kind, channel: channelDefaults({ ...channel, slug, name: draft.name }) } : {}),
      };
      const created = await onCreate(row);
      if (!created) throw new Error(`Could not create the ${noun}. Try again.`);
      // Business: contacts, pipeline, lead form, review requests and starter automations.
      // Channel: Content Factory setup tasks. Both land in the project's list (a new column on
      // the Clients or Channels board when none is linked).
      const setup = kind === 'business' ? createBusiness(created, { name: created.name, kind: whose, boards: todoBoards.rows })
        : kind === 'channel' ? createChannel(created, { boards: todoBoards.rows }) : null;
      setup?.then(() => navigate(projectPath(created.id, kind)))
        .catch((reason) => toast({ tone: 'error', message: reason.message }));
    } catch (reason) {
      setError(reason.message || `Could not create the ${noun}.`);
      setSaving(false);
    }
  }

  const close = () => { if (!saving) onClose(); };
  return (
    <Modal title={`New ${noun}`} className="project-create" onClose={close} footer={<>
      <button type="button" className="btn btn--ghost" disabled={saving} onClick={close}>Cancel</button>
      <button type="submit" form={formId} className="btn btn--accent" disabled={!canSave}>{saving ? 'Creating…' : `Create ${noun}`}</button>
    </>}>
      <form id={formId} className="project-form" onSubmit={submit} aria-busy={saving}>
        <div className="project-form-row project-form-row--name">
          <label className="field"><span className="field-label">{KINDS[kind].label} name</span>
            <input className="input" value={draft.name} onChange={(event) => change({ name: event.target.value })} required autoFocus maxLength={120}
              placeholder={{ project: 'e.g. Website relaunch', business: 'e.g. Acme Plumbing', channel: 'e.g. Strange Remedies' }[kind]} />
          </label>
          <label className="field"><span className="field-label">Status</span>
            <select className="select" value={draft.status} onChange={(event) => change({ status: event.target.value })}>
              {PROJECT_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
        </div>
        {kind === 'business' && (
          <div className="segmented" role="group" aria-label="Whose business">
            {[['client', 'A client'], ['own', 'Mine']].map(([id, label]) => (
              <button key={id} type="button" className={whose === id ? 'active' : ''} aria-pressed={whose === id} onClick={() => setWhose(id)}>{label}</button>
            ))}
          </div>
        )}
        {kind === 'channel' && (
          <>
            <div className="project-form-row">
              <label className="field"><span className="field-label">Niche</span>
                <input className="input" value={channel.niche} maxLength={200} onChange={(event) => changeChannel({ niche: event.target.value })} placeholder="e.g. Odd old-time medical cures" />
              </label>
              <label className="field"><span className="field-label">Folder</span>
                <input className="input" value={channel.slug} placeholder={channelSlug(draft.name) || 'channelname'} pattern="[a-z0-9]+" maxLength={40}
                  onChange={(event) => changeChannel({ slug: channelSlug(event.target.value) })} />
              </label>
            </div>
            <div className="project-form-row">
              <label className="field"><span className="field-label">Engine</span>
                <select className="select" value={channel.engine} onChange={(event) => changeChannel({ engine: event.target.value })}>
                  {Object.entries(CHANNEL_ENGINES).map(([id, engine]) => <option key={id} value={id}>{engine.label}</option>)}
                </select>
              </label>
              <label className="field"><span className="field-label">Posts a day</span>
                <input className="input" type="number" min={1} max={6} value={channel.perDay} onChange={(event) => changeChannel({ perDay: Number(event.target.value) })} />
              </label>
            </div>
            <div className="channel-platforms" role="group" aria-label="Platforms">
              {CHANNEL_PLATFORMS.map((platform) => {
                const on = channel.platforms.includes(platform.id);
                return (
                  <button key={platform.id} type="button" className={`chip${on ? ' is-on' : ''}`} aria-pressed={on}
                    onClick={() => changeChannel({ platforms: on ? channel.platforms.filter((id) => id !== platform.id) : [...channel.platforms, platform.id] })}>
                    <i className={`ti ${platform.icon}`} aria-hidden="true" />{platform.label}
                  </button>
                );
              })}
            </div>
            <label className="project-business-toggle">
              <button type="button" role="switch" aria-checked={channel.autopilot} className={`switch ${channel.autopilot ? 'on' : ''}`} onClick={() => changeChannel({ autopilot: !channel.autopilot })} />
              <span>Autopilot <span className="field-optional">make and post every day once set up</span></span>
            </label>
          </>
        )}
        <label className="field"><span className="field-label">Description</span>
          <textarea className="input" rows={2} value={draft.description} onChange={(event) => change({ description: event.target.value })}
            placeholder={{ project: 'What is this project about?', business: 'What do they do, and what are you doing for them?', channel: 'What is the channel about?' }[kind]} />
        </label>
        {kind === 'project' && (
          <label className="field"><span className="field-label">Goal</span>
            <input className="input" value={draft.goal} onChange={(event) => change({ goal: event.target.value })} placeholder="What does done look like?" />
          </label>
        )}
        <ProjectColorPicker value={draft.color} onChange={(color) => change({ color })} />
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
