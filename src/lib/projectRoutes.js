export const projectPath = (projectId, tab = '') => `/projects/${projectId}${tab ? `/${tab}` : ''}`;
// Businesses have their own area. /projects/:id of a business redirects here, so old links work.
export const businessPath = (projectId, tab = '') => `/businesses/${projectId}${tab ? `/${tab}` : ''}`;
export const workspacePath = (project, tab = '') => (project?.kind === 'business' ? businessPath : projectPath)(project.id, tab);
/** Where a project's linked CRM sheet shows: the Sheet view of a business's CRM, or a project's Contacts. */
export const sheetPath = (project) => (project.kind === 'business' ? businessPath(project.id, 'crm?view=sheet') : projectPath(project.id, 'contacts'));
export const notePath = note => (note.project_id ? projectPath(note.project_id, 'context') : '/context') + '?note=' + encodeURIComponent(note.id);
export const crmPath = (boardId) => boardId ? `/crm/${encodeURIComponent(boardId)}` : '/crm';

export function projectCrmPath(projects, boardId) {
  const linked = boardId && projects.find((project) => project.crm_board_id === boardId);
  if (linked) return sheetPath(linked);
  return crmPath(boardId);
}
