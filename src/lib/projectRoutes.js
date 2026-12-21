export const projectPath = (projectId, tab = '') => `/projects/${projectId}${tab ? `/${tab}` : ''}`;
export const notePath = note => (note.project_id ? projectPath(note.project_id, 'context') : '/context') + '?note=' + encodeURIComponent(note.id);
export const crmPath = (boardId) => boardId ? `/crm/${encodeURIComponent(boardId)}` : '/crm';

export function projectCrmPath(projects, boardId) {
  const linked = boardId && projects.find((project) => project.crm_board_id === boardId);
  if (linked) return projectPath(linked.id, 'crm');
  return crmPath(boardId);
}
