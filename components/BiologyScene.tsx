import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import styles from '../styles/BiologyScene.module.css';

type Props = {
  mode?: 'journey' | 'about';
  chapter?: number;
  progress?: number;
  division?: 'mitosis' | 'meiosis';
  running: boolean;
  onPhaseChange?: (phase: string) => void;
};
type Scene = { update: (state: Partial<Props>) => void; dispose: () => void };
const posters = [
  'cosmos',
  'earth',
  'protocell',
  'chemistry',
  'division',
  'modern',
];

export default function BiologyScene({
  mode = 'journey',
  chapter = 0,
  progress = 0,
  division = 'mitosis',
  running,
  onPhaseChange,
}: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const latest = useRef({ chapter, progress, division, running });
  latest.current = { chapter, progress, division, running };
  const phaseCallback = useRef(onPhaseChange);
  phaseCallback.current = onPhaseChange;
  const [state, setState] = useState('poster');
  useEffect(() => {
    const element = mount.current;
    if (!element) return;
    let cancelled = false,
      loading = false;
    let mounted: Scene | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting) || loading) return;
        loading = true;
        observer.disconnect();
        import('../lib/life-scene')
          .then(({ mountLifeScene }) => {
            if (cancelled) return;
            mounted = mountLifeScene(
              element,
              mode,
              () => {
                if (!cancelled) {
                  setState('fallback');
                  mounted?.dispose();
                  scene.current = null;
                }
              },
              () => {
                if (!cancelled) setState('ready');
              },
              (phase: string) => {
                if (!cancelled) phaseCallback.current?.(phase);
              }
            );
            scene.current = mounted;
            mounted.update(latest.current);
          })
          .catch(() => {
            if (!cancelled) setState('fallback');
          });
      },
      { rootMargin: '200px' }
    );
    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
      mounted?.dispose();
      scene.current = null;
    };
  }, [mode]);
  useEffect(() => {
    scene.current?.update({ chapter, progress, division, running });
  }, [chapter, progress, division, running]);
  return (
    <div
      className={styles.scene}
      data-biology-renderer={mode}
      data-renderer-state={state}
      aria-hidden="true"
    >
      {/* Posters are rendered from the same 3D models, keeping low-power and no-JS views consistent. */}
      <Image
        unoptimized
        className={styles.poster}
        src={`/images/biology/${mode === 'about' ? 'cell-landscape' : posters[chapter]}.webp`}
        alt=""
        loading="lazy"
        width="1200"
        height="1000"
      />
      <div ref={mount} className={styles.canvas} />
    </div>
  );
}
