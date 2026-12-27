import ClaudeMark from './ClaudeMark.jsx';
import { pinIcon } from '../lib/pinnedLinks.js';

export default function PinIcon({ item }) {
  const icon = pinIcon(item.url);
  if (icon === 'claude') return <ClaudeMark className="pin-mark" />;
  if (icon) return <i className={'ti ' + icon} aria-hidden="true" />;
  return <span className="pin-letter" aria-hidden="true">{Array.from(item.label)[0].toUpperCase()}</span>;
}
