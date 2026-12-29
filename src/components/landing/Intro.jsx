import { useEffect, useRef } from 'react';
import full from '../../assets/brand/velvet-ox.svg';
import small from '../../assets/brand/velvet-ox-small.svg';

const SEEN = 'velvet-ox-intro';
const POSE = 1.9; // seconds: the bull faces you and holds still from here on
const EASE = 'cubic-bezier(.62, 0, .18, 1)';

/** The load animation plays once per visit, and never for reduced motion, data saver or a link to a section. */
export function wantsIntro() {
  if (location.hash || navigator.connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try { return !sessionStorage.getItem(SEEN); } catch { return true; }
}

/**
 * The bull turns to face you, then shrinks into the logo in the header while the page fades in behind it.
 * The video square is the logo's own square (see tools/brand), so the last frame and the logo line up.
 * Any click, key or scroll skips ahead, and a video that can't start is never waited for.
 */
export default function Intro({ target, onDone }) {
  const root = useRef(null);
  const video = useRef(null);
  const finish = useRef(onDone);
  finish.current = onDone;

  useEffect(() => {
    let running = null;
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      try { sessionStorage.setItem(SEEN, '1'); } catch { /* private mode: it plays again */ }
      finish.current();
    };
    const land = () => {
      if (running || ended) return;
      const [ground, bull, film, drawn, logo] = ['.lp-intro-ground', '.lp-intro-bull', 'video', '.is-full', '.is-small']
        .map((name) => root.current.querySelector(name));
      const from = bull.getBoundingClientRect();
      const to = target()?.getBoundingClientRect();
      if (!to?.width || !bull.animate) { end(); return; }
      const scale = to.width / (from.width * (744 / 1024));
      const x = to.left + to.width / 2 - (from.left + from.width / 2);
      const y = to.top + to.height / 2 - (from.top + from.height / 2);
      const play = (el, frames, options) => el.animate(frames, { duration: 820, easing: EASE, fill: 'both', ...options });
      play(drawn, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'linear' });
      play(film, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: 160, easing: 'linear' });
      play(logo, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 500, easing: 'linear' });
      play(ground, [{ opacity: 1 }, { opacity: 0 }], { duration: 460, delay: 360, easing: 'ease-in-out' });
      running = play(bull, [{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(${scale})` }]);
      running.onfinish = end;
    };

    const film = video.current;
    const onTime = () => film.currentTime >= POSE && land();
    let started = false;
    const onPlaying = () => { started = true; };
    const late = setTimeout(() => !started && end(), 1500);
    const skip = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    skip.forEach((name) => addEventListener(name, land, { passive: true }));
    film.addEventListener('timeupdate', onTime);
    film.addEventListener('ended', land);
    film.addEventListener('playing', onPlaying);
    film.addEventListener('error', end);
    film.play()?.catch((error) => error.name !== 'AbortError' && end());
    return () => {
      ended = true;
      clearTimeout(late);
      running?.cancel();
      skip.forEach((name) => removeEventListener(name, land));
      film.removeEventListener('timeupdate', onTime);
      film.removeEventListener('ended', land);
      film.removeEventListener('playing', onPlaying);
      film.removeEventListener('error', end);
    };
  }, [target]);

  return (
    <div className="lp-intro" ref={root} aria-hidden="true">
      <div className="lp-intro-ground" />
      <div className="lp-intro-bull">
        <video ref={video} src="/brand/velvet-ox-intro.mp4" muted playsInline preload="auto" disablePictureInPicture tabIndex="-1" />
        <img className="is-full" src={full} alt="" />
        <img className="is-small" src={small} alt="" />
      </div>
    </div>
  );
}
