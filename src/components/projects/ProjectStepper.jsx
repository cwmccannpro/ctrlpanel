import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../AuthProvider.jsx';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import { workspacePath } from '../../lib/projectRoutes.js';
import { filterProjects, projectsPreferences, sortProjects } from '../../lib/projectsOverview.js';

const typing = (el) => el?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"], .excalidraw');

/**
 * ‹ 3 / 8 › between open projects, or open businesses (pinned first, then by name), keeping the current tab.
 * Keyboard: [ and ] step back and forward when focus is not in a field.
 */
export default function ProjectStepper({ id }) {
  const { projects } = useWorkspace();
  const { settings } = useAuth();
  const { tab = '' } = useParams();
  const navigate = useNavigate();
  const { pinned } = projectsPreferences(settings?.ui_preferences?.projects);
  const business = projects.rows.find((row) => row.id === id)?.kind === 'business';
  const order = sortProjects(filterProjects(projects.rows.filter((row) => (row.kind === 'business') === business), { status: 'all' }), 'name', {}, pinned);
  const at = order.findIndex((project) => project.id === id);
  const prev = at > 0 ? order[at - 1] : null;
  const next = at >= 0 && at < order.length - 1 ? order[at + 1] : null;
  const go = (project) => project && navigate(workspacePath(project, tab));

  useEffect(() => {
    const onKey = (event) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return;
      if (event.key === '[' && prev) { event.preventDefault(); go(prev); }
      if (event.key === ']' && next) { event.preventDefault(); go(next); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (at < 0 || order.length < 2) return null;
  return (
    <span className="pstepper">
      <button type="button" className="btn btn--ghost btn--icon" disabled={!prev} onClick={() => go(prev)}
        aria-label={prev ? `Previous: ${prev.name}` : 'Nothing before this'} title={prev ? `${prev.name} ([)` : undefined}>
        <i className="ti ti-chevron-left" aria-hidden="true" />
      </button>
      <span className="pstepper-count">{at + 1} / {order.length}</span>
      <button type="button" className="btn btn--ghost btn--icon" disabled={!next} onClick={() => go(next)}
        aria-label={next ? `Next: ${next.name}` : 'Nothing after this'} title={next ? `${next.name} (])` : undefined}>
        <i className="ti ti-chevron-right" aria-hidden="true" />
      </button>
    </span>
  );
}
