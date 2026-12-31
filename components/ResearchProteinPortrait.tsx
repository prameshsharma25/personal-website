import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  alternativeFold,
  chainPath,
  FOLD_CYCLE_MS,
  foldedChain,
  foldProgress,
  groundFold,
} from '../lib/fold-switch-illustration';
import styles from '../styles/ResearchProteinPortrait.module.css';

const states = [
  { label: 'Ground state', path: chainPath(groundFold) },
  { label: 'Alternative state', path: chainPath(alternativeFold) },
] as const;

export default function ResearchProteinPortrait() {
  const id = useId();
  const root = useRef<HTMLElement>(null);
  const backbone = useRef<SVGPathElement>(null);
  const residues = useRef<SVGGElement>(null);
  const termini = useRef<SVGGElement>(null);
  const sheet = useRef<SVGGElement>(null);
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
    const points = foldedChain(progress);
    backbone.current?.setAttribute('d', chainPath(points));
    points.forEach(([x, y], index) => {
      const dot = residues.current?.children[index];
      dot?.setAttribute('cx', x.toFixed(2));
      dot?.setAttribute('cy', y.toFixed(2));
    });
    [points[0], points[points.length - 1]].forEach(([x, y], index) => {
      const label = termini.current?.children[index];
      label?.setAttribute('x', (x + (index ? 12 : -12)).toFixed(2));
      label?.setAttribute('y', (y + 5).toFixed(2));
    });
    sheet.current?.setAttribute(
      'opacity',
      String(Math.max(0, (progress - 0.86) / 0.14))
    );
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
          A continuous chain rearranges between a coiled ground state and a
          sheet-like alternative state. The dots keep their order as the shape
          changes. This is an illustrated transition, not an experimental
          pathway.
        </desc>
        <g className={styles.guides} aria-hidden="true">
          <circle cx="240" cy="148" r="117" strokeDasharray="2 8" />
          <path d="M240 22v12m0 228v12M107 148h12m242 0h12M88 42h22m-22 0v22m304-22h-22m22 0v22M88 250v-22m0 22h22m282 0h-22m22 0v-22" />
        </g>
        <path ref={backbone} className={styles.backbone} d={states[0].path} />
        <g ref={residues} className={styles.residues}>
          {groundFold.map(([x, y], index) => (
            <circle
              key={index}
              cx={x}
              cy={y}
              r={index === 0 || index === groundFold.length - 1 ? 4.5 : 3}
              className={index % 9 < 3 ? styles.markedResidue : undefined}
            />
          ))}
        </g>
        <g
          ref={sheet}
          className={styles.strandTips}
          opacity="0"
          aria-hidden="true"
        >
          <path d="m119 93 9-14 9 14m56 108 9 14 9-14m56-108 9-14 9 14m56 108 9 14 9-14" />
        </g>
        <g ref={termini} className={styles.termini} aria-hidden="true">
          <text x="107" y="239" textAnchor="end">
            N
          </text>
          <text x="369" y="239">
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
              <svg viewBox="72 28 336 236" aria-hidden="true">
                <path d={fold.path} />
              </svg>
              <span>{fold.label}</span>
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
