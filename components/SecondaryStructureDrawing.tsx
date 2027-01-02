import { useId } from 'react';
import styles from '../styles/ProteinStructureHierarchy.module.css';

const round = (value: number) => Number(value.toFixed(3));
const turns = 4.5;
const segmentCount = 216;

// Project one continuous coiled backbone, then draw its far surfaces first.
// Rounding both coordinates and depth keeps server and browser output identical.
function helixPoint(t: number) {
  const angle = t * Math.PI * 2 - Math.PI / 2;
  const dx = 94 / (Math.PI * 2) - 32 * Math.sin(angle);
  const dy = 46 * Math.cos(angle);
  const length = Math.hypot(dx, dy);
  const depth = Math.cos(angle);
  const width = 9 + (depth + 1) * 2;
  const x = 90 + t * 94 + 32 * Math.cos(angle);
  const y = 110 + 46 * Math.sin(angle);
  return {
    x: round(x),
    y: round(y),
    depth: round(depth),
    left: `${round(x - (dy / length) * width)},${round(y + (dx / length) * width)}`,
    right: `${round(x + (dy / length) * width)},${round(y - (dx / length) * width)}`,
  };
}
const helix = Array.from({ length: segmentCount }, (_, i) => {
  const a = helixPoint((i / segmentCount) * turns);
  const b = helixPoint(((i + 1) / segmentCount) * turns);
  const depth = helixPoint(((i + 0.5) / segmentCount) * turns).depth;
  const light = (depth + 1) / 2;
  return {
    i,
    depth,
    points: `${a.left} ${b.left} ${b.right} ${a.right}`,
    edges: `M${a.left} L${b.left} M${a.right} L${b.right}`,
    color: `rgb(${Math.round(39 + light * 73)}, ${Math.round(105 + light * 81)}, ${Math.round(111 + light * 77)})`,
  };
}).sort((a, b) => a.depth - b.depth || a.i - b.i);
const helixStart = helixPoint(0);
const helixEnd = helixPoint(turns);
const pleats = Array.from({ length: 9 }, (_, i) => ({
  x: 95 + i * 50,
  y: round(6 * Math.sin((i * Math.PI) / 2)),
}));
const strandOutline = [
  `M${pleats.map((p) => `${p.x},${p.y - 11}`).join(' L')}`,
  'L495,-23 L545,0 L495,23 L495,11',
  ...pleats
    .slice(0, -1)
    .reverse()
    .map((p) => `L${p.x},${p.y + 11}`),
  'Z',
].join(' ');
const pleatY = (x: number) => 6 * Math.sin(((x - 95) / 50) * (Math.PI / 2));

export default function SecondaryStructureDrawing() {
  const id = useId();
  return (
    <figure className={styles.secondaryDrawing}>
      <section
        className={styles.secondaryPanel}
        aria-labelledby={`${id}-helix-heading`}
      >
        <header className={styles.secondaryHeading}>
          <h4 id={`${id}-helix-heading`}>Alpha helix</h4>
          <p>One stretch of backbone coils into a spiral.</p>
        </header>
        <svg
          viewBox="0 0 640 220"
          role="img"
          aria-labelledby={`${id}-helix-title ${id}-helix-description`}
        >
          <title id={`${id}-helix-title`}>A coiled alpha helix</title>
          <desc id={`${id}-helix-description`}>
            One continuous teal ribbon winds around a central axis. Darker
            surfaces pass behind the brighter front turns. A solid curved
            backbone extends from the helix into a connecting loop.
          </desc>
          <defs>
            <radialGradient id={`${id}-shadow`}>
              <stop stopColor="#317875" stopOpacity="0.13" />
              <stop offset="1" stopColor="#317875" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse
            cx="308"
            cy="176"
            rx="245"
            ry="19"
            fill={`url(#${id}-shadow)`}
          />
          <path
            className={styles.backboneLoop}
            d={`M45 78 C62 78 68 64 ${helixStart.x} ${helixStart.y}`}
          />
          <path
            className={styles.backboneLoop}
            d={`M${helixEnd.x} ${helixEnd.y} C548 160 592 176 598 143 C602 123 583 116 575 124`}
          />
          {helix.map((part) => (
            <g key={part.i}>
              <polygon
                points={part.points}
                fill={part.color}
                stroke={part.color}
                strokeWidth="0.6"
                strokeLinejoin="round"
              />
              <path
                d={part.edges}
                fill="none"
                stroke="#215d64"
                strokeOpacity="0.45"
                strokeWidth="0.8"
              />
            </g>
          ))}
          <path className={styles.callout} d="M583 171 V194 H546" />
          <text
            className={styles.diagramSmall}
            x="540"
            y="200"
            textAnchor="end"
          >
            connecting loop
          </text>
        </svg>
      </section>

      <section
        className={`${styles.secondaryPanel} ${styles.sheetPanel}`}
        aria-labelledby={`${id}-sheet-heading`}
      >
        <header className={styles.secondaryHeading}>
          <h4 id={`${id}-sheet-heading`}>Beta sheet</h4>
          <p>Extended strands form a pleated sheet.</p>
        </header>
        <svg
          viewBox="0 0 640 220"
          role="img"
          aria-labelledby={`${id}-sheet-title ${id}-sheet-description`}
        >
          <title id={`${id}-sheet-title`}>An antiparallel beta sheet</title>
          <desc id={`${id}-sheet-description`}>
            Three gold pleated ribbons run side by side, with arrowheads
            alternating right, left, and right. Solid loops join the strands.
            Dashed blue lines between adjacent strands show hydrogen bonds.
            Arrows follow the backbone from the N terminus toward the C
            terminus.
          </desc>
          <defs>
            <linearGradient
              id={`${id}-sheet-light`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop stopColor="#ffe1a0" />
              <stop offset="0.48" stopColor="#efc16d" />
              <stop offset="1" stopColor="#d89e47" />
            </linearGradient>
          </defs>
          <path
            className={styles.sheetLoop}
            d="M545 42 C609 42 609 107 545 107 M95 107 C31 107 31 172 95 172"
          />
          {[145, 245, 345, 445].map((x) => (
            <path
              key={x}
              className={styles.bondLine}
              d={`M${x} ${round(42 + pleatY(x) + 12)} V${round(107 + pleatY(640 - x) - 12)} M${x} ${round(107 + pleatY(640 - x) + 12)} V${round(172 + pleatY(x) - 12)}`}
            />
          ))}
          {[42, 107, 172].map((y, row) => (
            <g
              key={y}
              transform={
                row === 1
                  ? `translate(640 ${y}) scale(-1 1)`
                  : `translate(0 ${y})`
              }
            >
              <path
                d={strandOutline}
                fill={`url(#${id}-sheet-light)`}
                stroke="#a67432"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              {pleats.slice(0, -1).map((a, i) => {
                const b = pleats[i + 1];
                return (
                  <polygon
                    key={i}
                    points={`${a.x},${a.y - 10.5} ${b.x},${b.y - 10.5} ${b.x},${b.y + 10.5} ${a.x},${a.y + 10.5}`}
                    fill={i % 4 < 2 ? '#fff5d6' : '#99601c'}
                    opacity={i % 4 < 2 ? '0.32' : '0.14'}
                  />
                );
              })}
              <path
                d="M495 -23 L545 0 L495 23"
                fill="none"
                stroke="#a67432"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </g>
          ))}
          <text className={styles.terminus} x="76" y="48" textAnchor="end">
            N
          </text>
          <text className={styles.terminus} x="563" y="178">
            C
          </text>
        </svg>
        <p className={styles.diagramNote}>
          Arrows show chain direction (N → C). Antiparallel arrangement shown.
        </p>
      </section>
      <figcaption className={styles.secondaryLegend}>
        <span>
          <i aria-hidden="true" />
          Hydrogen bonds
        </span>
        <span>Schematic · not to scale</span>
      </figcaption>
    </figure>
  );
}
