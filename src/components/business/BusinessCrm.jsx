import { useNavigate, useSearchParams } from 'react-router-dom';
import { CRM_VIEWS } from '../../lib/projectSections.js';
import { workspacePath } from '../../lib/projectRoutes.js';
import BusinessNumbers from './BusinessNumbers.jsx';
import BusinessNeeds from './BusinessNeeds.jsx';
import BusinessPipeline from './BusinessPipeline.jsx';
import BusinessContacts from './BusinessContacts.jsx';

/** The CRM tab: the deal pipeline, the contacts, or the linked Google Sheet (`sheet`). */
export default function BusinessCrm({ stats, needs, sheet, ...shared }) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { project, onOpenContact } = shared;
  const view = CRM_VIEWS.some((v) => v.id === params.get('view')) ? params.get('view') : 'pipeline';
  const show = (id) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (id === 'pipeline') next.delete('view'); else next.set('view', id);
    return next;
  }, { replace: true });

  return <>
    <div className="segmented biz-crm-views" role="group" aria-label="CRM view">
      {CRM_VIEWS.map(({ id, label, icon }) => (
        <button key={id} type="button" className={view === id ? 'active' : ''} aria-pressed={view === id} onClick={() => show(id)}>
          <i className={`ti ${id === 'sheet' && !project.crm_board_id ? 'ti-table-plus' : icon}`} aria-hidden="true" /> {label}
        </button>
      ))}
    </div>
    {view === 'pipeline' && <>
      <BusinessNumbers stats={stats} />
      {needs.length > 0 && <BusinessNeeds items={needs.slice(0, 6)} onOpenContact={onOpenContact} onReviews={() => navigate(workspacePath(project, 'reviews'))} />}
      <BusinessPipeline {...shared} />
    </>}
    {view === 'contacts' && <BusinessContacts {...shared} />}
    {view === 'sheet' && sheet}
  </>;
}
