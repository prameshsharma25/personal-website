import { useEffect, useId, useRef, useState } from 'react';
import ProjectMolecule, { type MolecularStyleLayer } from './ProjectMolecule';
import styles from '../styles/AmyloidStructurePreview.module.css';

type Topic = 'geometry' | 'packing' | 'energetics';
const topics: Topic[] = ['geometry', 'packing', 'energetics'];
const cartoon = (color: string) => ({ color, thickness: 0.5, arrows: true });
const subdued: MolecularStyleLayer = {
  selection: {},
  style: { cartoon: cartoon('#335d7a') },
};
const callouts: Record<
  Topic,
  {
    label: string;
    heading: string;
    description: string;
    legend: string;
    measures: string[];
    layers: MolecularStyleLayer[];
  }
> = {
  geometry: {
    label: 'Geometry',
    heading: 'How The Layers Stack',
    description:
      'Follow two neighboring chains through the fibril. The analysis checks repeat spacing, twist, and backbone hydrogen bonds.',
    legend: 'Neighboring Chains C And D',
    measures: ['Repeat Spacing', 'Twist', 'Hydrogen Bonds'],
    layers: [
      subdued,
      { selection: { chain: 'C' }, style: { cartoon: cartoon('#8cd9ff') } },
      { selection: { chain: 'D' }, style: { cartoon: cartoon('#c1adff') } },
    ],
  },
  packing: {
    label: 'Packing',
    heading: 'Where Side Chains Meet',
    description:
      'Explore residues 30 to 40 across the assembly, with side chains on C and I. The analysis measures buried surface area, solvent exposure, and steric clashes.',
    legend: 'Residues 30 To 40 · Side Chains On C And I',
    measures: ['Buried Area', 'Solvent Exposure', 'Clashes'],
    layers: [
      subdued,
      {
        selection: { resi: ['30-40'] },
        style: { cartoon: cartoon('#75e5ce') },
      },
      {
        selection: { chain: ['C', 'I'], resi: ['30-40'] },
        style: {
          cartoon: cartoon('#75e5ce'),
          stick: { color: '#75e5ce', radius: 0.17 },
        },
      },
    ],
  },
  energetics: {
    label: 'Energetics',
    heading: 'The Chemistry Of Burial',
    description:
      'Hydrophobic residues 17 to 21 appear in gold; Asp23 and Lys28 appear in pink. The analysis estimates energy contributions from changes in solvent exposure.',
    legend: 'Colors Show Residue Chemistry, Not Energy Scores',
    measures: ['Solvation Energy', 'Residue Contributions'],
    layers: [
      subdued,
      {
        selection: { resi: ['17-21'] },
        style: { cartoon: cartoon('#ffd07b') },
      },
      { selection: { resi: [23, 28] }, style: { cartoon: cartoon('#f49bd9') } },
      {
        selection: { chain: ['C', 'I'], resi: [23, 28] },
        style: {
          cartoon: cartoon('#f49bd9'),
          stick: { color: '#f49bd9', radius: 0.2 },
        },
      },
    ],
  },
};

function TopicIcon({ topic }: { topic: Topic }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {topic === 'geometry' && (
        <path d="m3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5M3 16l9 5 9-5" />
      )}
      {topic === 'packing' && (
        <>
          <circle cx="8" cy="8" r="4" />
          <circle cx="16" cy="8" r="4" />
          <circle cx="12" cy="15" r="4" />
        </>
      )}
      {topic === 'energetics' && <path d="m14 2-9 12h6l-1 8 9-13h-6l1-7Z" />}
    </svg>
  );
}

export default function AmyloidStructurePreview() {
  const frame = useRef<HTMLElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [selected, setSelected] = useState<Topic>('geometry');
  const [preview, setPreview] = useState<Topic | null>(null);
  const active = preview || selected;
  const detail = callouts[active];
  const id = useId();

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
      { threshold: 0.1 }
    );
    if (frame.current) observer.observe(frame.current);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', motion);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  return (
    <figure
      ref={frame}
      className={styles.preview}
      aria-label="Amyloid Structure Preview"
      data-topic={active}
    >
      <figcaption className={styles.header}>
        <div>
          <span className={styles.eyebrow}>Inside An Amyloid Fibril</span>
          <strong>
            Aβ40 <span>/</span> 2LMN
          </strong>
        </div>
        <a
          href="https://www.rcsb.org/structure/2LMN"
          target="_blank"
          rel="noreferrer"
          aria-label="PDB 2LMN Source"
        >
          PDB 2LMN ↗
        </a>
      </figcaption>
      <div className={styles.scene}>
        <div className={styles.halo} aria-hidden="true" />
        <div
          className={styles.model}
          role="img"
          aria-label="Experimental amyloid beta 40 fibril, PDB 2LMN, first deposited model with all twelve chains"
        >
          <ProjectMolecule
            model="amyloid1"
            enabled={enabled}
            running={playing && visible && tabVisible && !preview}
            layers={detail.layers}
          />
        </div>
        <span className={styles.modelTag}>
          Experimental Coordinates · Model 1
        </span>
      </div>
      <div
        className={styles.callouts}
        role="group"
        aria-label="Explore Amyloid Features"
      >
        {topics.map((topic) => (
          <button
            key={topic}
            type="button"
            data-tone={topic}
            aria-pressed={selected === topic}
            aria-controls={`${id}-detail`}
            data-active={active === topic}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') setPreview(topic);
            }}
            onPointerLeave={() => setPreview(null)}
            onFocus={() => setPreview(topic)}
            onBlur={() => setPreview(null)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setPreview(null);
            }}
            onClick={() => {
              setSelected(topic);
              setPreview(null);
            }}
          >
            <TopicIcon topic={topic} />
            <span>{callouts[topic].label}</span>
          </button>
        ))}
      </div>
      <div
        id={`${id}-detail`}
        className={styles.detail}
        aria-live="polite"
        aria-atomic="true"
      >
        <div key={active} className={styles.detailContent}>
          <h3>{detail.heading}</h3>
          <p>{detail.description}</p>
          <ul aria-label="Related Analysis Metrics">
            {detail.measures.map((measure) => (
              <li key={measure}>{measure}</li>
            ))}
          </ul>
          <p className={styles.legend}>
            <span aria-hidden="true" />
            {detail.legend}
          </p>
        </div>
      </div>
      <div className={styles.footer}>
        <p>Hover Or Tap To Explore</p>
        <button
          type="button"
          disabled={!enabled || reduced}
          aria-pressed={playing && !reduced}
          onClick={() => setPlaying((value) => !value)}
        >
          {reduced
            ? 'Rotation Paused'
            : playing
              ? 'Pause Rotation'
              : 'Resume Rotation'}
        </button>
      </div>
      <p className={styles.fallback}>
        Structure Poster · Interactive Highlights Require 3D
      </p>
    </figure>
  );
}
