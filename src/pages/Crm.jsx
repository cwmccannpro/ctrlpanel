import { Navigate, useNavigate, useParams } from 'react-router-dom';
import ProjectCrm from '../components/ProjectCrm.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import { crmPath, sheetPath } from '../lib/projectRoutes.js';

/**
 * CRM sheets live inside their project's Contacts section, or their business's CRM tab. This page is only the way in for
 * old links and for sheets not linked to a project yet (each offers "Link to project").
 */
export default function Crm() {
  const { boardId } = useParams();
  const navigate = useNavigate();
  const { projects } = useWorkspace();
  const owner = boardId && projects.rows.find((project) => project.crm_board_id === boardId);
  if (owner) return <Navigate replace to={sheetPath(owner)} />;

  return (
    <div className="fade-in">
      <ProjectCrm showTitle key={boardId || 'index'} boardId={boardId} onBoardChange={(id) => navigate(crmPath(id))} />
    </div>
  );
}
