import { useMemo } from 'react';
import Spinner from '../shared/Spinner.jsx';
import { businessStats, needsAttention } from '../../lib/business.js';
import { useBusinessScope } from './BusinessScope.jsx';
import BusinessEnable from './BusinessEnable.jsx';
import BusinessCrm from './BusinessCrm.jsx';
import Marketing from './Marketing.jsx';
import BusinessTasks from './BusinessTasks.jsx';
import BusinessReviews from './BusinessReviews.jsx';
import BusinessAutomations from './BusinessAutomations.jsx';
import BusinessSettings from './BusinessSettings.jsx';
import '../../styles/business.css';

/**
 * One tab of a business's page (crm, tasks, reviews, automations or setup). Which tabs show,
 * and in what order, is the business's own choice (lib/businessTabs.js). `sheet` is the linked
 * CRM sheet, shown inside the CRM tab.
 */
export default function BusinessTab({ project, view, sheet }) {
  const scope = useBusinessScope();
  const { data } = scope;
  const { business } = data;
  const needs = useMemo(() => needsAttention(data), [data]);
  const stats = useMemo(() => (business ? businessStats(data, { businessId: business.id }) : null), [data, business]);

  if (data.loading && !business) return <div className="placeholder project-loading"><Spinner large /></div>;
  if (data.error && !business) return <div className="placeholder"><i className="ti ti-alert-triangle" /><h2>{data.error}</h2><button className="btn" type="button" onClick={data.reload}>Try again</button></div>;
  if (!business) return <BusinessEnable project={project} onCreated={data.reload} />;

  const shared = { business, project, data, onOpenContact: scope.openContact };
  return (
    <div className="biz">
      {view === 'marketing' && <Marketing {...shared} />}
      {view === 'crm' && <BusinessCrm {...shared} stats={stats} needs={needs} sheet={sheet} />}
      {view === 'tasks' && <BusinessTasks project={project} />}
      {view === 'reviews' && <BusinessReviews {...shared} />}
      {view === 'automations' && <BusinessAutomations {...shared} />}
      {view === 'setup' && <BusinessSettings {...shared} onEditTabs={scope.editTabs} />}
    </div>
  );
}
