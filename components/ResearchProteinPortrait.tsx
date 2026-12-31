import { useEffect, useRef, useState } from 'react';
import ProjectMolecule from './ProjectMolecule';
import styles from '../styles/ResearchProteinPortrait.module.css';

export default function ResearchProteinPortrait() {
  const root = useRef<HTMLElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setEnabled(true);
          observer.disconnect();
        }
      },
      { rootMargin: '150px' }
    );
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  return (
    <figure
      ref={root}
      className={styles.portrait}
      aria-label="Lysozyme protein structure"
      data-research-protein
    >
      <div className={styles.structure}>
        <ProjectMolecule
          model="annotationLysozyme"
          enabled={enabled}
          running={false}
          fitToViewport
          zoomFactor={1.3}
          onReadyChange={setReady}
        />
      </div>
      <figcaption className={styles.caption}>
        <span className={styles.title}>Folded in three dimensions</span>
        <div className={styles.details}>
          <a
            href="https://www.rcsb.org/structure/1LYZ"
            target="_blank"
            rel="noopener noreferrer"
          >
            Lysozyme · PDB 1LYZ <span aria-hidden="true">↗</span>
          </a>
          <span>{ready ? 'Drag to rotate' : 'Experimental structure'}</span>
        </div>
      </figcaption>
    </figure>
  );
}
