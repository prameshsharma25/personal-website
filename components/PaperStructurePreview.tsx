import featureStyles from '../styles/ToolFeatureCards.module.css';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import ProjectMolecule, { type ProjectStructure } from './ProjectMolecule';
import ToolPreviewFeatureSymbol, {
  type ToolPreviewFeatureSymbolName,
} from './ToolPreviewFeatureSymbol';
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
function layoutPosition(element: HTMLElement, ancestor: HTMLElement) {
  let left = 0;
  let top = 0;
  let current: HTMLElement | null = element;
  while (current && current !== ancestor) {
    left += current.offsetLeft;
    top += current.offsetTop;
    current = current.offsetParent as HTMLElement | null;
  }
  return { left, top };
}
const toolFeatures = [
  {
    key: 'references',
    icon: 'search',
    title: 'Find Structure References',
    short: 'Find references',
    description:
      'Follow the scan across the paper. Protein mentions reveal matched structures and their PDB identifiers when found.',
    color: '#c4cafb',
  },
  {
    key: 'structures',
    icon: 'model',
    title: 'Open Structures In 3D',
    short: 'Open in 3D',
    description:
      'Open a matched protein in the 3D viewer. Rotate its model and follow the linked PDB record without leaving the paper.',
    color: '#d8c4f7',
  },
  {
    key: 'context',
    icon: 'context',
    title: 'Keep Paper And Structure Together',
    short: 'Read in context',
    description:
      'Keep the source sentence and its structure together. Return from the model to the paper, with related figures and captions in view.',
    color: '#f7bdd1',
  },
] satisfies {
  key: string;
  icon: ToolPreviewFeatureSymbolName;
  title: string;
  short: string;
  description: string;
  color: string;
}[];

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
  const [preview, setPreview] = useState<number | null>(null);
  const activeFeature = preview ?? selectedFeature;
  const [interacting, setInteracting] = useState(false);
  const id = useId();
  const running = enabled && visible && tabVisible && !reduced && !interacting;
  const modelRunning = enabled && visible && tabVisible && !reduced;

  function showFeature(index: number) {
    if (index === 0) {
      const y = reduced ? conformations[0].y + MENTION_HEIGHT / 2 : SCAN_TOP;
      elapsed.current = ((y - SCAN_TOP) / (SCAN_BOTTOM - SCAN_TOP)) * SCAN_MS;
      beam.current?.setAttribute('transform', `translate(0 ${y})`);
      setPhase(reduced ? 1 : 0);
      setInteracting(false);
    } else {
      setPhase(2);
      beam.current?.setAttribute(
        'transform',
        `translate(0 ${conformations[1].y})`
      );
      setInteracting(true);
    }
  }

  function previewFeature(index: number | null) {
    setPreview(index);
    const next = index ?? selectedFeature;
    if (next !== activeFeature) showFeature(next);
  }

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
      const pagePosition = layoutPosition(page, container);
      setConnections(
        conformations.map((conformation, index) => {
          const target = cards[index];
          const x1 =
            pagePosition.left + (width - 190 * scale) / 2 + 175 * scale + 3;
          const y1 =
            pagePosition.top +
            (height - 310 * scale) / 2 +
            conformation.y * scale;
          const targetPosition = layoutPosition(target, container);
          const x2 = targetPosition.left - 4;
          const y2 = targetPosition.top + target.offsetHeight / 2;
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
      data-feature={toolFeatures[activeFeature].key}
      style={
        {
          '--state-color': toolFeatures[activeFeature].color,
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
        <span>From The Paper Into 3D</span>
      </figcaption>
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
                  fontFamily="var(--font-body), Arial, sans-serif"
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
            className={featureStyles.card}
            style={{ '--tone': feature.color } as CSSProperties}
            data-symbol={feature.icon}
            aria-pressed={selectedFeature === index}
            aria-controls={`${id}-detail`}
            data-active={activeFeature === index}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') previewFeature(index);
            }}
            onPointerLeave={() => previewFeature(null)}
            onFocus={() => previewFeature(index)}
            onBlur={() => previewFeature(null)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') previewFeature(null);
            }}
            onClick={() => {
              setSelectedFeature(index);
              setPreview(null);
              showFeature(index);
            }}
          >
            <span className={styles.featureSymbol}>
              <ToolPreviewFeatureSymbol name={feature.icon} />
            </span>
            <strong>{feature.short}</strong>
          </button>
        ))}
      </div>
      <div
        id={`${id}-detail`}
        className={styles.detail}
        aria-live="polite"
        aria-atomic="true"
      >
        <div key={activeFeature} className={styles.detailContent}>
          <h3>{toolFeatures[activeFeature].title}</h3>
          <p>{toolFeatures[activeFeature].description}</p>
        </div>
      </div>
    </figure>
  );
}
