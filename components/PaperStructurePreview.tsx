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
      <div className={styles.illustration}>
        <svg
          className={styles.document}
          viewBox="0 0 150 220"
          fill="none"
          role="img"
          aria-label="Publication With A Highlighted Structure Reference"
        >
          <path
            d="M17 7h91l27 28v168a10 10 0 0 1-10 10H17a10 10 0 0 1-10-10V17A10 10 0 0 1 17 7Z"
            fill="#102b45"
            stroke="#8bcfff"
            strokeWidth="2"
          />
          <path
            d="M108 7v28h27"
            stroke="#8bcfff"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M27 46h58M27 57h44"
            stroke="#c8e6ff"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M27 79h86M27 90h78M27 101h86M27 164h86M27 175h68M27 186h80"
            stroke="#7198b8"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <rect
            x="23"
            y="115"
            width="95"
            height="31"
            rx="6"
            fill="#b7a2ff"
            fillOpacity="0.16"
            stroke="#c7b5ff"
          />
          <text
            x="70"
            y="135"
            textAnchor="middle"
            fill="#e2d7ff"
            fontSize="12"
            fontFamily="sans-serif"
          >
            PDB 2OUG
          </text>
        </svg>
        <svg
          className={styles.connection}
          viewBox="0 0 50 28"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3 14h40m-9-9 9 9-9 9"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div
          className={styles.model}
          role="img"
          aria-label="Experimental 3D crystal structure of RfaH, PDB 2OUG, chain A"
        >
          <ProjectMolecule
            model="paperRfah"
            enabled={enabled}
            running={playing && visible && tabVisible}
          />
        </div>
      </div>
      <figcaption className={styles.caption}>
        <div>
          <strong>RfaH · Crystal Structure</strong>
          <span>Chain A · Experimental Coordinates · 2.10 Å</span>
        </div>
        <div className={styles.controls}>
          <a
            href="https://www.rcsb.org/structure/2OUG"
            target="_blank"
            rel="noreferrer"
          >
            PDB 2OUG ↗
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
