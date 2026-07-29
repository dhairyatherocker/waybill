import { useEffect, useState } from 'react';

// Animates a number from 0 to `target` over ~900ms, respecting
// prefers-reduced-motion. Returns the current displayed value.
export function useCountUp(target, deps = []) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (target === undefined || target === null || Number.isNaN(target)) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setValue(target);
      return;
    }
    let raf;
    const duration = 900;
    const start = performance.now();
    function tick(now) {
      const p = Math.min(1, (now - start) / duration);
      setValue(target * p);
      if (p < 1) raf = requestAnimationFrame(tick);
      else setValue(target);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, ...deps]);

  return value;
}

export function fmtINR(n) {
  if (n >= 1e7) return '₹' + (n / 1e7).toFixed(2) + 'Cr';
  if (n >= 1e5) return '₹' + (n / 1e5).toFixed(2) + 'L';
  return '₹' + n.toFixed(0);
}
