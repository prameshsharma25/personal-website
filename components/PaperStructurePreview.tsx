import { useEffect, useRef, useState } from 'react';
import ProjectMolecule from './ProjectMolecule';
import styles from '../styles/PaperStructurePreview.module.css';

export default function PaperStructurePreview() {
  const frame = useRef<HTMLElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);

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

  return (
    <figure
      ref={frame}
      className={styles.preview}
      aria-label="RfaH Structure Preview"
    >
      <div className={styles.header}>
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
      </div>
      <div
        className={styles.model}
        role="img"
        aria-label="Experimental 3D structure of the RfaH C terminal domain, beta barrel state, PDB 2LCL, NMR model 1"
      >
        <ProjectMolecule
          model="rfahBeta"
          enabled={enabled}
          running={playing && visible && tabVisible}
        />
      </div>
      <figcaption className={styles.caption}>
        <div>
          <strong>RfaH · β Barrel</strong>
          <span>Experimental Coordinates · NMR Model 1</span>
        </div>
        <div className={styles.controls}>
          <a
            href="https://www.rcsb.org/structure/2LCL"
            target="_blank"
            rel="noreferrer"
          >
            PDB 2LCL ↗
          </a>
          <button
            type="button"
            disabled={!enabled || reduced}
            onClick={() => setPlaying((value) => !value)}
            aria-pressed={playing && !reduced}
          >
            {reduced
              ? 'Rotation Paused'
              : playing
                ? 'Pause Rotation'
                : 'Resume Rotation'}
          </button>
        </div>
      </figcaption>
    </figure>
  );
}
