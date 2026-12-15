import { useEffect, useRef, useState } from 'react';
import ProjectMolecule from './ProjectMolecule';
import contacts from '../data/ubiquitin-contacts.json';
import styles from '../styles/ToolsStructureStudy.module.css';

const mapPath = contacts.contacts
  .map(([i, j]) => `M${i} ${j}h1v1h-1z`)
  .join('');

/** A real structure and its calculated contacts, rather than a generic tool icon. */
export default function ToolsStructureStudy({
  className = '',
}: {
  className?: string;
}) {
  const root = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (entry.isIntersecting) setEnabled(true);
    });
    if (root.current) observer.observe(root.current);
    const visibility = () => setPageVisible(!document.hidden);
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  return (
    <figure
      ref={root}
      className={`${styles.study} ${className}`}
      aria-label="Ubiquitin structure and contact map"
    >
      <figcaption className={styles.caption}>
        <a href={contacts.source} target="_blank" rel="noreferrer">
          Ubiquitin <span>1UBQ ↗</span>
        </a>
        <span className={styles.residueCount}>76 residues</span>
      </figcaption>
      <div className={styles.molecule}>
        <ProjectMolecule
          model="toolsUbiquitin"
          enabled={enabled}
          running={visible && pageVisible}
          fitToViewport
        />
      </div>
      <svg
        className={styles.connection}
        viewBox="0 0 400 320"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="157" cy="149" r="4" fill="var(--bg)" />
        <path d="M161 149h31l34 44h28m-5-4 5 4-5 4" />
      </svg>
      <div className={styles.structureLabel}>
        <span className={styles.index}>01</span>
        <span>3D structure</span>
      </div>
      <div className={styles.map}>
        <div className={styles.mapHeading}>
          <span className={styles.index}>02</span> Contact map
        </div>
        <svg
          viewBox="-8 -8 92 92"
          role="img"
          aria-label="Ubiquitin contact map. Blue squares mark alpha-carbon pairs within 8 angstroms, excluding residues fewer than three positions apart in the sequence."
        >
          <rect
            x="-0.5"
            y="-0.5"
            width="77"
            height="77"
            fill="var(--bg)"
            stroke="#7b9fbd"
            strokeWidth=".5"
          />
          {[19, 38, 57].map((n) => (
            <path
              key={n}
              d={`M${n} 0v76M0 ${n}h76`}
              stroke="#c5d6e2"
              strokeWidth=".4"
            />
          ))}
          <path
            d="M0 0l76 76"
            stroke="#a8c1d4"
            strokeWidth=".5"
            strokeDasharray="1 2"
          />
          <path d={mapPath} fill="#28649b" />
          <g fill="#4c6b83" fontSize="5" fontFamily="sans-serif">
            <text x="0" y="-3">
              1
            </text>
            <text x="76" y="-3" textAnchor="end">
              76
            </text>
            <text x="-3" y="4" textAnchor="end">
              1
            </text>
            <text x="-3" y="76" textAnchor="end">
              76
            </text>
          </g>
        </svg>
        <p>Cα pairs within 8 Å</p>
      </div>
    </figure>
  );
}
