import { useNavigate, useParams } from 'react-router-dom';
import ProjectCrm from '../components/ProjectCrm.jsx';
import { crmPath } from '../lib/projectRoutes.js';

export default function Crm() {
  const { boardId } = useParams();
  const navigate = useNavigate();

  return (
    <div className="fade-in">
      <ProjectCrm showTitle key={boardId || 'index'} boardId={boardId} onBoardChange={(id) => navigate(crmPath(id))} />
    </div>
  );
}
