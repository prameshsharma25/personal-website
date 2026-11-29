import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import ProjectMolecule, {
  type MolecularStyleLayer,
  type MolecularPreviewLabel,
} from './ProjectMolecule';
import annotation from '../data/annotation-preview.json';
import styles from '../styles/ProteinAnnotationPreview.module.css';

const features = annotation.features.map((feature) => ({
  ...feature,
  layers: [
    {
      selection: { chain: annotation.chain, resi: feature.residues },
      style: {
        cartoon: { color: feature.color, thickness: 0.5, arrows: true },
        stick: { color: feature.color, radius: 0.22 },
        sphere: { color: feature.color, scale: 0.23 },
      },
    },
  ] satisfies MolecularStyleLayer[],
  labels: (feature.id === 'disulfide'
    ? [
        {
          text: feature.names.join(' · '),
          selection: {
            chain: annotation.chain,
            resi: feature.residues,
            atom: 'SG',
          },
          style: {
            fontSize: 13,
            fontColor: feature.color,
            backgroundColor: '#081725',
            backgroundOpacity: 0.9,
            borderColor: feature.color,
            borderThickness: 1,
            padding: 5,
            inFront: true,
            alignment: 'bottomCenter',
            screenOffset: { x: 0, y: -15 },
          },
        },
      ]
    : feature.residues.map((resi, index) => ({
        text: feature.names[index],
        selection: { chain: annotation.chain, resi, atom: 'CA' },
        style: {
          fontSize: 13,
          fontColor: feature.color,
          backgroundColor: '#081725',
          backgroundOpacity: 0.9,
          borderColor: feature.color,
          borderThickness: 1,
          padding: 5,
          inFront: true,
          alignment: index === 0 ? 'bottomRight' : 'topLeft',
          screenOffset: {
            x: index === 0 ? -10 : 10,
            y: index === 0 ? -12 : 12,
          },
        },
      }))) satisfies MolecularPreviewLabel[],
}));

function FeatureIcon({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {id === 'active' && (
        <>
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2" />
          <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
        </>
      )}
      {id === 'binding' && (
        <>
          <path d="M4 4v8a8 8 0 0 0 16 0V4M8 4v7a4 4 0 0 0 8 0V4" />
          <circle cx="12" cy="7" r="1.5" />
        </>
      )}
      {id === 'disulfide' && (
        <>
          <circle cx="5" cy="12" r="3" />
          <circle cx="19" cy="12" r="3" />
          <path d="M8 10h8M8 14h8" />
        </>
      )}
    </svg>
  );
}

export default function ProteinAnnotationPreview() {
  const frame = useRef<HTMLElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [selected, setSelected] = useState('active');
  const [preview, setPreview] = useState<string | null>(null);
  const detail = features.find(
    (feature) => feature.id === (preview || selected)
  )!;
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
      aria-label="Annotated Protein Preview"
      data-feature={detail.id}
      style={{ '--feature-color': detail.color } as CSSProperties}
    >
      <figcaption className={styles.header}>
        <div>
          <span className={styles.eyebrow}>
            Annotations In Three Dimensions
          </span>
          <strong>
            Lysozyme <span>/</span> 1LYZ
          </strong>
        </div>
        <a
          href={annotation.structureSource}
          target="_blank"
          rel="noreferrer"
          aria-label="PDB 1LYZ Source"
        >
          PDB 1LYZ ↗
        </a>
      </figcaption>
      <div className={styles.scene}>
        <div
          className={styles.model}
          role="img"
          aria-label={`Experimental lysozyme structure, chain A, with ${detail.names.join(' and ')} highlighted and labeled`}
        >
          <ProjectMolecule
            model="annotationLysozyme"
            enabled={enabled}
            running={playing && visible && tabVisible && !preview}
            layers={detail.layers}
            labels={detail.labels}
          />
        </div>
        <span className={styles.modelTag}>
          Crystal Structure · Chain A · 129 Residues
        </span>
      </div>
      <div
        className={styles.features}
        role="group"
        aria-label="Explore Protein Annotations"
      >
        {features.map((feature) => (
          <button
            key={feature.id}
            type="button"
            style={{ '--feature-color': feature.color } as CSSProperties}
            data-active={detail.id === feature.id}
            aria-pressed={selected === feature.id}
            aria-controls={`${id}-annotation`}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') setPreview(feature.id);
            }}
            onPointerLeave={() => setPreview(null)}
            onFocus={() => setPreview(feature.id)}
            onBlur={() => setPreview(null)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setPreview(null);
            }}
            onClick={() => {
              setSelected(feature.id);
              setPreview(null);
            }}
          >
            <FeatureIcon id={feature.id} />
            <span>
              <strong>{feature.label}</strong>
              <small>{feature.names.join(' · ')}</small>
            </span>
          </button>
        ))}
      </div>
      <div
        className={styles.detail}
        id={`${id}-annotation`}
        aria-live="polite"
        aria-atomic="true"
      >
        <div key={detail.id} className={styles.detailContent}>
          <div className={styles.detailHeader}>
            <h3>{detail.title}</h3>
            <span>UniProt</span>
          </div>
          <p>{detail.description}</p>
          <p className={styles.mapping}>
            PDB {detail.residues.join(', ')} <span aria-hidden="true">↔</span>
            <span className={styles.srOnly}> maps to </span> UniProt{' '}
            {detail.referencePositions.join(', ')}
          </p>
          <a
            href={annotation.annotationSource}
            target="_blank"
            rel="noreferrer"
          >
            View P00698 Annotations ↗
          </a>
        </div>
      </div>
      <div className={styles.footer}>
        <p>Hover Or Tap An Annotation</p>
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
        Structure Poster · Interactive Labels Require 3D
      </p>
    </figure>
  );
}
