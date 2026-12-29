import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { money } from '../../lib/business.js';
import { DEALS, PIPELINE } from '../../lib/landingDemo.js';
import { useInView } from '../../lib/useInView.js';
import { useMediaQuery } from '../../lib/useMediaQuery.js';

const [DANA, ...OTHERS] = DEALS;
const LAST = PIPELINE.length - 1;

export default function PipelineDemo() {
  const board = useRef(null);
  const card = useRef(null);
  const from = useRef(null);
  const release = useRef(null);
  const seen = useInView(board);
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [stage, setStage] = useState(0);
  const [auto, setAuto] = useState(true);
  const [pull, setPull] = useState(null);

  const go = (next, byHand = true) => {
    if (byHand) setAuto(false);
    const to = Math.min(LAST, Math.max(0, next));
    if (to === stage) return;
    from.current = card.current.getBoundingClientRect();
    setStage(to);
  };
  useLayoutEffect(() => {
    const start = from.current;
    from.current = null;
    if (!start || still || !card.current.animate) return;
    const end = card.current.getBoundingClientRect();
    card.current.animate([{ transform: `translate(${start.left - end.left}px, ${start.top - end.top}px)` }, { transform: 'none' }],
      { duration: 620, easing: 'cubic-bezier(.3, .8, .2, 1)' });
  }, [stage, still]);
  // Plays through once on its own. Any use of the board stops it.
  useEffect(() => {
    if (!auto || !seen || still || stage === LAST) return undefined;
    const timer = setTimeout(() => go(stage + 1, false), 3200);
    return () => clearTimeout(timer);
  });
  useEffect(() => () => release.current?.(), []);

  const onPointerDown = (event) => {
    if (event.button) return;
    setAuto(false);
    const [x, y] = [event.clientX, event.clientY];
    const move = (e) => setPull([e.clientX - x, e.clientY - y]);
    const stop = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', stop);
      setPull(null);
    };
    const up = (e) => {
      const over = [...board.current.children].findIndex((column) => {
        const box = column.getBoundingClientRect();
        return e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
      });
      if (over >= 0 && over !== stage) go(over);
      stop();
    };
    release.current = stop;
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', stop);
  };
  const onKeyDown = (event) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    go(stage + by);
  };
  // The card is drawn again in its new column, so keyboard focus has to follow it.
  const focused = useRef(false);
  useLayoutEffect(() => { if (focused.current) card.current.focus({ preventScroll: true }); }, [stage]);

  return (
    <section className="lp-section lp-width" id="pipeline" aria-labelledby="pipeline-title">
      <div className="lp-lead">
        <h2 id="pipeline-title">Watch one lead become a won job.</h2>
        <p>Drag the card, or pick a stage. Each move is saved on the contact, so you can see how a job got where it is.</p>
      </div>
      <div className="lp-board" ref={board}>
        {PIPELINE.map((column, i) => {
          const deals = OTHERS.filter((deal) => deal.stage === i);
          return (
            <div className={i === stage ? 'is-current' : ''} key={column.stage}>
              <button type="button" className="lp-stage" aria-pressed={i === stage} onClick={() => go(i)}>
                {column.stage}<span>{deals.length + (i === stage ? 1 : 0)}</span>
              </button>
              {i === stage && (
                <button type="button" ref={card} className={`lp-deal is-mine ${pull ? 'is-held' : ''}`} onPointerDown={onPointerDown} onKeyDown={onKeyDown}
                  onFocus={() => { focused.current = true; }} onBlur={(event) => { if (event.target.isConnected) focused.current = false; }}
                  style={pull ? { transform: `translate(${pull[0]}px, ${pull[1]}px)` } : undefined}
                  aria-label={`${DANA.name}, ${DANA.job}, in ${column.stage}. Use the arrow keys to move the deal.`}>
                  <strong>{DANA.name}</strong><span>{DANA.job}</span>{i >= 3 && <b>{money(DANA.value)}</b>}
                </button>
              )}
              {deals.map((deal) => (
                <div className="lp-deal" key={deal.name}><strong>{deal.name}</strong><span>{deal.job}</span>{deal.value > 0 && <b>{money(deal.value)}</b>}</div>
              ))}
            </div>
          );
        })}
      </div>
      <div className="lp-explain">
        <div style={{ '--at': Math.min(stage, 3) + 1 }} key={stage}>
          <h3>{PIPELINE[stage].stage}</h3>
          <p>{PIPELINE[stage].text}</p>
          <button type="button" className="lp-quiet" onClick={() => go(stage === LAST ? 0 : stage + 1)}>{stage === LAST ? 'Start again' : `Move to ${PIPELINE[stage + 1].stage}`}</button>
        </div>
      </div>
    </section>
  );
}
