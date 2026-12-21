import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Spinner from '../shared/Spinner.jsx';
import { businessStats, needsAttention } from '../../lib/business.js';
import { projectPath } from '../../lib/projectRoutes.js';
import { useBusinessScope } from './BusinessScope.jsx';
import BusinessEnable from './BusinessEnable.jsx';
import BusinessNumbers from './BusinessNumbers.jsx';
import BusinessNeeds from './BusinessNeeds.jsx';
import BusinessPipeline from './BusinessPipeline.jsx';
import BusinessContacts from './BusinessContacts.jsx';
import BusinessReviews from './BusinessReviews.jsx';
import BusinessAutomations from './BusinessAutomations.jsx';
import BusinessSettings from './BusinessSettings.jsx';
import '../../styles/business.css';

/**
 * One business section of a project page (pipeline, contacts, reviews, automations or setup).
 * The sections sit in the project's own section list beside Dashboard, Excalidraw and Context.
 */
export default function BusinessTab({ project, view = 'pipeline' }) {
  const scope = useBusinessScope();
  const navigate = useNavigate();
  const data = scope.data;
  const { business } = data;
  const needs = useMemo(() => needsAttention(data), [data]);
  const stats = useMemo(() => (business ? businessStats(data, { businessId: business.id }) : null), [data, business]);

  if (data.loading && !business) return <div className="placeholder project-loading"><Spinner large /></div>;
  if (data.error && !business) return <div className="placeholder"><i className="ti ti-alert-triangle" /><h2>{data.error}</h2><button className="btn" type="button" onClick={data.reload}>Try again</button></div>;
  if (!business) return <BusinessEnable project={project} onCreated={() => { data.reload(); navigate(projectPath(project.id, 'pipeline')); }} />;

  const shared = { business, project, data, onOpenContact: scope.openContact };
  return (
    <div className="biz">
      {view === 'pipeline' && <>
        <BusinessNumbers stats={stats} />
        {needs.length > 0 && <BusinessNeeds items={needs.slice(0, 6)} onOpenContact={scope.openContact} onReviews={() => navigate(projectPath(project.id, 'reviews'))} />}
        <BusinessPipeline {...shared} />
      </>}
      {view === 'contacts' && <BusinessContacts {...shared} />}
      {view === 'reviews' && <BusinessReviews {...shared} />}
      {view === 'automations' && <BusinessAutomations {...shared} />}
      {view === 'setup' && <BusinessSettings {...shared} />}
    </div>
  );
}
