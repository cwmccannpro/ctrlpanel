import { useEffect, useState } from 'react';
import { useAuth } from '../AuthProvider.jsx';
import { useToast } from '../Toaster.jsx';
import Modal from '../shared/Modal.jsx';
import { timeAgo } from '../../lib/helpers.js';
import { workspacePath } from '../../lib/projectRoutes.js';
import { saveContextPage } from '../../lib/supabase.js';
import { MAX_FIELD, SHARED_PAGES, contextText, copyChanges, fieldOf, pageFields, pageKind, sharedPage, venturePage, ventureFields } from '../../lib/ventureContext.js';
import { notifyDataChanged } from '../../lib/useData.js';
import { Link, useBlocker } from 'react-router-dom';

const SOURCE = { settings: 'From its settings', shared: 'From the shared channel rules' };

/** One Knowledge page: a venture's, yours, or shared rules. The same row everywhere it is shown. */
export default function ContextPage({ scope = 'venture', project, projects = [], pages, onOpen }) {
  const { profile } = useAuth();
  const toast = useToast();
  const [draft, setDraft] = useState({}); // field → { from, to }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState('');
  const kind = project ? pageKind(project) : scope;
  const page = project ? venturePage(pages.rows, project.id) : sharedPage(pages.rows, scope);
  const saved = page?.fields || {};
  const fields = project ? ventureFields(project, pages.rows) : pageFields(scope).map((f) => ({ ...f, own: saved[f.id] || '', value: saved[f.id] || '', source: 'own' }));
  const changes = Object.fromEntries(Object.entries(draft).filter(([id, d]) => d.to.trim() !== (saved[id] || '')));
  const dirty = Object.keys(changes).length > 0;
  const clashes = Object.keys(changes).filter((id) => changes[id].from !== (saved[id] || ''));
  const others = project ? projects.filter((p) => p.id !== project.id && pageKind(p) === kind && Object.keys(copyChanges(venturePage(pages.rows, p.id)?.fields, saved, kind)).length) : [];
  const edit = (id, to) => setDraft((d) => ({ ...d, [id]: { from: d[id]?.from ?? (saved[id] || ''), to } }));

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search));
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (window.confirm('Leave without saving your changes?')) blocker.proceed(); else blocker.reset();
  }, [blocker]);

  async function save(next, done) {
    setBusy(true); setError('');
    try {
      const { data, error: failed } = await saveContextPage(scope, project?.id, next);
      if (failed) throw failed;
      pages.setRows((rows) => [...rows.filter((r) => r.id !== data.id), data]);
      setDraft((d) => Object.fromEntries(Object.entries(d).filter(([id]) => !next[id])));
      notifyDataChanged('context_pages');
      toast(done);
      return true;
    } catch (reason) {
      if (reason.code === '40001') { await pages.reload(); setError('This page changed somewhere else. Pick which version to keep below.'); } else setError('Could not save. Your text is still here, so try again.');
      return false;
    } finally { setBusy(false); }
  }

  if (pages.loading && !pages.rows.length) return <p role="status">Loading…</p>;
  if (pages.error && !pages.rows.length) return <p role="alert">This page could not load. <button className="btn btn--sm" onClick={pages.reload}>Retry</button></p>;
  return <form className="vx-context" onSubmit={(e) => { e.preventDefault(); if (dirty && !clashes.length) save(changes, 'Saved. Your AI reads this from now on'); }}>
    <div className="vx-bar">
      <h2>{project ? (onOpen ? <Link to={workspacePath(project, 'context')}>{project.name}</Link> : 'Profile') : SHARED_PAGES[scope]}</h2>
      {others.length > 0 && <select className="select" aria-label="Copy blanks from another venture" value="" disabled={busy || dirty} onChange={(e) => {
        const from = projects.find((p) => p.id === e.target.value);
        save(copyChanges(venturePage(pages.rows, from.id).fields, saved, kind), `Copied from ${from.name}`);
      }}><option value="">Fill blanks from…</option>{others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      {page?.history?.length > 0 && <button type="button" className="btn btn--ghost" onClick={() => setDialog('history')}><i className="ti ti-history" aria-hidden="true" />History</button>}
      <button type="button" className="btn btn--ghost" onClick={() => setDialog('preview')}><i className="ti ti-eye" aria-hidden="true" />What AI reads</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {fields.map((f) => { const inherited = !f.own && f.value; return <div className="vx-field" key={f.id}>
      <label htmlFor={`ctx-${f.id}`}>{f.label}</label>
      <textarea id={`ctx-${f.id}`} className="input" rows={2} maxLength={MAX_FIELD} disabled={busy} placeholder={inherited ? 'Write its own version' : f.hint} value={draft[f.id]?.to ?? f.own} onChange={(e) => edit(f.id, e.target.value)} />
      {inherited && <p className="vx-inherit"><span>{SOURCE[f.source]}:</span> {f.value}</p>}
      {f.own && f.shared && kind === 'channel' && <p className="vx-inherit"><span>Used instead of the shared rule:</span> {f.shared}</p>}
      {clashes.includes(f.id) && <div className="vx-inherit" role="group" aria-label={`Two versions of ${f.label}`}><span>Saved version:</span> {saved[f.id] || 'Blank'}
        <div className="vx-bar"><button type="button" className="btn btn--sm" onClick={() => setDraft((d) => ({ ...d, [f.id]: { from: saved[f.id] || '', to: d[f.id].to } }))}>Keep mine</button><button type="button" className="btn btn--sm" onClick={() => setDraft(({ [f.id]: _, ...rest }) => rest)}>Use the saved one</button></div></div>}
    </div>; })}
    {dirty && <div className="vx-save"><button type="button" className="btn" disabled={busy} onClick={() => { setDraft({}); setError(''); }}>Discard</button><button className="btn btn--accent" disabled={busy || clashes.length > 0}>{busy ? 'Saving…' : 'Save'}</button></div>}
    {dialog === 'preview' && <Preview text={contextText({ pages: pages.rows, project, name: profile?.full_name })} onClose={() => setDialog('')} />}
    {dialog === 'history' && <Modal title="History" className="vx-dialog" onClose={() => setDialog('')}>
      {page.history.map((h, i) => <div className="vx-row vx-past" key={h.at + h.field + i}><div><strong>{fieldOf(kind, h.field)?.label || h.field}</strong> <time>{timeAgo(h.at)}</time><p>{h.from ? 'Before: ' + h.from : 'Was blank'}</p></div>
        <button type="button" className="btn btn--sm" disabled={busy || (saved[h.field] || '') === h.from} onClick={() => save({ [h.field]: { from: saved[h.field] || '', to: h.from } }, 'Put back')}>Put back</button></div>)}
    </Modal>}
  </form>;
}

function Preview({ text, onClose }) {
  const toast = useToast();
  return <Modal title="What AI reads" className="vx-dialog" onClose={onClose} footer={text && <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast({ tone: 'error', message: 'Could not copy. Select the text instead.' }))}><i className="ti ti-copy" aria-hidden="true" />Copy</button>}>
    <p>Everything saved here, and nothing from your other ventures.</p>
    {text ? <pre className="vx-preview">{text}</pre> : <p>Nothing yet. Fill in a field and it shows here.</p>}
  </Modal>;
}
