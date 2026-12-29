import { CHANNEL_PLATFORMS } from '../../lib/projectKinds.js';
import StudioArt from './StudioArt.jsx';

const TIMES = ['12:00 PM', '3:00 PM', '6:00 PM'];

/** The phone-shaped preview: what the sample video looks like at each stage. */
export default function StudioFrame({ look, stage, onApprove, onReturn }) {
  if (stage < 2) {
    return (
      <div className="lp-frame is-paper">
        <h4>Bulls can’t see red</h4>
        {stage === 1 && (
          <div>
            <p>A matador waves a red cape. The bull charges.</p>
            <p>It isn’t the color. Bulls don’t have the cells that pick up red.</p>
            <p>It’s the movement.</p>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className={`lp-frame ${stage === 2 ? 'is-making' : ''}`}>
      <StudioArt look={look} key={look} />
      {stage === 2 && <p className="lp-frame-bar">Making scene 2 of 5</p>}
      {stage === 3 && (
        <div className="lp-frame-bar">
          <button type="button" className="lp-action" onClick={onApprove}>Approve</button>
          <button type="button" onClick={onReturn}>Send back</button>
        </div>
      )}
      {stage > 3 && (
        <ul className="lp-frame-bar">
          {CHANNEL_PLATFORMS.slice(0, 3).map((platform, i) => (
            <li key={platform.id}><i className={`ti ${platform.icon}`} aria-hidden="true" /><span>{platform.label}</span><b>{stage === 4 ? TIMES[i] : 'Posted'}</b></li>
          ))}
        </ul>
      )}
    </div>
  );
}
