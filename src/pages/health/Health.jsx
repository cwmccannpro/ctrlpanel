import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Nutrition from '../../components/health/Nutrition.jsx';
import Supplements from '../../components/health/Supplements.jsx';
import Fitness from '../../components/health/Fitness.jsx';
import Weight from '../../components/health/Weight.jsx';
import Habits from '../../components/health/Habits.jsx';
import '../../styles/health.css';

const sections = [
  ['nutrition', 'Nutrition', 'tools-kitchen-2', Nutrition],
  ['supplements', 'Supplements', 'pill', Supplements],
  ['fitness', 'Fitness', 'barbell', Fitness],
  ['weight', 'Weight', 'scale', Weight],
  ['habits', 'Habits', 'repeat', Habits],
];

export default function Health() {
  const location = useLocation();
  const header = useRef(null);
  const [active, setActive] = useState('nutrition');

  useEffect(() => {
    const bar = header.current;
    const scroller = bar.closest('.app-content');
    const targets = sections.map(([id]) => document.getElementById(id));
    const update = () => {
      const rect = bar.getBoundingClientRect();
      const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      const current = targets.findLast(el => el.getBoundingClientRect().top <= rect.bottom + 32);
      // Short sections can share the last scroll position. Keep the requested
      // destination selected while its heading is still visible.
      const requested = targets.find(el => el.id === window.location.hash.slice(1));
      const visible = requested && requested.getBoundingClientRect().top >= rect.bottom - 4;
      setActive(atEnd ? (visible ? requested.id : 'habits') : current?.id || 'nutrition');
      bar.toggleAttribute('data-stuck', scroller.scrollTop > 12);
    };
    const observer = new ResizeObserver(update);
    observer.observe(bar.parentElement);
    scroller.addEventListener('scroll', update, { passive: true });
    window.addEventListener('hashchange', update);
    return () => {
      scroller.removeEventListener('scroll', update);
      window.removeEventListener('hashchange', update);
      observer.disconnect();
    };
  }, []);
  useEffect(() => {
    const section = location.hash.slice(1) || location.pathname.split('/')[2];
    if (sections.some(([id]) => id === section)) {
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
    <header className="health-header" ref={header}>
      <h1 className="page-title">Health</h1>
      <nav className="health-jump segmented" aria-label="Health sections">
        {sections.map(([id, title, icon]) => <a key={id} href={'#' + id}
          aria-current={active === id ? 'location' : undefined} aria-label={title} title={title}>
          <i className={'ti ti-' + icon} aria-hidden="true" /><span>{title}</span>
        </a>)}
      </nav>
    </header>
    {sections.map(([id, title, icon, Section]) => <section key={id} id={id} className="health-section" aria-labelledby={'health-' + id + '-title'}>
      <div className="health-section-head">
        <h2 id={'health-' + id + '-title'}>{title}</h2>
        <i className={'ti ti-' + icon} aria-hidden="true" />
      </div>
      <Section embedded />
    </section>)}
  </div>;
}
