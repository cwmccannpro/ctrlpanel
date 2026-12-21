import useSectionSettings from '../lib/useSectionSettings.js';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CrmSheet from './CrmSheet.jsx';
import LinkSheetModal from './LinkSheetModal.jsx';
import SheetsLogo from './SheetsLogo.jsx';
import { useWorkspace } from './WorkspaceProvider.jsx';
import { update, insert, remove, linkProjectCrm } from '../lib/supabase.js';
import { clearSheetCache } from '../lib/sheetsCache.js';
import { useProjectContacts } from '../lib/useProjectContacts.js';
import { crmPath, projectPath } from '../lib/projectRoutes.js';
import Modal from './shared/Modal.jsx';
import '../styles/crm.css';

export default function ProjectCrm({ showTitle, project, boardId = project?.crm_board_id, onBoardChange }) {
  const { crmBoards, projects } = useWorkspace();
  const [options, setOptions] = useState(false);
  useSectionSettings('crm', setOptions);
  const [linking, setLinking] = useState(false);
  const [linkNonce, setLinkNonce] = useState(0); // bump after (re)connecting so the sheet view reloads
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const projectsTrigger = useRef(null);
  const available = crmBoards.rows;
  const board = available.find((b) => b.id === boardId);
  const linkedProjects = board ? projects.rows.filter((item) => item.crm_board_id === board.id) : [];
  const legacy = useProjectContacts(board && !board.spreadsheet_id ? board.id : null);

  const saveBoard = async (patch) => {
    const result = await update('crm_boards', boardId, patch);
    if (result.error) throw new Error(result.error.message);
    if (!result.data?.length) throw new Error('This CRM page is no longer available.');
    // Linking the page to a different spreadsheet: forget what we cached for the old one.
    if (patch.spreadsheet_id && board?.spreadsheet_id && patch.spreadsheet_id !== board.spreadsheet_id) clearSheetCache(board.spreadsheet_id);
    await crmBoards.reload();
  };
  const run = async (action) => {
    setError('');
    setBusy(true);
    try { await action(); } catch (e) { setError(e.message || 'Could not save this change.'); }
    finally { setBusy(false); }
  };
  const newBoard = () => {
    const name = prompt('CRM page name?', project?.name || '')?.trim();
    if (!name) return;
    run(async () => {
      const result = await insert('crm_boards', [{ name, columns: [] }]);
      if (result.error) throw new Error(result.error.message);
      const id = result.data?.[0]?.id;
      if (!id) throw new Error('CRM page could not be created.');
      await crmBoards.reload();
      await onBoardChange(id);
    });
  };
  const renameBoard = () => {
    const name = prompt('Rename CRM page', board.name)?.trim();
    if (name) run(() => saveBoard({ name }));
  };
  const deleteBoard = () => {
    if (!confirm(`Delete CRM page “${board.name}”? The Google spreadsheet will stay in Sheets.`)) return;
    run(async () => {
      const result = await remove('crm_boards', boardId);
      if (result.error) throw new Error(result.error.message);
      await crmBoards.reload();
      await onBoardChange(null);
    });
  };

  return (
    <div className="crm-page">
      <div className="toolbar crm-page-toolbar">
        {showTitle && <h1 className="page-title">CRM</h1>}
        <select className="select" aria-label={project ? 'Project CRM page' : 'CRM page'} value={boardId || ''} disabled={busy || crmBoards.loading} onChange={(e) => {
          const next = e.target.value || null;
          run(() => onBoardChange(next));
        }}>
          <option value="">{project ? 'Select a CRM page' : 'All CRM pages'}</option>
          {available.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <button className="btn btn--ghost btn--icon" aria-label="New CRM page" title="New CRM page" onClick={newBoard} disabled={busy}><i className="ti ti-plus" /></button>
        {board && (
          <>
            {!board.spreadsheet_id && <button className="btn btn--ghost btn--icon" title="Connect Google Sheets" aria-label="Connect Google Sheets" onClick={() => setLinking(true)}><SheetsLogo /></button>}
            {options && <Modal title="CRM page settings" onClose={() => setOptions(false)}>
              <p className="body-text">{board.name}</p>
              <div className="row" style={{ flexWrap: 'wrap', marginTop: 16 }}>
                <button className="btn" onClick={renameBoard} disabled={busy}>Rename page</button>
                <button className="btn" onClick={() => { setOptions(false); setLinking(true); }}>
                  {board.spreadsheet_id ? 'Change spreadsheet' : 'Connect Google Sheets'}
                </button>
                {!project && !projects.loading && !projects.error && !linkedProjects.length &&
                  <button className="btn btn--danger" onClick={deleteBoard} disabled={busy}>Delete page</button>}
              </div>
              {error && <p role="alert">{error}</p>}
            </Modal>}
            {project
              ? <Link className="btn btn--ghost" to={crmPath(board.id)}><i className="ti ti-address-book" aria-hidden="true" /> Open in CRM</Link>
              : <button type="button" className="btn btn--ghost" ref={projectsTrigger} aria-haspopup="dialog" onClick={() => setShowProjects(true)}>
                <i className="ti ti-link" aria-hidden="true" /> {linkedProjects.length ? 'Linked projects' : 'Link to project'}
              </button>}
          </>
        )}
      </div>
      {error && <p className="body-text crm-error" role="alert">{error}</p>}
      {crmBoards.error && !board ? <p className="crm-error" role="alert">{crmBoards.error.message}</p>
        : crmBoards.loading && !board ? <p className="body-text">Loading CRM pages…</p>
        : board?.spreadsheet_id ? <CrmSheet key={`${board.id}:${board.spreadsheet_id}:${linkNonce}`} board={board} onSetup={() => setLinking(true)} />
        : board ? (
          <div>
            <div className="crm-empty">
              <SheetsLogo />
              <p>Connect a Google Sheet to use this CRM.</p>
              <button className="btn btn--accent" onClick={() => setLinking(true)}><SheetsLogo /> Connect Google Sheet</button>
            </div>
            {legacy.error && <p className="crm-error" role="alert">{legacy.error}</p>}
            {legacy.rows.length > 0 && <section aria-label="Saved contacts">
              <h2 className="section-label">Saved contacts</h2>
              {legacy.rows.map((contact) => <div className="list-row" key={contact.id}>
                <span className="list-row-title">{contact.business_name || 'Untitled'}</span>
                <span className="list-row-meta">{contact.email || contact.lead_temp}</span>
              </div>)}
            </section>}
          </div>
        )
        : boardId ? <p className="body-text">This CRM page is unavailable.</p>
        : project ? <div className="crm-empty">
            <i className="ti ti-address-book" />
            <p>Set up a CRM for {project.name}.</p>
            <span>Choose an existing page or create one to connect a Google Sheet.</span>
            <button className="btn btn--accent" onClick={newBoard} disabled={busy}><i className="ti ti-plus" /> Create CRM page</button>
          </div>
        : <div className="crm-page-list">
            {available.map((b) => <Link className="list-row" key={b.id} to={crmPath(b.id)}><SheetsLogo /><span>{b.name}</span><span className="list-row-meta">{b.spreadsheet_title || (b.spreadsheet_id ? 'Google Sheets' : 'Connect a sheet')}</span><i className="ti ti-chevron-right" /></Link>)}
            {!available.length && <div className="crm-empty"><p>No CRM pages yet.</p><button className="btn" onClick={newBoard} disabled={busy}><i className="ti ti-plus" /> New CRM page</button></div>}
          </div>}
      {linking && board && <LinkSheetModal key={board.id} board={board} onClose={() => setLinking(false)} onLinked={async (patch) => { await saveBoard(patch); setLinkNonce((n) => n + 1); }} />}
      {showProjects && board && <CrmProjectLinks board={board} projects={projects} linkedProjects={linkedProjects} onClose={() => {
        setShowProjects(false);
        projectsTrigger.current?.focus();
      }} />}
    </div>
  );
}

function CrmProjectLinks({ board, projects, linkedProjects, onClose }) {
  const navigate = useNavigate();
  const [projectId, setProjectId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const available = projects.rows.filter((project) => !project.crm_board_id && !project.id.startsWith('tmp-'));
  const canLink = !saving && !projects.loading && !projects.error && available.some((project) => project.id === projectId);

  async function link(event) {
    event.preventDefault();
    if (!canLink) return;
    setSaving(true);
    setError('');
    try {
      const { data, error: failure } = await linkProjectCrm(projectId, board.id);
      if (failure) throw new Error(failure.message);
      if (!data?.length) {
        await projects.reload();
        throw new Error('This project is no longer available to link. Choose another project.');
      }
      projects.setRows((rows) => rows.map((project) => project.id === projectId ? { ...project, crm_board_id: board.id } : project));
      navigate(projectPath(projectId, 'crm'));
    } catch (failure) {
      setError(failure.message || 'Could not link this project.');
      setSaving(false);
    }
  }

  return (
    <Modal title={linkedProjects.length ? 'Linked projects' : 'Link to project'} onClose={() => { if (!saving) onClose(); }}>
      {linkedProjects.map((project) => (
        <Link className="list-row" key={project.id} to={projectPath(project.id, 'crm')}>
          <span className="list-row-title">{project.name}</span><i className="ti ti-arrow-right" aria-hidden="true" />
        </Link>
      ))}
      {projects.loading ? <p className="body-text" role="status">Loading projects…</p>
        : projects.error ? <p className="crm-error" role="alert">Could not load projects. <button type="button" className="btn btn--ghost" onClick={projects.reload}>Retry</button></p>
        : available.length ? <form onSubmit={link}>
          <label className="field"><span className="field-label">Project</span>
            <select className="select" value={projectId} onChange={(event) => setProjectId(event.target.value)} disabled={saving} autoFocus>
              <option value="">Choose a project</option>
              {available.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </label>
          <button className="btn btn--accent" type="submit" disabled={!canLink}>{saving ? 'Linking…' : 'Link to project'}</button>
        </form>
        : !linkedProjects.length && <p className="body-text">Choose a CRM page in Project Settings to replace an existing link, or <Link to="/projects">create a project</Link>.</p>}
      {error && <p className="crm-error" role="alert">{error}</p>}
    </Modal>
  );
}
