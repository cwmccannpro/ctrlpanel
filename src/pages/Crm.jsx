import { useNavigate, useParams } from 'react-router-dom';
import ProjectCrm from '../components/ProjectCrm.jsx';
import { crmPath } from '../lib/projectRoutes.js';

export default function Crm() {
  const { boardId } = useParams();
  const navigate = useNavigate();

  return (
    <div className="fade-in">
      <div className="page-header"><h1 className="page-title">CRM</h1></div>
      <ProjectCrm key={boardId || 'index'} boardId={boardId} onBoardChange={(id) => navigate(crmPath(id))} />
    </div>
  );
}
