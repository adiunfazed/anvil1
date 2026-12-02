import { useEffect, useRef, useState } from 'react';

/** Counts up to `to` when it first appears (and eases to new values), like Apple's activity numbers. */
export function useCountUp(to: number, ms = 750): number {
  const [v, setV] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? to : 0));
  const from = useRef(v);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setV(to);
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const x = a + (to - a) * e;
      from.current = x;
      setV(k >= 1 ? to : x);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}
