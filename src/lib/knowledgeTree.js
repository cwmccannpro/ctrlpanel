export function cleanFolder(value = '') {
  return value.replace(/\\/g, '/').split('/').map(part => part.trim()).filter(Boolean).join('/');
}

export function filterKnowledgeNotes(notes, query = '') {
  const needle = query.trim().toLowerCase();
  if (!needle) return notes;
  return notes.filter(note => `${note.title} ${note.folder} ${note.content} ${(note.tags || []).join(' ')}`.toLowerCase().includes(needle));
}

export const CONTEXT_TREE_ORDER = 'contextTreeOrder';

export function buildKnowledgeTree(notes, paths = [], names = {}, order = {}) {
  const root = { name: 'Vault', path: '', folders: [], notes: [], count: 0 };
  const folders = new Map([['', root]]);
  const folderFor = path => {
    if (folders.has(path)) return folders.get(path);
    const parts = path.split('/');
    const parentPath = parts.slice(0, -1).join('/');
    const node = { name: Object.hasOwn(names, path) ? names[path] : parts.at(-1), path, folders: [], notes: [], count: 0 };
    folderFor(parentPath).folders.push(node);
    folders.set(path, node);
    return node;
  };

  for (const path of paths) folderFor(cleanFolder(path));
  for (const note of notes) folderFor(cleanFolder(note.folder)).notes.push(note);
  const sort = node => {
    node.folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    node.notes.sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    node.count = node.notes.length + node.folders.reduce((total, child) => total + sort(child), 0);
    const entries = [
      ...node.folders.map(folder => ({ key: `folder:${folder.path.split('/').at(-1)}`, parent: node.path, folder })),
      ...node.notes.map(note => ({ key: `note:${note.id}`, parent: node.path, note })),
    ];
    const saved = order?.[node.path];
    if (Array.isArray(saved) && saved.length) {
      const rank = new Map(saved.map((key, i) => [key, i]));
      entries.sort((a, b) => (rank.get(a.key) ?? saved.length) - (rank.get(b.key) ?? saved.length));
    }
    node.children = entries;
    return node.count;
  };
  sort(root);
  return root;
}

export const isInKnowledgeFolder = (path, folder) => path === folder || path.startsWith(`${folder}/`);

export function knowledgeDropTarget(source, row, position, rootPath, names) {
  if (row === source || (row?.key === source.key && row.parent === source.parent)) return null;
  const parent = position === 'inside' ? (row?.folder?.path ?? rootPath) : row.parent;
  if (rootPath && !isInKnowledgeFolder(parent, rootPath)) return null;
  if (position === 'inside' && parent === source.parent) return null;
  const folder = source.folder?.path;
  if (folder && (isInKnowledgeFolder(parent, folder) || (parent !== source.parent && Object.hasOwn(names, folder)))) return null;
  return { parent, anchor: position === 'inside' ? null : row.key, position };
}

export function knowledgeDropOrder(tree, source, target) {
  const childrenOf = path => {
    let node = tree;
    let prefix = '';
    for (const part of path ? path.split('/') : []) {
      prefix = prefix ? `${prefix}/${part}` : part;
      node = node?.folders.find(folder => folder.path === prefix);
    }
    return node?.children.map(entry => entry.key) ?? [];
  };
  const original = childrenOf(target.parent);
  const reordered = original.filter(key => key !== source.key);
  const index = target.anchor === null ? reordered.length : reordered.indexOf(target.anchor);
  if (index < 0 || (source.parent !== target.parent && original.includes(source.key))) return null;
  reordered.splice(index + Number(target.position === 'after'), 0, source.key);
  if (original.length === reordered.length && original.every((key, i) => key === reordered[i])) return null;
  return source.parent === target.parent ? { [target.parent]: reordered } : {
    [source.parent]: childrenOf(source.parent).filter(key => key !== source.key),
    [target.parent]: reordered,
  };
}

export function knowledgeFolderPaths(notes) {
  const paths = new Set();
  for (const note of notes) {
    const parts = cleanFolder(note.folder).split('/').filter(Boolean);
    parts.forEach((_, index) => paths.add(parts.slice(0, index + 1).join('/')));
  }
  return [...paths].sort();
}
