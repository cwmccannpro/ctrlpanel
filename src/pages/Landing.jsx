import { useCallback, useEffect, useRef, useState } from 'react';
import Header from '../components/landing/Header.jsx';
import Intro, { wantsIntro } from '../components/landing/Intro.jsx';
import GetStarted from '../components/landing/GetStarted.jsx';
import TodayDemo from '../components/landing/TodayDemo.jsx';
import BusinessTour from '../components/landing/BusinessTour.jsx';
import PipelineDemo from '../components/landing/PipelineDemo.jsx';
import AutomationDemo from '../components/landing/AutomationDemo.jsx';
import StudioDemo from '../components/landing/StudioDemo.jsx';
import LifeDemo from '../components/landing/LifeDemo.jsx';
import Closing from '../components/landing/Closing.jsx';
import '../styles/landing.css';
import '../styles/landingDemos.css';

export default function Landing() {
  const root = useRef(null);
  const [intro, setIntro] = useState(wantsIntro);
  const logo = useCallback(() => root.current?.querySelector('.lp-header .lp-brand img'), []);
  const done = useCallback(() => setIntro(false), []);
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
  }, []);

  return (
    <div className={`lp ${intro ? 'is-arriving' : ''}`} id="top" ref={root}>
      <a className="lp-skip" href="#intro">Skip to content</a>
      <Header />
      <main>
        <section className="lp-hero lp-width" id="day" aria-labelledby="intro">
          <div className="lp-hero-copy">
            <h1 id="intro" tabIndex="-1">One app to pull the whole load.</h1>
            <div>
              <p>Your calendar, inbox, customers, videos and health in one private workspace.</p>
              <div className="lp-hero-actions">
                <GetStarted />
                <a className="lp-quiet" href="#business">See how it works</a>
              </div>
            </div>
          </div>
          <TodayDemo ready={!intro} />
        </section>
        <BusinessTour />
        <PipelineDemo />
        <AutomationDemo />
        <StudioDemo />
        <LifeDemo />
        <Closing />
      </main>
      {intro && <Intro target={logo} onDone={done} />}
    </div>
  );
}
