import { useEffect, useMemo, useRef, useState } from 'react';
import { buildKnowledgeTree, filterKnowledgeNotes, isInKnowledgeFolder, knowledgeDropOrder, knowledgeDropTarget } from '../lib/knowledgeTree.js';
import { contextFolderLabel, PROJECTS_FOLDER } from '../lib/contextFolders.js';

export default function KnowledgeTree({ notes, selectedId, query, onQueryChange, onSelect, onCreate, onFolderChange, folders, folderNames, order, rootPath, moveDisabled, activeFolder, onNewFolder, onMove, storageKey = 'all', loading = false }) {
  const collapseKey = `ctrlpanel-knowledge-tree:${storageKey}`;
  const [collapsed, setCollapsed] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(collapseKey) || '[]')); } catch { return new Set(); }
  });
  const [adding, setAdding] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [drop, setDrop] = useState(null);
  const [busy, setBusy] = useState(false);
  const drag = useRef(null);
  const filtered = useMemo(() => filterKnowledgeNotes(notes, query), [notes, query]);
  const fullTree = useMemo(() => buildKnowledgeTree(notes, folders, folderNames, order), [notes, folders, folderNames, order]);
  const tree = useMemo(() => query ? buildKnowledgeTree(filtered, [], folderNames, order) : fullTree, [filtered, folderNames, order, query, fullTree]);

  function endDrag() {
    drag.current = null;
    setDrop(null);
  }
  const dragSource = entry => ({
    draggable: !moveDisabled,
    'data-drag-label': entry.folder?.name || entry.note?.title || 'Untitled',
    onDragStart(event) {
      drag.current = entry;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('application/x-context-tree', entry.key);
    },
    onDragEnd: endDrag,
  });
  function getTarget(event, row) {
    if (moveDisabled || !drag.current || !event.dataTransfer.types.includes('application/x-context-tree')) return null;
    const { top, height } = event.currentTarget.getBoundingClientRect();
    const fraction = (event.clientY - top) / height;
    const canNest = row?.folder && row.folder.path !== PROJECTS_FOLDER;
    const position = !row || (canNest && fraction >= 0.25 && fraction <= 0.75) ? 'inside' : fraction < 0.5 ? 'before' : 'after';
    if (position !== 'inside' && row.parent === PROJECTS_FOLDER && drag.current.parent !== PROJECTS_FOLDER) return null;
    return knowledgeDropTarget(drag.current, row, position, rootPath, folderNames);
  }
  const dropZone = (row, id) => ({
    'data-drop': drop?.id === id ? drop.position : undefined,
    onDragOver(event) {
      const target = getTarget(event, row);
      if (target) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      }
      setDrop(current => current?.id === id && current.position === target?.position ? current : target && { id, position: target.position });
    },
    onDragLeave(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) setDrop(current => current?.id === id ? null : current);
    },
    async onDrop(event) {
      const source = drag.current;
      const target = getTarget(event, row);
      endDrag();
      if (!target) return;
      event.preventDefault();
      const patch = knowledgeDropOrder(fullTree, source, target);
      if (!patch || !await onMove(source, target.parent, patch)) return;
      if (source.folder && source.parent !== target.parent) {
        const from = source.folder.path;
        const to = [target.parent, from.split('/').at(-1)].filter(Boolean).join('/');
        setCollapsed(current => new Set([...current].map(path => isInKnowledgeFolder(path, from) ? to + path.slice(from.length) : path)));
      }
    }
  });
  async function addFolder(event) {
    event.preventDefault();
    if (busy || !folderName.trim()) return;
    setBusy(true);
    const path = await onNewFolder(folderName, activeFolder);
    if (path) {
      setCollapsed(current => new Set([...current].filter(folder => !isInKnowledgeFolder(path, folder))));
      setAdding(false); setFolderName('');
    }
    setBusy(false);
  }
  const folderLabel = (path) => contextFolderLabel(path, folderNames);
  useEffect(() => {
    try { localStorage.setItem(collapseKey, JSON.stringify([...collapsed])); } catch { /* Local preferences are optional. */ }
  }, [collapsed, collapseKey]);

  const toggle = path => setCollapsed(current => {
    const next = new Set(current);
    if (next.has(path)) next.delete(path); else next.add(path);
    return next;
  });
  const renderEntry = (entry, depth) => {
    const { key, folder, note } = entry;
    const indent = { '--tree-depth': depth };
    if (folder) {
      const expanded = !collapsed.has(folder.path) || !!query;
      const label = folderLabel(folder.path);
      const zone = dropZone(entry, `folder:${folder.path}`);
      const after = zone['data-drop'] === 'after';
      return <div className="kb-tree-branch" key={key} data-drop={after ? 'after' : undefined} style={indent}>
        <div {...zone} data-drop={after ? undefined : zone['data-drop']} data-current={activeFolder === folder.path} className="kb-tree-folder">
          <button {...dragSource(entry)} className="kb-tree-folder-main" aria-expanded={expanded} onClick={() => { onFolderChange(folder.path); toggle(folder.path); }} title={label}>
            <i className={`ti ${expanded ? 'ti-chevron-down' : 'ti-chevron-right'}`} aria-hidden="true" />
            <i className={`ti ${expanded ? 'ti-folder-open' : 'ti-folder'}`} aria-hidden="true" />
            <span>{folder.name}</span>
          </button>
          {folder.path !== PROJECTS_FOLDER && <button className="kb-tree-add" aria-label={`New note in ${label}`} title={`New note in ${label}`} onClick={() => onCreate(folder.path)}><i className="ti ti-plus" aria-hidden="true" /></button>}
        </div>
        {expanded && <div className="kb-tree-children">{folder.children.map(child => renderEntry(child, depth + 1))}</div>}
      </div>;
    }
    return <button key={key} {...dragSource(entry)} {...dropZone(entry, key)} className={`kb-tree-note ${selectedId === note.id ? 'is-active' : ''}`} style={indent} onClick={() => onSelect(note.id)} title={`${note.folder ? `${folderLabel(note.folder)}/` : ''}${note.title}`}>
        <span className="kb-tree-note-icon"><i className={`ti ${note.pinned ? 'ti-pin-filled' : 'ti-file-text'}`} aria-hidden="true" /></span>
        <span className="kb-tree-note-copy"><strong>{note.title || 'Untitled'}</strong></span>
        {note.content.includes('[[') && <i className="ti ti-link kb-tree-link-mark" aria-label="Has links" />}
    </button>;
  };

  return <aside className="kb-library" aria-label="Context library">
    <div className="kb-library-head"><strong>Library</strong><div className="ctx-tree-actions"><button className="btn btn--icon btn--ghost" title="New folder" aria-label="New folder" onClick={() => { setFolderName(''); setAdding(true); }}><i className="ti ti-folder-plus" /></button><button className="btn btn--icon btn--ghost" onClick={() => onCreate(activeFolder)} aria-label="Create note" title="Create note"><i className="ti ti-square-rounded-plus" aria-hidden="true" /></button></div></div>
    <label className="kb-tree-search"><i className="ti ti-search" aria-hidden="true" /><span className="sr-only">Search notes</span><input value={query} onChange={event => onQueryChange(event.target.value)} placeholder="Find a note…" />{query && <button type="button" aria-label="Clear search" onClick={() => onQueryChange('')}><i className="ti ti-x" aria-hidden="true" /></button>}</label>
    <div className="kb-tree-toolbar">{filtered.length} {filtered.length === 1 ? 'note' : 'notes'}</div>
    {adding && <form className="ctx-folder-form" onSubmit={addFolder}>
      <input className="input" autoFocus aria-label="Folder path" title={activeFolder ? `Create under ${folderLabel(activeFolder)}` : 'Create a folder'} placeholder="Folder or nested/path" value={folderName} onChange={e => setFolderName(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setAdding(false); }} />
      <button className="btn btn--icon" disabled={busy || !folderName.trim()} aria-label="Save folder"><i className="ti ti-check" /></button>
      <button type="button" className="btn btn--icon" aria-label="Cancel folder" onClick={() => setAdding(false)}><i className="ti ti-x" /></button>
    </form>}
    <button className="ctx-root-folder" {...dropZone(null, '')} data-current={activeFolder === rootPath} onClick={() => onFolderChange(rootPath)}><i className="ti ti-folders" /> All notes</button>
    <nav className="kb-tree" aria-label="Folders and notes">
      {loading ? <div className="kb-tree-state"><i className="ti ti-loader-2" aria-hidden="true" /> Loading vault…</div> : tree.children.length ? <div className="kb-tree-children">{tree.children.map(entry => renderEntry(entry, 0))}</div> : <div className="kb-tree-state"><i className="ti ti-file-search" aria-hidden="true" /><strong>{query ? 'No matches' : 'No notes yet'}</strong><span>{query ? 'Try a title, folder, tag, or phrase.' : ''}</span></div>}
    </nav>

  </aside>;
}
