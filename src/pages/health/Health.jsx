import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Nutrition from '../../components/health/Nutrition.jsx';
import Supplements from '../../components/health/Supplements.jsx';
import Fitness from '../../components/health/Fitness.jsx';
import Weight from '../../components/health/Weight.jsx';
import Habits from '../../components/health/Habits.jsx';
import '../../styles/health.css';

export default function Health() {
  const location = useLocation();
  useEffect(() => {
    const section = location.hash.slice(1) || location.pathname.split('/')[2];
    if (['nutrition', 'supplements', 'fitness', 'weight', 'habits'].includes(section)) {
      const target = document.getElementById(section);
      // Earlier sections expand as their data arrives. Keep the destination in
      // view until the user starts interacting with the page.
      const observer = new ResizeObserver(() => target.scrollIntoView({ block: 'start' }));
      observer.observe(target.parentElement);
      const stop = () => observer.disconnect();
      const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
      events.forEach(type => window.addEventListener(type, stop, { passive: true }));
      return () => {
        stop();
        events.forEach(type => window.removeEventListener(type, stop));
      };
    } else if (!section && !location.search) {
      document.querySelector('.app-content')?.scrollTo(0, 0);
    }
  }, [location]);
  return <div className="health-page fade-in">
    <header className="health-header"><div><h1 className="page-title">Health</h1></div>
      <nav className="health-jump segmented" aria-label="Health sections"><a href="#nutrition"><i className="ti ti-tools-kitchen-2" aria-hidden="true" />Nutrition</a><a href="#supplements"><i className="ti ti-pill" aria-hidden="true" />Supplements</a><a href="#fitness"><i className="ti ti-barbell" aria-hidden="true" />Fitness</a><a href="#weight"><i className="ti ti-scale" aria-hidden="true" />Weight</a><a href="#habits"><i className="ti ti-repeat" aria-hidden="true" />Habits</a></nav>
    </header>
    <section id="nutrition" className="health-section" aria-labelledby="health-nutrition-title"><div className="health-section-head"><div><h2 id="health-nutrition-title">Nutrition</h2></div><i className="ti ti-tools-kitchen-2" aria-hidden="true" /></div><Nutrition embedded /></section>
    <section id="supplements" className="health-section" aria-labelledby="health-supplements-title"><div className="health-section-head"><div><h2 id="health-supplements-title">Supplements</h2></div><i className="ti ti-pill" aria-hidden="true" /></div><Supplements embedded /></section>
    <section id="fitness" className="health-section" aria-labelledby="health-fitness-title"><div className="health-section-head"><div><h2 id="health-fitness-title">Fitness</h2></div><i className="ti ti-barbell" aria-hidden="true" /></div><Fitness embedded /></section>
    <section id="weight" className="health-section" aria-labelledby="health-weight-title"><div className="health-section-head"><div><h2 id="health-weight-title">Weight</h2></div><i className="ti ti-scale" aria-hidden="true" /></div><Weight /></section>
    <section id="habits" className="health-section" aria-labelledby="health-habits-title">
      <div className="health-section-head"><h2 id="health-habits-title">Habits</h2><i className="ti ti-repeat" aria-hidden="true" /></div>
      <Habits />
    </section>
  </div>;
}
