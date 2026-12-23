import { useEffect, useMemo, useRef, useState } from 'react';

export default function useScenePlayback({ playing = true, forceReducedMotion = false, scrubPercent = null, duration = 10 } = {}) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  const [tabVisible, setTabVisible] = useState(() => document.visibilityState === 'visible');
  const [systemReduced, setSystemReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const node = ref.current;
    if (!node || !('IntersectionObserver' in window)) {
      queueMicrotask(() => setInView(true));
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.15 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onVisibility = () => setTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setSystemReduced(media.matches);
    media.addEventListener?.('change', onChange);
    return () => media.removeEventListener?.('change', onChange);
  }, []);

  const reduced = forceReducedMotion || systemReduced;
  const scrubbing = scrubPercent !== null && scrubPercent !== undefined;
  const active = playing && inView && tabVisible && !reduced && !scrubbing;
  const style = useMemo(() => ({
    '--scene-duration': `${duration}s`,
    '--scene-delay': scrubbing ? `${-(duration * scrubPercent) / 100}s` : '0s',
  }), [duration, scrubPercent, scrubbing]);

  return {
    ref,
    sceneProps: {
      'data-playing': active ? 'true' : 'false',
      'data-reduced': reduced ? 'true' : 'false',
      'data-scrubbing': scrubbing ? 'true' : 'false',
      style,
    },
  };
}
