import { useEffect, useRef, useState, type CSSProperties } from 'react';
import CellOrganelle, { type CellPart } from './CellOrganelle';
import styles from '../styles/AboutBackdrop.module.css';
import {
  CellTransport,
  CytoplasmParticles,
  DividingMitochondrion,
} from './CellActivity';
import { createCellActivity } from '../lib/cell-animation';

const parts: {
  id: string;
  kind: CellPart;
  anchor: number;
  side: string;
  size: string;
  depth: number;
  turn: number;
  angle: number;
}[] = [
  {
    id: 'nucleus',
    kind: 'nucleus',
    anchor: 0.005,
    side: 'right',
    size: 'large',
    depth: 0.08,
    turn: -3,
    angle: -12,
  },
  {
    id: 'mitochondrion',
    kind: 'mitochondrion',
    anchor: 0.025,
    side: 'left',
    size: 'wide',
    depth: 0.2,
    turn: 5,
    angle: -65,
  },
  {
    id: 'vesicle-near',
    kind: 'vesicle',
    anchor: 0.12,
    side: 'right',
    size: 'small',
    depth: 0.28,
    turn: 2,
    angle: 0,
  },
  {
    id: 'golgi',
    kind: 'golgi',
    anchor: 0.11,
    side: 'left',
    size: 'wide',
    depth: 0.13,
    turn: -5,
    angle: 18,
  },
  {
    id: 'reticulum',
    kind: 'reticulum',
    anchor: 0.32,
    side: 'right',
    size: 'large',
    depth: 0.1,
    turn: 3,
    angle: -20,
  },
  {
    id: 'mitochondrion-mid',
    kind: 'mitochondrion',
    anchor: 0.44,
    side: 'left',
    size: 'wide',
    depth: 0.19,
    turn: 4,
    angle: 31,
  },
  {
    id: 'lysosome',
    kind: 'lysosome',
    anchor: 0.55,
    side: 'right',
    size: 'medium',
    depth: 0.23,
    turn: -4,
    angle: 16,
  },
  {
    id: 'membrane',
    kind: 'membrane',
    anchor: 0.63,
    side: 'left',
    size: 'large',
    depth: 0.16,
    turn: 4,
    angle: -63,
  },
  {
    id: 'golgi-far',
    kind: 'golgi',
    anchor: 0.74,
    side: 'right',
    size: 'wide',
    depth: 0.1,
    turn: -3,
    angle: -22,
  },
  {
    id: 'vesicle-far',
    kind: 'vesicle',
    anchor: 0.83,
    side: 'left',
    size: 'small',
    depth: 0.26,
    turn: 2,
    angle: 20,
  },
  {
    id: 'mitochondrion-end',
    kind: 'mitochondrion',
    anchor: 0.9,
    side: 'right',
    size: 'wide',
    depth: 0.18,
    turn: 4,
    angle: -30,
  },
];
const clamp = (value: number) => Math.max(-1.5, Math.min(1.5, value));

export default function AboutBackdrop() {
  const root = useRef<HTMLDivElement>(null);
  const elapsed = useRef(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const scene = root.current;
    if (!scene) return;
    setReady(true);
    const items = Array.from(
      scene.querySelectorAll<HTMLElement>('[data-cell-part]')
    );
    const activities = items.map(createCellActivity);
    const visible = new Set<HTMLElement>();
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    let request = 0;
    let previousTime = 0;
    let previousPaint = 0;
    let documentTop = 0,
      height = 0;
    let itemHeights: number[] = [];
    let scrollChanged = true;

    function paint(now: number) {
      request = 0;
      if (document.hidden) return;
      const moving = !paused && !preference.matches;
      scene!.dataset.motion = preference.matches
        ? 'reduced'
        : paused
          ? 'paused'
          : 'playing';
      if (moving && visible.size) {
        if (previousTime)
          elapsed.current += Math.min((now - previousTime) / 1000, 0.1);
        previousTime = now;
      } else previousTime = 0;
      if (scrollChanged) {
        scrollChanged = false;
        const viewport = Math.max(1, window.innerHeight);
        const amplitude = window.innerWidth < 760 ? 0.5 : 1;
        items.forEach((item, index) => {
          if (paused && !preference.matches) return;
          const part = parts[index];
          const center =
            documentTop + height * part.anchor + itemHeights[index] / 2;
          const baseline = clamp((viewport * 0.5 - center) / viewport);
          const travel = preference.matches
            ? 0
            : clamp((scrollY + viewport * 0.5 - center) / viewport) - baseline;
          item.style.setProperty(
            '--travel-y',
            `${(travel * viewport * part.depth * amplitude).toFixed(2)}px`
          );
          item.style.setProperty(
            '--travel-x',
            `${(travel * (part.side === 'left' ? 14 : -14) * amplitude).toFixed(2)}px`
          );
          item.style.setProperty(
            '--turn',
            `${(travel * part.turn * amplitude).toFixed(2)}deg`
          );
        });
      }
      // Cap decorative drawing at 30 fps and update only nearby organelles.
      if (moving && now - previousPaint >= 1000 / 30) {
        previousPaint = now;
        items.forEach((item, index) => {
          if (visible.has(item)) activities[index](elapsed.current, true);
        });
      }
      if (moving && visible.size) schedule();
    }
    function schedule() {
      if (!document.hidden && !request) request = requestAnimationFrame(paint);
    }
    function scroll() {
      scrollChanged = true;
      schedule();
    }
    function measure() {
      const bounds = scene!.getBoundingClientRect();
      documentTop = bounds.top + scrollY;
      height = bounds.height;
      itemHeights = items.map((item) => item.offsetHeight);
      scroll();
    }
    function visibility() {
      previousTime = 0;
      if (document.hidden) {
        cancelAnimationFrame(request);
        request = 0;
        scene!.dataset.motion = 'paused';
      } else measure();
    }
    function motionPreference() {
      setReduced(preference.matches);
      previousTime = 0;
      if (preference.matches) activities.forEach((draw) => draw(0, false));
      scroll();
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) visible.add(entry.target as HTMLElement);
          else visible.delete(entry.target as HTMLElement);
        });
        if (!visible.size) previousTime = 0;
        schedule();
      },
      { rootMargin: '120px' }
    );
    items.forEach((item) => observer.observe(item));
    const resize = new ResizeObserver(measure);
    resize.observe(scene);
    measure();
    motionPreference();
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', measure, { passive: true });
    document.addEventListener('visibilitychange', visibility);
    preference.addEventListener('change', motionPreference);
    return () => {
      cancelAnimationFrame(request);
      resize.disconnect();
      observer.disconnect();
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', measure);
      document.removeEventListener('visibilitychange', visibility);
      preference.removeEventListener('change', motionPreference);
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
        <span aria-hidden="true">{paused ? '▷' : 'Ⅱ'}</span>{' '}
        {reduced ? 'Cell motion off' : paused ? 'Resume cell' : 'Pause cell'}
      </button>
      <div
        ref={root}
        className={styles.backdrop}
        aria-hidden="true"
        data-cell-scene
        data-motion="static"
      >
        <div className={styles.cytoplasm} />
        <svg
          className={styles.filaments}
          viewBox="0 0 1440 2400"
          preserveAspectRatio="none"
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <g stroke="#7ca2c0" strokeWidth="5" opacity=".25">
            <path d="M-60-30C320 170-180 470 105 700S305 1110 50 1400S260 1890 80 2430" />
            <path d="M-14-30C363 170-137 470 148 700S348 1110 93 1400S303 1890 123 2430" />
            <path d="M1530-40C1235 220 1510 410 1295 710S1590 1075 1340 1390S1450 2000 1295 2450" />
          </g>
          <g stroke="#96b6ce" strokeWidth="2" opacity=".3">
            <path d="M0 310C210 250 330 350 295 480S-30 790 170 945M1440 565C1130 480 1050 720 1215 805S1460 1230 1110 1250M-10 1770C225 1650 310 1870 180 2020M1425 1890C1180 1860 1150 2110 1340 2260" />
          </g>
        </svg>
        {parts.map((part) => (
          <div
            key={part.id}
            data-cell-part={part.id}
            data-depth={part.depth}
            className={`${styles.organelle} ${styles[part.side]} ${styles[part.size]} ${part.kind === 'golgi' ? styles.transport : ''}`}
            style={
              {
                top: `${part.anchor * 100}%`,
                '--angle': `${part.angle}deg`,
              } as CSSProperties
            }
          >
            <div className={styles.drift} data-cell-drift>
              {part.kind === 'mitochondrion' ? (
                <DividingMitochondrion />
              ) : part.kind === 'golgi' ? (
                <CellTransport />
              ) : (
                <CellOrganelle kind={part.kind} />
              )}
            </div>
            <div className={styles.particles}>
              <CytoplasmParticles />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
