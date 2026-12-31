import { useEffect, useId, useState } from 'react';
import contacts from '../data/ubiquitin-contacts.json';
import styles from '../styles/ComputationStudy.module.css';

const size = contacts.residueNumbers.length;
const mapPath = contacts.contacts
  .map(([i, j]) => `M${j} ${i}h1v1h-1z`)
  .join('');
const neighbors = contacts.residueNumbers.map((_, index) =>
  contacts.contacts.filter(([i]) => i === index).map(([, j]) => j)
);

/** An explorable view of the site's calculated 1UBQ contact data. */
export default function ComputationStudy() {
  const id = useId();
  const [selected, setSelected] = useState(22);
  const [interactive, setInteractive] = useState(false);
  const nearby = neighbors[selected];
  const residue = contacts.residueNumbers[selected];

  useEffect(() => setInteractive(true), []);

  return (
    <figure className={styles.study} data-computation-study>
      <figcaption className={styles.heading}>
        <span>Finding patterns</span>
        <a href={contacts.source} target="_blank" rel="noopener noreferrer">
          Ubiquitin · 1UBQ ↗
        </a>
      </figcaption>
      <div className={styles.visual}>
        <div className={styles.matrix}>
          <svg
            viewBox="-9 -7 88 88"
            role="img"
            aria-label={`Protein contact map: amino acid ${residue} has ${nearby.length} nearby partners. The highlighted row shows its contacts.`}
            aria-describedby={`${id}-method`}
          >
            <desc id={`${id}-method`}>
              Calculated from PDB 1UBQ: alpha-carbon pairs within{' '}
              {contacts.cutoffAngstrom} angstroms, at least{' '}
              {contacts.minimumSequenceSeparation} positions apart in the
              sequence.
            </desc>
            <rect
              x="0"
              y="0"
              width={size}
              height={size}
              fill="#f6f8f7"
              stroke="#91afc4"
              strokeWidth="0.35"
            />
            {[8, 16, 24, 32, 40, 48, 56, 64, 72].map((n) => (
              <path
                key={n}
                d={`M${n} 0v${size}M0 ${n}h${size}`}
                stroke="#d4e0e7"
                strokeWidth="0.25"
              />
            ))}
            <path
              d={`M0 0l${size} ${size}`}
              stroke="#a5bccd"
              strokeWidth="0.4"
              strokeDasharray="0.8 1.1"
            />
            <path d={mapPath} fill="#5e8cac" />
            <rect
              x="0"
              y={selected - 0.2}
              width={size}
              height="1.4"
              fill="#174d7d"
              fillOpacity="0.1"
              stroke="#245b8b"
              strokeWidth="0.2"
            />
            {nearby.map((index) => (
              <rect
                key={index}
                x={index - 0.15}
                y={selected - 0.15}
                width="1.3"
                height="1.3"
                fill="#123f64"
              />
            ))}
            <path d={`M-3 ${selected - 0.8}l1.6 1.3-1.6 1.3z`} fill="#174d7d" />
            <g fill="#52718a" fontSize="3.3" fontFamily="monospace">
              <text x="0" y="-2.6">
                1
              </text>
              <text x="38" y="-2.6" textAnchor="middle">
                Amino acid
              </text>
              <text x="76" y="-2.6" textAnchor="end">
                76
              </text>
              <text x="-4.3" y="3" textAnchor="end">
                1
              </text>
              <text x="-4.3" y="76" textAnchor="end">
                76
              </text>
            </g>
          </svg>
        </div>
        <div className={styles.readout}>
          <span className={styles.readoutLabel}>Amino acid</span>
          <strong className={styles.residue}>
            {String(residue).padStart(2, '0')}
          </strong>
          <span className={styles.connection} aria-hidden="true" />
          <strong className={styles.count}>{nearby.length}</strong>
          <span className={styles.readoutLabel}>
            nearby {nearby.length === 1 ? 'partner' : 'partners'}
          </span>
        </div>
      </div>
      <div className={styles.controls}>
        <label htmlFor={`${id}-residue`}>
          Explore the chain
          <span>
            {residue} / {size}
          </span>
        </label>
        <input
          id={`${id}-residue`}
          type="range"
          min="1"
          max={size}
          value={selected + 1}
          disabled={!interactive}
          aria-valuetext={`Amino acid ${residue}, ${nearby.length} nearby ${nearby.length === 1 ? 'partner' : 'partners'}`}
          aria-describedby={`${id}-description`}
          onChange={(event) => setSelected(Number(event.target.value) - 1)}
        />
      </div>
      <div id={`${id}-description`} className={styles.description}>
        <span className={styles.legend} aria-hidden="true" />
        <span>Blue marks show nearby parts of the folded protein.</span>
      </div>
    </figure>
  );
}
