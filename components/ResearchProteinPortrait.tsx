import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  FOLD_CYCLE_MS,
  foldProgress,
  foldRibbon,
} from '../lib/fold-switch-illustration';
import styles from '../styles/ResearchProteinPortrait.module.css';

const states = [
  {
    label: 'Ground state',
    structure: 'α helices',
    thumbnail: foldRibbon(0, 4),
  },
  {
    label: 'Alternative state',
    structure: 'β sheet',
    thumbnail: foldRibbon(1, 4),
  },
] as const;
const initial = foldRibbon(0);

export default function ResearchProteinPortrait() {
  const id = useId();
  const root = useRef<HTMLElement>(null);
  const backbone = useRef<SVGPathElement>(null);
  const ribbons = useRef<SVGGElement>(null);
  const segments = useRef<Array<SVGPathElement | null>>([]);
  const gradients = useRef<Array<SVGLinearGradientElement | null>>([]);
  const termini = useRef<SVGGElement>(null);
  const elapsed = useRef(0);
  const lastProgress = useRef(-1);
  const [state, setState] = useState<number | null>(0);
  const [playing, setPlaying] = useState(true);
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [inView, setInView] = useState(false);
  const [visible, setVisible] = useState(true);
  const running = ready && playing && !reduced && inView && visible;

  const draw = useCallback((progress: number) => {
    if (progress === lastProgress.current) return;
    lastProgress.current = progress;
    const frame = foldRibbon(progress);
    backbone.current?.setAttribute('d', frame.path);
    frame.ribbons.forEach((ribbon, order) => {
      const segment = segments.current[ribbon.index];
      if (!segment) return;
      segment.setAttribute('d', ribbon.path);
      const gradient = gradients.current[ribbon.index];
      gradient?.setAttribute('x1', String(ribbon.start[0]));
      gradient?.setAttribute('y1', String(ribbon.start[1]));
      gradient?.setAttribute('x2', String(ribbon.end[0]));
      gradient?.setAttribute('y2', String(ribbon.end[1]));
      gradient?.children[0].setAttribute('stop-color', ribbon.color);
      gradient?.children[1].setAttribute('stop-color', ribbon.endColor);
      // Paint rear turns first, so a coiled ribbon has genuine front/back overlap.
      const sibling = ribbons.current?.children[order];
      if (sibling !== segment)
        ribbons.current?.insertBefore(segment, sibling ?? null);
    });
    frame.termini.forEach(([x, y], index) => {
      const label = termini.current?.children[index];
      label?.setAttribute('x', (x + (index ? 12 : -12)).toFixed(2));
      label?.setAttribute('y', (y + 5).toFixed(2));
    });
    setState(progress === 0 ? 0 : progress === 1 ? 1 : null);
  }, []);

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => {
      setReduced(preference.matches);
      if (preference.matches) {
        const nearest = foldProgress(elapsed.current) < 0.5 ? 0 : 1;
        elapsed.current = nearest * 6000;
        draw(nearest);
      }
    };
    const visibility = () => setVisible(!document.hidden);
    motion();
    visibility();
    setReady(true);
    preference.addEventListener('change', motion);
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver(
      (entries) => setInView(entries[entries.length - 1].isIntersecting),
      { threshold: 0.1 }
    );
    if (root.current) observer.observe(root.current);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', motion);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [draw]);

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let previous: number | undefined;
    const animate = (now: number) => {
      if (previous === undefined) previous = now;
      const delta = now - previous;
      if (delta >= 1000 / 30) {
        // No catch-up jumps after a busy frame or a hidden browser tab.
        elapsed.current =
          (elapsed.current + Math.min(delta, 80)) % FOLD_CYCLE_MS;
        previous = now;
        draw(foldProgress(elapsed.current));
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [draw, running]);

  function selectState(index: number) {
    setPlaying(false);
    elapsed.current = index * 6000;
    draw(index);
  }

  return (
    <figure
      ref={root}
      className={styles.portrait}
      aria-label="Protein fold switching"
      data-research-protein
      data-animating={running}
    >
      <div className={styles.heading}>
        <span>Fold switching</span>
        <button
          type="button"
          className={styles.motion}
          disabled={!ready}
          hidden={ready && reduced}
          aria-label={playing ? 'Pause fold animation' : 'Play fold animation'}
          onClick={() => setPlaying((value) => !value)}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            {playing ? (
              <path d="M5 3v10M11 3v10" />
            ) : (
              <path d="m5 3 8 5-8 5z" />
            )}
          </svg>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>

      <svg
        className={styles.drawing}
        viewBox="0 0 480 290"
        role="img"
        aria-labelledby={`${id}-title ${id}-description`}
      >
        <title id={`${id}-title`}>One protein chain, two folds</title>
        <desc id={`${id}-description`}>
          A protein ribbon rearranges between two packed alpha helices and a
          curved beta sheet. Wide arrows show the direction of the beta strands;
          narrow loops connect the chain from N to C. This is an illustrated
          transition, not an experimental pathway.
        </desc>
        <defs>
          {initial.ribbons.map((ribbon) => (
            <linearGradient
              key={ribbon.index}
              id={`${id}-ribbon-${ribbon.index}`}
              ref={(element) => {
                gradients.current[ribbon.index] = element;
              }}
              gradientUnits="userSpaceOnUse"
              x1={ribbon.start[0]}
              y1={ribbon.start[1]}
              x2={ribbon.end[0]}
              y2={ribbon.end[1]}
            >
              <stop offset="0" stopColor={ribbon.color} />
              <stop offset="1" stopColor={ribbon.endColor} />
            </linearGradient>
          ))}
        </defs>
        <g className={styles.guides} aria-hidden="true">
          <circle cx="240" cy="148" r="117" strokeDasharray="2 8" />
          <path d="M240 22v12m0 228v12M107 148h12m242 0h12M88 42h22m-22 0v22m304-22h-22m22 0v22M88 250v-22m0 22h22m282 0h-22m22 0v-22" />
        </g>
        <path
          ref={backbone}
          className={styles.backbone}
          d={initial.path}
          aria-hidden="true"
        />
        <g ref={ribbons} className={styles.ribbons} data-fold-ribbons>
          {initial.ribbons.map((ribbon) => (
            <path
              key={ribbon.index}
              ref={(element) => {
                segments.current[ribbon.index] = element;
              }}
              data-ribbon-segment={ribbon.index}
              d={ribbon.path}
              fill={`url(#${id}-ribbon-${ribbon.index})`}
              stroke={`url(#${id}-ribbon-${ribbon.index})`}
            />
          ))}
        </g>
        <g ref={termini} className={styles.termini} aria-hidden="true">
          <text
            x={initial.termini[0][0] - 12}
            y={initial.termini[0][1] + 5}
            textAnchor="end"
          >
            N
          </text>
          <text x={initial.termini[1][0] + 12} y={initial.termini[1][1] + 5}>
            C
          </text>
        </g>
      </svg>

      <figcaption className={styles.caption}>
        <span className={styles.title}>Same sequence. Different folds.</span>
        <div
          className={styles.states}
          role="group"
          aria-label="Choose a protein fold"
        >
          {states.map((fold, index) => (
            <button
              key={fold.label}
              type="button"
              disabled={!ready}
              aria-pressed={state === index}
              onClick={() => selectState(index)}
            >
              <svg viewBox="110 32 255 230" aria-hidden="true">
                {fold.thumbnail.ribbons.map((ribbon) => (
                  <path
                    key={ribbon.index}
                    d={ribbon.path}
                    fill={ribbon.color}
                    stroke={ribbon.color}
                  />
                ))}
              </svg>
              <span>
                {fold.label}
                <small aria-hidden="true">{fold.structure}</small>
              </span>
            </button>
          ))}
          <span className={styles.exchange} aria-hidden="true">
            ⇄
          </span>
        </div>
        <div className={styles.note}>
          <span>Illustrated transition</span>
          <span>{state === null ? 'Changing fold' : states[state].label}</span>
        </div>
      </figcaption>
    </figure>
  );
}
