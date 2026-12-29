import { useEffect, useState } from 'react';

/** True once the element has reached the middle half of the window. It stays true. */
export function useInView(ref) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !ref.current) return undefined;
    if (typeof IntersectionObserver !== 'function') { setSeen(true); return undefined; }
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { rootMargin: '-25% 0px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref, seen]);
  return seen;
}
