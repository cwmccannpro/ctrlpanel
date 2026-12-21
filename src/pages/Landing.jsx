import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import mountains from '../assets/alpenglow.webp';
import smallMountains from '../assets/alpenglow-small.webp';
import Brand from '../components/landing/Brand.jsx';
import GetStarted from '../components/landing/GetStarted.jsx';
import DayPreview from '../components/landing/DayPreview.jsx';
import Closing from '../components/landing/Closing.jsx';
import '../styles/landing.css';

export default function Landing() {
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
  }, []);

  return (
    <div className="lp" id="overview">
      <a className="lp-skip" href="#intro">Skip to content</a>
      <header className="nav lp-header">
        <div className="wrap lp-width">
          <Brand />
          <nav aria-label="Main">
            <a href="#overview">Overview</a>
            <a href="#preview">Live demo</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="lp-account">
            <Link to="/login" className="lp-login">Sign in</Link>
            <GetStarted />
          </div>
        </div>
      </header>
      <main>
        <section className="hero lp-hero" aria-labelledby="intro">
          <div className="lp-copy">
            <img className="lp-landscape" src={mountains} srcSet={`${smallMountains} 1160w, ${mountains} 2720w`}
              sizes="100vw" alt="" fetchpriority="high" draggable="false" />
            <div className="lp-label">Personal operating system</div>
            <h1 id="intro" tabIndex="-1">Your day, <em>in focus.</em></h1>
            <p>Plan your time, move projects forward, and build lasting habits from one private dashboard.</p>
          </div>
          <DayPreview />
        </section>
        <Closing />
      </main>
    </div>
  );
}
