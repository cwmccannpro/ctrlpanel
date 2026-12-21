import { useEffect, useState } from 'react';
import { formatClock, formatLongDate, profileHeading } from '../lib/helpers.js';

/** Profile name and live date and time. Ticks independently of the dashboard. */
export default function DriveGreeting({ name }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) setNow(new Date()); }, 1000);
    return () => clearInterval(timer);
  }, []);
  return <div className="drive-hello"><strong>{profileHeading(name === 'there' ? '' : name)}</strong><span>{formatLongDate(now)} · {formatClock(now)}</span></div>;
}
