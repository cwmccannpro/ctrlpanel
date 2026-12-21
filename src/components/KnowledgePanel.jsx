import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadNotes } from '../lib/knowledge.js';
import { notePath } from '../lib/projectRoutes.js';

export default function KnowledgePanel() {
  const [notes, setNotes] = useState([]);
  const [status, setStatus] = useState('Loading context…');
  useEffect(() => {
    let active = true;
    loadNotes().then(rows => { if (active) { setNotes(rows.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated_at.localeCompare(a.updated_at)).slice(0, 5)); setStatus('No notes yet.'); } })
      .catch(() => { if (active) setStatus('Couldn’t load Context notes.'); });
    return () => { active = false; };
  }, []);
  return <>
    <div className="dash2-panel-head">
      <Link to="/context" className="dash2-panel-title dash2-link">Notes</Link>
      <Link to="/context" className="dash2-count" aria-label="Open library" title="Open library"><i className="ti ti-arrow-up-right" /></Link>
    </div>
    {notes.length ? notes.map(n => <Link key={n.id} className="dash2-task" to={notePath(n)}>
      <i className={`ti ${n.pinned ? 'ti-pin' : 'ti-file-text'}`} />
      <span className="dash2-task-title">{n.title}</span>
      <span className="dash2-task-meta">{n.folder}</span>
    </Link>) : <p className="dash2-empty">{status}</p>}
  </>;
}
