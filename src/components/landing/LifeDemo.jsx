import { useState } from 'react';
import { lifePages } from '../../lib/velvetNavigation.js';
import LifeView from './LifeView.jsx';
import Tabs from './Tabs.jsx';

const TEXT = {
  Calendar: 'Google, iCloud and shared calendar links in one week. Drag a task onto a gap to give it a time.',
  'To-do': 'Your boards, with columns you name. Cards sort themselves by priority.',
  Health: 'Log a meal with a photo or a sentence. Tick off habits, follow your training week and watch your weight trend.',
  Finance: 'Reads your own Google Sheet, so your numbers stay in your spreadsheet: assets, cashflow, investments and goals.',
  Socials: 'YouTube, Instagram and X side by side, with views, followers and your latest posts.',
  Reading: 'Your PDFs on one shelf. Click a cover to open it.',
};
const TABS = lifePages.map((page) => ({ id: page.label, label: page.label, icon: page.icon }));

export default function LifeDemo() {
  const [tab, setTab] = useState('Health');
  return (
    <section className="lp-section lp-life" id="life" aria-labelledby="life-title">
      <div className="lp-width">
        <div className="lp-lead">
          <h2 id="life-title">Then the rest of your life.</h2>
          <p>The same workspace keeps track of you, too. Health is one tab of six, shown here with a sample week.</p>
        </div>
        <Tabs id="life" items={TABS} value={tab} onChange={setTab} label="Life tabs" className="lp-life-tabs" />
        <div className="lp-life-panel" role="tabpanel" id="life-panel" aria-labelledby={`life-tab-${tab}`} tabIndex="0">
          <p className="lp-life-text" key={tab}>{TEXT[tab]}</p>
          <LifeView tab={tab} />
        </div>
      </div>
    </section>
  );
}
