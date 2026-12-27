import { useLayoutEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Nutrition from '../../components/health/Nutrition.jsx';
import Supplements from '../../components/health/Supplements.jsx';
import Fitness from '../../components/health/Fitness.jsx';
import Weight from '../../components/health/Weight.jsx';
import Habits from '../../components/health/Habits.jsx';
import { useNutritionRows } from '../../lib/useNutritionRows.js';
import '../../styles/health.css';
import '../../styles/healthBoard.css';

const sections = [
  ['nutrition', 'Nutrition', 'tools-kitchen-2', Nutrition],
  ['supplements', 'Supplements', 'pill', Supplements],
  ['fitness', 'Fitness', 'barbell', Fitness],
  ['weight', 'Weight', 'scale', Weight],
  ['habits', 'Habits', 'repeat', Habits],
];

export default function Health() {
  const location = useLocation();
  const page = useRef(null);
  const weights = useNutritionRows('weight_logs');
  const requested = location.hash.slice(1) || location.pathname.split('/')[2];
  const active = sections.find(([id]) => id === requested)?.[0];
  const overview = !active;

  useLayoutEffect(() => {
    page.current.closest('.app-content')?.scrollTo(0, 0);
  }, [active]);

  return <div className={'health-page fade-in' + (overview ? ' is-overview' : '')} ref={page}>
    <header className="health-header">
      <h1 className="page-title">Health</h1>
      <nav className="health-jump segmented" aria-label="Health sections">
        {[[undefined, 'Overview', 'layout-dashboard'], ...sections].map(([id, title, icon]) =>
          <Link key={title} to={id ? '/health#' + id : '/health'}
            aria-current={active === id ? 'page' : undefined} aria-label={title} title={title}>
            <i className={'ti ti-' + icon} aria-hidden="true" /><span>{title}</span>
          </Link>)}
      </nav>
    </header>
    <div className={overview ? 'health-board' : 'health-detail'}>
      {sections.map(([id, title, icon, Section]) => <section key={id} id={id}
        hidden={!overview && id !== active} className="health-section" aria-labelledby={'health-' + id + '-title'}>
        <div className="health-section-head">
          <h2 id={'health-' + id + '-title'}>{overview
            ? <Link to={'/health#' + id}>{title}<i className="ti ti-arrow-up-right" aria-hidden="true" /></Link>
            : title}</h2>
          <i className={'ti ti-' + icon} aria-hidden="true" />
        </div>
        <Section embedded overview={active !== id} weights={weights} />
      </section>)}
    </div>
  </div>;
}
