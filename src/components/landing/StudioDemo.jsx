import { useEffect, useRef, useState } from 'react';
import { videoStages } from '../../lib/studio.js';
import { useInView } from '../../lib/useInView.js';
import { useMediaQuery } from '../../lib/useMediaQuery.js';
import StudioArt from './StudioArt.jsx';
import StudioFrame from './StudioFrame.jsx';
import Tabs from './Tabs.jsx';

const LOOKS = [{ id: 'stick', label: 'Stick figure' }, { id: 'motion', label: 'Motion graphic' }, { id: 'clay', label: 'Clay' }, { id: 'book', label: 'Picture book' }];
const TEXT = [
  'Type a title. That is enough to put it on the board.',
  'The script sits on the card. Read it and change it before anything is made.',
  'The channel’s engine draws the scenes, adds a voice and writes the captions.',
  'Watch it, then approve it or send it back. Nothing goes out without you.',
  'Pick a time. The channel grid shows what goes out next on each platform.',
  'The post link stays on the card, and Socials shows how the channel is doing.',
];
const APPROVAL = 3;

export default function StudioDemo() {
  const root = useRef(null);
  const seen = useInView(root);
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [look, setLook] = useState('stick');
  const [stage, setStage] = useState(0);
  const [auto, setAuto] = useState(true);
  const go = (next) => { setAuto(false); setStage(next); };
  // The approval buttons disappear once used, so focus moves to the preview they sat in.
  const decide = (next) => { go(next); root.current.querySelector('#studio-panel').focus({ preventScroll: true }); };

  // Runs up to the approval step and stops there, because that step is the owner's.
  useEffect(() => {
    if (!seen || !auto) return undefined;
    if (still) { setStage(APPROVAL); return undefined; }
    if (stage >= APPROVAL) return undefined;
    const timer = setTimeout(() => setStage(stage + 1), stage === 2 ? 2600 : 1900);
    return () => clearTimeout(timer);
  }, [seen, auto, still, stage]);

  return (
    <section className="lp-section lp-width" id="studio" aria-labelledby="studio-title" ref={root}>
      <div className="lp-studio">
        <div className="lp-studio-intro">
          <h2 id="studio-title">Give each channel its own engine.</h2>
          <p>Every channel keeps its look, its rules and its schedule. The engines run on your computer, and Studio follows each video from idea to post.</p>
          <h3 id="studio-looks">Same script, four looks</h3>
          <Tabs id="studio" items={LOOKS} value={look} onChange={setLook} label="Video looks" className="lp-looks">
            {(item) => <><StudioArt look={item.id} small />{item.label}</>}
          </Tabs>
        </div>
        <div className="lp-phone" role="tabpanel" id="studio-panel" aria-labelledby={`studio-tab-${look}`} tabIndex="0">
          <StudioFrame look={look} stage={stage} onApprove={() => decide(4)} onReturn={() => decide(1)} />
        </div>
        <ol className="lp-stages">
          {videoStages.map((name, i) => (
            <li key={name} className={i === stage ? 'is-current' : i < stage ? 'is-past' : ''}>
              <button type="button" aria-current={i === stage ? 'step' : undefined} onClick={() => go(i)}>
                <i className={`ti ${i < stage ? 'ti-circle-check-filled' : i === stage ? 'ti-circle-dot-filled' : 'ti-circle'}`} aria-hidden="true" />{name}
              </button>
              <div><p>{TEXT[i]}</p></div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
