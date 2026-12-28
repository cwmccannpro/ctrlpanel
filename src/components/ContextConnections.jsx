import { useMemo } from 'react';
import { resolveNote, smartNoteEdges, wikiLinks } from '../lib/knowledge.js';

export default function NoteConnections({ note, notes, onOpen, hideEmpty = false }) {
  const id = note.id;
  const incoming = useMemo(() => id ? notes.filter(n => n.id !== id && wikiLinks(n.content).some(key => resolveNote(notes, key)?.id === id)) : [], [notes, id]);
  const related = useMemo(() => {
    if (!id) return [];
    const neighbours = new Set();
    for (const { source, target } of smartNoteEdges(notes)) {
      if (source === id) neighbours.add(target);
      if (target === id) neighbours.add(source);
    }
    return notes.filter(n => neighbours.has(n.id))
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
  }, [notes, id]);
  const outgoing = [...new Set(wikiLinks(note.content))].map(key => ({ key, target: resolveNote(notes, key) }));
  const linked = new Set([...incoming.map(n => n.id), ...outgoing.map(({ target }) => target?.id)]);
  const smart = related.filter(n => !linked.has(n.id));
  if (hideEmpty && !smart.length && !outgoing.length && !incoming.length) return null;

  return <nav className="kb-connections" aria-label="Note connections">
    {smart.length > 0 && <div><strong>Smart links · {smart.length}</strong>{smart.map(n =>
      <button key={n.id} className="kb-wikilink" onClick={() => onOpen(n.id)}>{n.title}</button>)}</div>}
    {(!hideEmpty || outgoing.length > 0) && <div><strong>Links · {outgoing.length}</strong>{outgoing.map(({ key, target }) =>
      <button key={key} className="kb-wikilink" onClick={() => onOpen(key)}>{target?.title || key + ' + create'}</button>)}</div>}
    {(!hideEmpty || incoming.length > 0) && <div><strong>Backlinks · {incoming.length}</strong>{incoming.map(n =>
      <button key={n.id} className="kb-wikilink" onClick={() => onOpen(n.id)}>{n.title}</button>)}</div>}
  </nav>;
}

