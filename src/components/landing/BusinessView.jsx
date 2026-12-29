import { useState } from 'react';
import { DEFAULT_FORM_FIELDS, DEFAULT_STAGES, isOpenStage, money } from '../../lib/business.js';
import { DEALS, LEAD, workflows } from '../../lib/landingDemo.js';

const open = DEALS.filter((deal) => isOpenStage(DEFAULT_STAGES[deal.stage]));
const total = (deals) => money(deals.reduce((sum, deal) => sum + deal.value, 0));
const ICON = (name) => <i className={`ti ${name}`} aria-hidden="true" />;

function Dashboard() {
  const numbers = [['New leads', 2], ['Open pipeline', total(open)], ['Won', total(DEALS.filter((deal) => deal.stage === 4))], ['Rating', '4.8']];
  const needs = [
    ['ti-star', '5★ review from Tom Becker', 'Draft ready'],
    ['ti-user-plus', `Reply to ${LEAD.name}`, 'Website form'],
    ['ti-hourglass', 'Marcus Lee is stuck in Quoted', '8 days'],
  ];
  return (
    <>
      <dl className="lp-numbers">{numbers.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <ul className="lp-rows">{needs.map(([icon, title, detail]) => <li key={title}>{ICON(icon)}<span>{title}</span><small>{detail}</small></li>)}</ul>
    </>
  );
}

const CRM_PARTS = [['contacts', 'Contacts'], ['pipeline', 'Pipeline'], ['form', 'Lead form']];
function Crm() {
  const [part, setPart] = useState('contacts');
  return (
    <>
      <div className="lp-segments" role="group" aria-label="CRM views">
        {CRM_PARTS.map(([id, label]) => <button key={id} type="button" aria-pressed={part === id} onClick={() => setPart(id)}>{label}</button>)}
      </div>
      {part === 'contacts' && (
        <div className="lp-crm">
          <ul className="lp-people">
            {DEALS.map((deal, i) => <li key={deal.name} className={i ? '' : 'is-open'}><strong>{deal.name}</strong><span>{DEFAULT_STAGES[deal.stage]}</span></li>)}
          </ul>
          <div className="lp-contact">
            <h4>{LEAD.name}</h4>
            <p>{LEAD.phone} · {LEAD.email}</p>
            <p className="lp-next">{ICON('ti-flag')}<span>Next step: call about the sink</span><time>Thu, 10 AM</time></p>
            <ol>
              <li>{ICON('ti-forms')}<span>Submitted the website form</span><time>9:12 AM</time></li>
              <li>{ICON('ti-checkbox')}<span>Task added: reply to {LEAD.name}</span><time>9:12 AM</time></li>
              <li>{ICON('ti-note')}<span>Sink is under the window, water is off</span><time>9:44 AM</time></li>
            </ol>
          </div>
        </div>
      )}
      {part === 'pipeline' && (
        <>
          <ul className="lp-rows">
            {DEFAULT_STAGES.slice(0, 5).map((stage, i) => {
              const deals = DEALS.filter((deal) => deal.stage === i);
              return <li key={stage}><span>{stage}</span><em>{deals.map((deal) => deal.name).join(', ')}</em><small>{deals.length ? total(deals) : '—'}</small></li>;
            })}
          </ul>
          <a className="lp-quiet" href="#pipeline">Follow one deal through it</a>
        </>
      )}
      {part === 'form' && (
        <div className="lp-form">
          <div aria-hidden="true">{DEFAULT_FORM_FIELDS.map((field) => <p key={field.key} className={field.type === 'textarea' ? 'is-tall' : ''}>{field.label}</p>)}<b>Send</b></div>
          <p>Link to the form or put it on your own site. Each submission makes the contact and the deal for you.</p>
        </div>
      )}
    </>
  );
}

function Marketing() {
  const places = [['Ridgeline Property Management', '2.1 mi'], ['Harbor Street Apartments', '3.4 mi'], ['Oakwood Senior Living', '5.0 mi']];
  const [saved, setSaved] = useState([places[0][0]]);
  return (
    <>
      <div className="lp-goal"><p><strong>9 of 15</strong> leads this month</p><div className="lp-bar"><span style={{ width: '60%' }} /></div></div>
      <ul className="lp-rows">
        {places.map(([name, distance]) => (
          <li key={name}>{ICON('ti-map-pin')}<span>{name}</span><small>{distance}</small>
            <button type="button" aria-pressed={saved.includes(name)} aria-label={`Shortlist ${name}`}
              onClick={() => setSaved((list) => (list.includes(name) ? list.filter((item) => item !== name) : [...list, name]))}>
              {saved.includes(name) ? 'Shortlisted' : 'Shortlist'}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Tasks() {
  const columns = [['To do', [`Reply to ${LEAD.name}`, 'Order copper fittings']], ['In progress', ['Quote for Marcus Lee']], ['Done', ['Boiler service, Tom Becker']]];
  return (
    <div className="lp-columns">
      {columns.map(([name, cards]) => <div key={name}><h4>{name}</h4>{cards.map((card) => <p key={card}>{card}</p>)}</div>)}
    </div>
  );
}

function Reviews() {
  return (
    <div className="lp-review">
      <p className="lp-stars" role="img" aria-label="5 out of 5 stars">{Array.from({ length: 5 }, (_, i) => <i className="ti ti-star-filled" key={i} />)}</p>
      <blockquote>On time, tidy and explained everything. The boiler has never run this quietly.</blockquote>
      <p>Tom Becker on Google</p>
      <div><h4>Drafted reply</h4><p>Thank you, Tom. Glad it is running quietly. Call us any time it needs a check.</p></div>
    </div>
  );
}

function Automations() {
  return (
    <>
      <ul className="lp-rows">
        {workflows().slice(0, 4).map((flow) => <li key={flow.key}>{ICON('ti-bolt')}<span>{flow.name}</span><em>{flow.trigger}</em><small>{flow.paused ? 'Paused' : 'On'}</small></li>)}
      </ul>
      <a className="lp-quiet" href="#automations">Watch them run</a>
    </>
  );
}

function Knowledge() {
  const [saved, setSaved] = useState(false);
  return (
    <>
      <dl className="lp-facts">
        <div><dt>What it does</dt><dd>Repairs, water heaters and emergency call-outs</dd></div>
        <div><dt>Who it is for</dt><dd>Homeowners and small landlords within 20 miles</dd></div>
        <div><dt>Rules</dt><dd>Plain words. No jargon.{saved && ' Always give a two-hour arrival window.'}</dd></div>
      </dl>
      <div className="lp-suggestion">
        <p>{saved ? 'Saved to Rules.' : 'Claude suggests: always give a two-hour arrival window.'}</p>
        <button type="button" onClick={() => setSaved(!saved)}>{saved ? 'Undo' : 'Save'}</button>
      </div>
    </>
  );
}

const VIEWS = { dashboard: Dashboard, crm: Crm, marketing: Marketing, tasks: Tasks, reviews: Reviews, automations: Automations, context: Knowledge };

/** A small sample of each business tab, with made-up customers. */
export default function BusinessView({ tab }) {
  const View = VIEWS[tab];
  return <View />;
}
