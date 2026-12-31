import { useEffect, useRef, useState } from 'react';
import ProjectMolecule, { type MolecularStyleLayer } from './ProjectMolecule';
import styles from '../styles/BiologyResources.module.css';

const alpha: MolecularStyleLayer[] = [
  {
    selection: {},
    style: { cartoon: { color: '#168278', thickness: 0.5, arrows: true } },
  },
];
const beta: MolecularStyleLayer[] = [
  {
    selection: {},
    style: { cartoon: { color: '#7650a8', thickness: 0.5, arrows: true } },
  },
];

export default function BiologyLessonPreview() {
  const host = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [alphaReady, setAlphaReady] = useState(false);
  const [betaReady, setBetaReady] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries[0].isIntersecting),
      { rootMargin: '100px' }
    );
    if (host.current) observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  return (
    <figure
      ref={host}
      className={styles.preview}
      aria-label="Two experimental shapes of the same part of the RfaH protein"
    >
      <p className={styles.previewTitle}>Same Parts. Different Shapes.</p>
      <div className={styles.previewModels}>
        <div>
          <div className={styles.model}>
            <ProjectMolecule
              model="rfahAlpha"
              enabled={visible}
              running={false}
              fitToViewport
              layers={alpha}
              onReadyChange={setAlphaReady}
            />
          </div>
          <span>Two Coils</span>
        </div>
        <div>
          <div className={styles.model}>
            <ProjectMolecule
              model="rfahBeta"
              enabled={visible}
              running={false}
              fitToViewport
              layers={beta}
              onReadyChange={setBetaReady}
            />
          </div>
          <span>A Folded Barrel</span>
        </div>
      </div>
      <figcaption>
        {alphaReady && betaReady && (
          <>
            Drag to turn · Scroll to explore the page
            <br />
          </>
        )}
        RfaH · Experimental structures 2OUG and 2LCL
      </figcaption>
    </figure>
  );
}
