import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import ProjectMolecule from './ProjectMolecule';
import styles from '../styles/MolecularScaleStudy.module.css';

export default function MolecularScaleStudy() {
  const root = useRef<HTMLElement>(null);
  const anatomy = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const [proteinReady, setProteinReady] = useState(false);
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
  useEffect(() => {
    if (!enabled || !anatomy.current) return;
    let cancelled = false;
    let scene: { dispose: () => void } | undefined;
    import('../lib/molecular-scale-scene')
      .then(({ mountScaleAnatomy }) => {
        if (cancelled || !anatomy.current) return;
        scene = mountScaleAnatomy(
          anatomy.current,
          () => {
            if (!cancelled) setReady(true);
          },
          () => {
            if (!cancelled) {
              setReady(false);
              scene?.dispose();
            }
          }
        );
      })
      .catch(() => {
        if (!cancelled) setReady(false);
      });
    return () => {
      cancelled = true;
      scene?.dispose();
    };
  }, [enabled]);
  return (
    <figure
      ref={root}
      className={styles.study}
      aria-label="From a protein to a human life"
      data-scale-study
    >
      <div className={styles.scenes}>
        <div className={styles.protein}>
          <ProjectMolecule
            model="pyruvateKinase"
            enabled={enabled}
            running={false}
            fitToViewport
            onReadyChange={setProteinReady}
          />
        </div>
        <div className={styles.anatomy} data-ready={ready}>
          <Image
            unoptimized
            src="/images/biology/cell-to-person.webp"
            alt=""
            width="600"
            height="430"
            className={styles.poster}
          />
          <div
            ref={anatomy}
            className={styles.canvas}
            tabIndex={ready ? 0 : undefined}
            role="group"
            aria-label="Red blood cell and vascular figure. Drag the cell or use arrow keys to rotate it. Home resets it."
          />
        </div>
        <div className={styles.connectorOne} aria-hidden="true">
          <span />↗
        </div>
        <div className={styles.connectorTwo} aria-hidden="true">
          <span />↗
        </div>
      </div>
      <figcaption className={styles.labels}>
        <div>
          <span>Molecular scale</span>
          <strong>Pyruvate kinase</strong>
        </div>
        <div>
          <span>Cellular scale</span>
          <strong>Red blood cells</strong>
        </div>
        <div>
          <span>Human scale</span>
          <strong>A whole life</strong>
        </div>
      </figcaption>
      <div className={styles.footnote}>
        <span>
          {proteinReady && ready
            ? 'Drag the protein or cell to explore'
            : 'From molecular structure to a human life'}
        </span>
        <a
          href="https://www.rcsb.org/structure/2VGB"
          target="_blank"
          rel="noopener noreferrer"
        >
          Protein · PDB 2VGB ↗
        </a>
      </div>
    </figure>
  );
}
