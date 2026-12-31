import { useEffect, useRef, useState } from 'react';
import BiologyScene from './BiologyScene';
import styles from '../styles/AboutBackdrop.module.css';

export default function AboutBackdrop() {
  const root = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    setReady(true);
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setReduced(preference.matches);
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (!root.current || paused || preference.matches) return;
      const parent = root.current.parentElement!;
      const box = parent.getBoundingClientRect();
      setProgress(
        Math.max(
          0,
          Math.min(1, -box.top / Math.max(1, box.height - innerHeight))
        )
      );
    };
    const scroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    motion();
    measure();
    preference.addEventListener('change', motion);
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', scroll);
    return () => {
      cancelAnimationFrame(frame);
      preference.removeEventListener('change', motion);
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', scroll);
    };
  }, [paused]);
  return (
    <>
      <button
        type="button"
        className={styles.motionControl}
        hidden={!ready}
        aria-pressed={paused}
        disabled={reduced}
        onClick={() => setPaused((value) => !value)}
      >
        {reduced ? 'Still view' : paused ? 'Resume cell' : 'Pause cell'}
      </button>
      <div
        ref={root}
        className={styles.backdrop}
        aria-hidden="true"
        data-cell-scene
        data-motion={reduced ? 'reduced' : paused ? 'paused' : 'playing'}
      >
        <div className={styles.viewport}>
          <BiologyScene
            mode="about"
            running={!paused && !reduced}
            progress={progress}
          />
          <div className={styles.veil} />
        </div>
      </div>
    </>
  );
}
