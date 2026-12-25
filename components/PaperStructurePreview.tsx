import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import ProjectMolecule, { type ProjectStructure } from './ProjectMolecule';
import styles from '../styles/PaperStructurePreview.module.css';

const conformations = [
  {
    model: 'gfp',
    pdb: '1EMA',
    label: 'GFP · Barrel',
    name: 'Green Fluorescent Protein Variant',
    color: '#98f5c8',
    documentName: 'GFP',
    x: 27,
    width: 61,
    y: 103,
  },
  {
    model: 'hemoglobin',
    pdb: '4HHB',
    label: 'Hemoglobin · Four Chains',
    name: 'Human Deoxyhemoglobin',
    color: '#c6afff',
    documentName: 'Hemoglobin',
    x: 85,
    width: 82,
    y: 170,
  },
  {
    model: 'ubiquitin',
    pdb: '1UBQ',
    label: 'Ubiquitin · Compact Fold',
    name: 'Human Ubiquitin',
    color: '#ffc67c',
    documentName: 'Ubiquitin',
    x: 52,
    width: 70,
    y: 237,
  },
] satisfies {
  model: ProjectStructure;
  pdb: string;
  label: string;
  name: string;
  color: string;
  documentName: string;
  x: number;
  width: number;
  y: number;
}[];
const CYCLE_MS = 10000;
const SCAN_MS = 7600;
const SCAN_TOP = 32;
const SCAN_BOTTOM = 284;
const MENTION_HEIGHT = 22;
const toolFeatures = [
  {
    key: 'references',
    title: 'Find structure references',
    short: 'Find references',
    description:
      'A scan line moves through the paper and marks protein mentions as it finds them. The matching passage stays easy to locate while the viewer follows its structure reference.',
    color: '#83efc6',
  },
  {
    key: 'structures',
    title: 'Open structures in 3D',
    short: 'Open in 3D',
    description:
      'A highlighted mention connects to its resolved structure record. The connector draws across the page as the experimental coordinates load into the interactive 3D viewer.',
    color: '#c6afff',
  },
  {
    key: 'context',
    title: 'Keep paper and structure together',
    short: 'Read in context',
    description:
      'The paper passage and its 3D structure stay side by side. Follow the text to the model, inspect the structure, and return to the same context without losing your place.',
    color: '#ffc67c',
  },
] as const;

export default function PaperStructurePreview() {
  const frame = useRef<HTMLElement>(null);
  const beam = useRef<SVGGElement>(null);
  const illustration = useRef<HTMLDivElement>(null);
  const documentFrame = useRef<HTMLDivElement>(null);
  const documentSvg = useRef<SVGSVGElement>(null);
  const [connections, setConnections] = useState<
    { path: string; head: string }[]
  >([]);
  const elapsed = useRef(0);
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  // Nothing is revealed until its full mention has passed under the scanner.
  const [phase, setPhase] = useState(0);
  const [selectedFeature, setSelectedFeature] = useState(0);
  const [interacting, setInteracting] = useState(false);
  const id = useId();
  const running = enabled && visible && tabVisible && !reduced && !interacting;
  const modelRunning = enabled && visible && tabVisible && !reduced;

  function pauseForMolecule(event: { target: EventTarget }) {
    if (
      event.target instanceof Element &&
      event.target.closest('[data-molecule]')
    )
      setInteracting(true);
  }

  useEffect(() => {
    const container = illustration.current;
    const document = documentSvg.current;
    const page = documentFrame.current;
    if (!container || !document || !page) return;
    const cards = Array.from(
      container.querySelectorAll<HTMLElement>('[data-conformation]')
    );
    const measure = () => {
      // Layout coordinates stay stable during the page's perspective/reveal
      // animations. Screen coordinates would bake that temporary transform
      // into the arrows and leave their endpoints displaced afterward.
      const width = document.clientWidth;
      const height = document.clientHeight;
      const scale = Math.min(width / 190, height / 310);
      setConnections(
        conformations.map((conformation, index) => {
          const target = cards[index];
          const x1 =
            page.offsetLeft + (width - 190 * scale) / 2 + 175 * scale + 3;
          const y1 =
            page.offsetTop +
            (height - 310 * scale) / 2 +
            conformation.y * scale;
          const x2 = target.offsetLeft - 4;
          const y2 = target.offsetTop + target.offsetHeight / 2;
          const headBase = x2 - 8;
          const middle = (x1 + headBase) / 2;
          return {
            // Join the shaft inside the filled head so its round cap cannot
            // protrude beyond the tip or leave a seam at the triangle's base.
            path: `M${x1} ${y1} C${middle} ${y1} ${middle} ${y2} ${headBase + 1} ${y2}`,
            head: `M${headBase} ${y2 - 4.5} L${x2} ${y2} L${headBase} ${y2 + 4.5} Z`,
          };
        })
      );
    };
    const observer = new ResizeObserver(measure);
    [container, page, document, ...cards].forEach((element) =>
      observer.observe(element)
    );
    measure();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setReduced(preference.matches);
    const visibility = () => setTabVisible(!document.hidden);
    motion();
    visibility();
    preference.addEventListener('change', motion);
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting);
        if (entry.isIntersecting) setEnabled(true);
      },
      { threshold: 0.15 }
    );
    if (frame.current) observer.observe(frame.current);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', motion);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  useEffect(() => {
    if (reduced) {
      // A static, already scanned example remains available for reduced motion.
      const y = conformations[0].y + MENTION_HEIGHT / 2;
      elapsed.current = ((y - SCAN_TOP) / (SCAN_BOTTOM - SCAN_TOP)) * SCAN_MS;
      beam.current?.setAttribute('transform', `translate(0 ${y})`);
      setPhase(1);
    }
    if (!running) return;
    let request = 0;
    let previous: number | null = null;
    let previousPhase: number | null = null;
    const tick = (now: number) => {
      if (previous !== null) elapsed.current += now - previous;
      previous = now;
      const cycleTime = elapsed.current % CYCLE_MS;
      const y =
        SCAN_TOP + Math.min(cycleTime / SCAN_MS, 1) * (SCAN_BOTTOM - SCAN_TOP);
      // One clock drives the beam and active protein. Reveal only after reading
      // the full label, and clear the previous cycle before scanning again.
      const next = conformations.filter(
        (conformation) => y >= conformation.y + MENTION_HEIGHT / 2
      ).length;
      if (next !== previousPhase) {
        // Commit visibility before moving the beam across a phase boundary.
        // A deferred React update can otherwise leave the previous protein
        // visible for a frame after the scanner returns to the page top.
        flushSync(() => setPhase(next));
        previousPhase = next;
      }
      beam.current?.setAttribute('transform', `translate(0 ${y.toFixed(2)})`);
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [running, reduced]);

  return (
    <figure
      ref={frame}
      className={styles.preview}
      aria-label="Paper To Structure Preview"
      data-phase={phase}
      data-scanning={running}
      data-reduced-motion={reduced}
      data-feature={toolFeatures[selectedFeature].key}
      style={
        {
          '--state-color': toolFeatures[selectedFeature].color,
        } as CSSProperties
      }
      onPointerDownCapture={pauseForMolecule}
      onWheelCapture={pauseForMolecule}
      onKeyDownCapture={pauseForMolecule}
    >
      <noscript>
        <style>{`
          .${styles.preview} .${styles.scan} { display: none; }
          .${styles.preview} [data-conformation="1EMA"],
          .${styles.preview} [data-conformation="1EMA"] .${styles.structure} {
            visibility: visible !important; opacity: 1; pointer-events: auto;
          }
        `}</style>
      </noscript>
      <figcaption className={styles.header}>
        <svg
          width="24"
          height="28"
          viewBox="0 0 24 28"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M5 2h9l5 5v18H5zM14 2v6h5M8 12h8M8 16h8M8 20h5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
        <span>From The Paper Into 3D</span>
      </figcaption>
      <div className={styles.flow} aria-label="Animation steps">
        {toolFeatures.map((feature, index) => (
          <span key={feature.key} data-active={selectedFeature === index}>
            <b>{String(index + 1).padStart(2, '0')}</b>{' '}
            {index === 0
              ? 'Find a mention'
              : index === 1
                ? 'Open the structure'
                : 'Keep reading in context'}
          </span>
        ))}
      </div>
      <div ref={illustration} className={styles.illustration}>
        <div ref={documentFrame} className={styles.documentFrame}>
          <svg
            ref={documentSvg}
            className={styles.document}
            viewBox="0 0 190 310"
            fill="none"
            role="img"
            aria-label="Publication scanned from top to bottom, finding GFP, hemoglobin, and ubiquitin mentions in the text and showing one matching structure at a time"
          >
            <defs>
              <linearGradient id={`${id}-scan`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#69d9ff" stopOpacity="0" />
                <stop offset="1" stopColor="#69d9ff" stopOpacity="0.3" />
              </linearGradient>
              <clipPath id={`${id}-page`}>
                <path d="M20 8h118l37 37v248a10 10 0 0 1-10 10H20a10 10 0 0 1-10-10V18A10 10 0 0 1 20 8Z" />
              </clipPath>
            </defs>
            <path
              d="M20 8h118l37 37v248a10 10 0 0 1-10 10H20a10 10 0 0 1-10-10V18A10 10 0 0 1 20 8Z"
              fill="var(--navy-inset)"
              stroke="#8bcfff"
              strokeWidth="2"
            />
            <path
              d="M138 8v37h37"
              stroke="#8bcfff"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M30 43h73M30 56h53"
              stroke="#c8e6ff"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M30 76h121M100 103h51M30 120h113M30 134h121M30 150h99M30 170h50M30 187h121M30 201h112M30 217h121M30 237h15M131 237h20M30 254h121M30 270h99M30 283h121"
              stroke="#7198b8"
              strokeWidth="3"
              strokeLinecap="round"
            />
            {conformations.map((conformation, index) => (
              <g
                key={conformation.pdb}
                className={styles.reference}
                data-revealed={phase === index + 1}
                style={{ '--state-color': conformation.color } as CSSProperties}
              >
                <rect
                  x={conformation.x}
                  y={conformation.y - MENTION_HEIGHT / 2}
                  width={conformation.width}
                  height={MENTION_HEIGHT}
                  rx="4"
                />
                <text
                  x={conformation.x + conformation.width / 2}
                  y={conformation.y + 4.5}
                  textAnchor="middle"
                  fontSize={conformation.documentName.length > 8 ? 11 : 13}
                  fontFamily="sans-serif"
                >
                  {conformation.documentName}
                </text>
              </g>
            ))}
            <g clipPath={`url(#${id}-page)`} className={styles.scan}>
              <g
                ref={beam}
                data-scan-beam
                transform={`translate(0 ${SCAN_TOP})`}
              >
                <rect
                  x="11"
                  y="-48"
                  width="163"
                  height="48"
                  fill={`url(#${id}-scan)`}
                />
                <path d="M11 0h163" stroke="#a9efff" strokeWidth="2" />
                <circle cx="14" r="3" fill="#e8fbff" />
                <circle cx="171" r="3" fill="#e8fbff" />
              </g>
            </g>
          </svg>
        </div>
        <svg className={styles.connections} fill="none" aria-hidden="true">
          {conformations.map((conformation, index) => {
            const connection = connections[index];
            if (!connection) return null;
            return (
              <g
                key={conformation.pdb}
                data-revealed={phase === index + 1}
                style={{ '--state-color': conformation.color } as CSSProperties}
              >
                <path d={connection.path} pathLength="1" />
                <path className={styles.arrowhead} d={connection.head} />
              </g>
            );
          })}
        </svg>
        <div className={styles.models}>
          {conformations.map((conformation, index) => {
            const revealed = phase === index + 1;
            return (
              <div
                key={conformation.model}
                className={styles.conformation}
                data-revealed={revealed}
                data-conformation={conformation.pdb}
                style={
                  {
                    '--state-color': conformation.color,
                    visibility: revealed ? 'visible' : 'hidden',
                  } as CSSProperties
                }
              >
                <div className={styles.structure}>
                  <div
                    className={styles.model}
                    role="group"
                    aria-label={`${conformation.name}, experimental coordinates from PDB ${conformation.pdb}`}
                  >
                    <ProjectMolecule
                      model={conformation.model}
                      enabled={enabled}
                      running={modelRunning && revealed}
                    />
                  </div>
                  <a
                    className={styles.stateLabel}
                    href={`https://www.rcsb.org/structure/${conformation.pdb}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`PDB ${conformation.pdb}, ${conformation.name}`}
                  >
                    <strong>{conformation.pdb} ↗</strong>
                    <span>{conformation.label}</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div
        className={styles.featureCards}
        role="group"
        aria-label="Explore paper viewer capabilities"
      >
        {toolFeatures.map((feature, index) => (
          <button
            key={feature.key}
            type="button"
            aria-pressed={selectedFeature === index}
            onClick={() => {
              setSelectedFeature(index);
              if (index === 0) {
                elapsed.current = 0;
                setPhase(0);
                setInteracting(false);
              } else {
                setPhase(2);
                beam.current?.setAttribute(
                  'transform',
                  `translate(0 ${conformations[1].y})`
                );
                setInteracting(true);
              }
            }}
          >
            <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <strong>{feature.short}</strong>
            <small>
              {index === 0
                ? 'Scan and locate'
                : index === 1
                  ? 'Resolve and inspect'
                  : 'Passage beside model'}
            </small>
          </button>
        ))}
      </div>
      <div className={styles.detail} aria-live="polite" aria-atomic="true">
        <div key={selectedFeature} className={styles.detailContent}>
          <h3>{toolFeatures[selectedFeature].title}</h3>
          <p>{toolFeatures[selectedFeature].description}</p>
        </div>
      </div>
    </figure>
  );
}
