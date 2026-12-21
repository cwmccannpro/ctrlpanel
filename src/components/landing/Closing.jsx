import { useEffect, useRef } from 'react';
import liquidType from '../../assets/moments/liquid-type/moment.js';
import Arrow from './Arrow.jsx';
import GetStarted from './GetStarted.jsx';

const questions = [
  ['Who is CTRLpanel for?', 'CTRLpanel is a personal workspace. Each account has its own dashboard, tasks and notes. There are no shared boards or team invitations.'],
  ['Can I change my dashboard?', 'Yes. Choose Customize to add panels, move them around and save up to eight layouts. Switch between layouts as your day changes.'],
  ['Do I need to connect my calendar?', 'No. You can plan your day in CTRLpanel alone. Connect Google Calendar or iCloud when you want to see those events alongside your tasks.'],
  ['Can I use it on my phone?', 'Yes. Open CTRLpanel in your mobile browser and sign in with the same account. You can also add it to your home screen.'],
];

export default function Closing() {
  const word = useRef(null);
  useEffect(() => {
    const ripple = liquidType(word.current, { strength: 0.45 }, {
      reduced: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
      coarse: () => matchMedia('(pointer: coarse)').matches,
      clamp: (n, min = 0, max = 1) => Math.min(max, Math.max(min, n)),
    });
    return ripple.destroy;
  }, []);

  return (
    <section className="lp-close" id="faq">
      <div className="wrap lp-width">
        <div className="lp-faq">
          <div>
            <h2>Questions<span>.</span></h2>
            <GetStarted />
          </div>
          <div>
            {questions.map(([question, answer]) => (
              <details key={question} name="faq">
                <summary>{question}<span aria-hidden="true" /></summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
        <footer className="closing">
          <div ref={word} className="lp-word mo-lt__type" data-moment="liquid-type" aria-hidden="true">CTRLpanel</div>
          <div className="lp-foot">
            <span>CTRLpanel by <a href="https://cwmccann.pro/">cwmccann.pro</a></span>
            <a href="#overview">Back to top <Arrow direction="up" /></a>
          </div>
        </footer>
      </div>
    </section>
  );
}
