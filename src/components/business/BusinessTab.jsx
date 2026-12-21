import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Spinner from '../shared/Spinner.jsx';
import { useBusinessData } from '../../lib/businessStore.js';
import { businessStats, needsAttention } from '../../lib/business.js';
import BusinessEnable from './BusinessEnable.jsx';
import BusinessNumbers from './BusinessNumbers.jsx';
import BusinessNeeds from './BusinessNeeds.jsx';
import BusinessPipeline from './BusinessPipeline.jsx';
import BusinessContacts from './BusinessContacts.jsx';
import BusinessContact from './BusinessContact.jsx';
import BusinessReviews from './BusinessReviews.jsx';
import BusinessAutomations from './BusinessAutomations.jsx';
import BusinessSettings from './BusinessSettings.jsx';
import '../../styles/business.css';

const VIEWS = [
  { id: 'pipeline', icon: 'ti-layout-kanban', label: 'Pipeline' },
  { id: 'contacts', icon: 'ti-users', label: 'Contacts' },
  { id: 'reviews', icon: 'ti-star', label: 'Reviews' },
  { id: 'automations', icon: 'ti-bolt', label: 'Automations' },
  { id: 'settings', icon: 'ti-settings', label: 'Settings' },
];

/** The Business tab of a project: everything one business runs on. */
export default function BusinessTab({ project }) {
  const data = useBusinessData({ projectId: project.id });
  const [params, setParams] = useSearchParams();
  const view = VIEWS.some((v) => v.id === params.get('view')) ? params.get('view') : 'pipeline';
  const [openContact, setOpenContact] = useState(null);
  const { business } = data;
  const needs = useMemo(() => needsAttention(data), [data]);
  const stats = useMemo(() => (business ? businessStats(data, { businessId: business.id }) : null), [data, business]);

  if (data.loading && !business) return <div className="placeholder project-loading"><Spinner large /></div>;
  if (data.error && !business) return <div className="placeholder"><i className="ti ti-alert-triangle" /><h2>{data.error}</h2><button className="btn" type="button" onClick={data.reload}>Try again</button></div>;
  if (!business) return <BusinessEnable project={project} onCreated={data.reload} />;

  const go = (id) => setParams((p) => { const next = new URLSearchParams(p); next.set('view', id); return next; }, { replace: true });
  const contact = openContact && data.contacts.find((c) => c.id === openContact);
  const shared = { business, project, data, onOpenContact: setOpenContact };

  return (
    <div className="biz">
      <BusinessNumbers stats={stats} />
      {needs.length > 0 && <BusinessNeeds items={needs.slice(0, 6)} onOpenContact={setOpenContact} onReviews={() => go('reviews')} />}
      <nav className="segmented biz-views" aria-label="Business sections">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" className={view === v.id ? 'active' : ''} aria-pressed={view === v.id} onClick={() => go(v.id)}>
            <i className={`ti ${v.icon}`} aria-hidden="true" /> {v.label}
          </button>
        ))}
      </nav>
      {view === 'pipeline' && <BusinessPipeline {...shared} />}
      {view === 'contacts' && <BusinessContacts {...shared} />}
      {view === 'reviews' && <BusinessReviews {...shared} />}
      {view === 'automations' && <BusinessAutomations {...shared} />}
      {view === 'settings' && <BusinessSettings {...shared} />}
      {contact && <BusinessContact {...shared} contact={contact} onClose={() => setOpenContact(null)} />}
    </div>
  );
}
