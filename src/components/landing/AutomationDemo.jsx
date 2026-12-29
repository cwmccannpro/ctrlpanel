import { useEffect, useMemo, useRef, useState } from 'react';
import { workflows } from '../../lib/landingDemo.js';
import { useInView } from '../../lib/useInView.js';
import { useMediaQuery } from '../../lib/useMediaQuery.js';
import AutomationStep from './AutomationStep.jsx';
import Tabs from './Tabs.jsx';

export default function AutomationDemo() {
  const root = useRef(null);
  const flows = useMemo(() => workflows().map((flow) => ({ ...flow, id: flow.key, label: flow.name })), []);
  const [picked, setPicked] = useState(flows[0].id);
  const [step, setStep] = useState(0); // how many steps have run
  const seen = useInView(root);
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const flow = flows.find((item) => item.id === picked);
  const total = flow.steps.length;

  useEffect(() => {
    if (!seen || still || step >= total) return undefined;
    const timer = setTimeout(() => setStep(step + 1), step ? 1300 : 900);
    return () => clearTimeout(timer);
  }, [seen, still, step, total, picked]);
  const pick = (id) => { if (id !== picked) { setPicked(id); setStep(0); } };
  const ran = still ? total : step;

  return (
    <section className="lp-section lp-width" id="automations" aria-labelledby="automations-title" ref={root}>
      <div className="lp-lead">
        <h2 id="automations-title">Follow-up that doesn’t wait for you.</h2>
        <p>A trigger starts it, then each step runs in order. Change the words, the waits and the steps, or build your own.</p>
      </div>
      <Tabs id="automations" items={flows} value={picked} onChange={pick} label="Example workflows" className="lp-flows" />
      <div className="lp-flow" role="tabpanel" id="automations-panel" aria-labelledby={`automations-tab-${picked}`} tabIndex="0">
        <ol key={picked} style={{ '--count': total + 1, '--ran': ran }}>
          <li className="is-on">
            <div className="lp-node"><i className="ti ti-bolt" aria-hidden="true" /></div>
            <h3>{flow.trigger}</h3>
            <p className="lp-when">Starts here</p>
          </li>
          {flow.steps.map((item, i) => (
            <li key={i} className={i < ran ? 'is-on' : ''}>
              <div className="lp-node"><i className={`ti ${item.icon}`} aria-hidden="true" /></div>
              <h3>{item.label}</h3>
              <p className="lp-when">{item.when}</p>
              <AutomationStep step={item} />
            </li>
          ))}
        </ol>
        <footer>
          <button type="button" className="lp-quiet" onClick={() => step >= total && setStep(0)} aria-disabled={still || step < total}>Play again</button>
          <p>{flow.paused
            ? 'Paused for now. Texts and emails to customers are switched off in this release, so workflows that send them wait.'
            : 'Works now. It stays inside your workspace and sends nothing to the customer.'}</p>
        </footer>
      </div>
    </section>
  );
}
