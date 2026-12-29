import { useState } from 'react';
import { BUSINESS } from '../../lib/landingDemo.js';
import { useMediaQuery } from '../../lib/useMediaQuery.js';
import BusinessView from './BusinessView.jsx';
import Tabs from './Tabs.jsx';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'ti-layout-dashboard', text: 'Opens on what needs you: leads without a reply, deals that have gone quiet and reviews to answer.' },
  { id: 'crm', label: 'CRM', icon: 'ti-address-book', text: 'Every lead becomes a contact with a deal. Open one to see each message, call, note and document in order, plus the next step you set.' },
  { id: 'marketing', label: 'Marketing', icon: 'ti-target', text: 'Search for prospects by type and distance, keep the good ones on a shortlist and track new leads against a monthly goal.' },
  { id: 'tasks', label: 'Task board', icon: 'ti-layout-kanban', text: 'Work for this business stays on its own board. The same tasks show up in your day, so there is one list to keep.' },
  { id: 'reviews', label: 'Reviews', icon: 'ti-star', text: 'Google reviews arrive with a reply drafted for you, ready to edit. Posting replies from here is paused in this release.' },
  { id: 'automations', label: 'Automations', icon: 'ti-bolt', text: 'Follow-ups that start by themselves when a lead comes in, a deal goes quiet or a job is won.' },
  { id: 'context', label: 'Knowledge', icon: 'ti-topology-star-3', text: 'Write down once what the business does and how it talks. Claude and Codex can read it, and can only suggest changes.' },
];

export default function BusinessTour() {
  const [tab, setTab] = useState('crm');
  const narrow = useMediaQuery('(max-width: 860px)');
  const current = TABS.find((item) => item.id === tab);
  return (
    <section className="lp-section lp-width" id="business" aria-labelledby="business-title">
      <div className="lp-lead">
        <h2 id="business-title">Every business gets its own sidebar.</h2>
        <p>Open a tab to see what it does. Keep the ones you use, rename them and hide the rest.</p>
      </div>
      <div className="lp-tour lp-panel">
        <div className="lp-side">
          <p><i className="ti ti-building-store" aria-hidden="true" />{BUSINESS.name}</p>
          <Tabs id="business" items={TABS} value={tab} onChange={setTab} label="Business tabs" vertical={!narrow} hover className="lp-side-tabs" />
        </div>
        <div className="lp-tour-main" role="tabpanel" id="business-panel" aria-labelledby={`business-tab-${tab}`} tabIndex="0">
          <div className="lp-tour-text"><h3>{current.label}</h3><p>{current.text}</p></div>
          <div className="lp-view" key={tab}><BusinessView tab={tab} /></div>
        </div>
      </div>
    </section>
  );
}
