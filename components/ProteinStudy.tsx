import ActionLink from './ActionLink';
import { useEffect, useRef, useState } from 'react';
import models from '../data/project-structures.json';
import {
  loadMolecularViewer,
  type MolecularViewer,
} from '../lib/molecular-viewer';
import styles from '../styles/ProteinStudy.module.css';
const model = models.hemoglobin;
const selected = {
  label: 'Hemoglobin',
  title: 'Four chains. One oxygen carrier.',
  description:
    'Hemoglobin uses four protein chains to carry oxygen in blood. This structure shows its oxygen-free form.',
  chains: 'CHAINS A–D',
};

export default function ProteinStudy() {
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false);
  const [spinning, setSpinning] = useState(true),
    [reduced, setReduced] = useState(false);
  const [inView, setInView] = useState(false),
    [tabVisible, setTabVisible] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadedModel, setLoadedModel] = useState<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null),
    viewer = useRef<MolecularViewer | null>(null);
  const initialView = useRef<number[]>([]),
    cache = useRef<Record<string, string>>({});
  const modelKey = 'hemoglobin';
  const displayReady = ready && !loading && !failed && loadedModel === modelKey;

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(preference.matches);
    const visibility = () => setTabVisible(!document.hidden);
    change();
    visibility();
    preference.addEventListener('change', change);
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver(
      (entries) => setInView(entries[0].isIntersecting),
      { threshold: 0.1 }
    );
    if (viewport.current) observer.observe(viewport.current);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', change);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  useEffect(() => {
    if (!inView || ready || failed || !viewport.current) return;
    let cancelled = false;
    // Yield to the initial text/font paint. No external requests are needed.
    const timer = setTimeout(() => {
      void loadMolecularViewer()
        .then((library) => {
          if (cancelled || !viewport.current) return;
          try {
            viewer.current = library.createViewer(viewport.current, {
              backgroundColor: '#071323',
              backgroundAlpha: 0,
              antialias: true,
              cartoonQuality: 8,
              disableFog: true,
            });
            viewer.current.setProjection('orthographic');
            setReady(true);
          } catch {
            setFailed(true);
          }
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [inView, ready, failed]);

  useEffect(
    () => () => {
      viewer.current?.destroy();
      viewer.current = null;
    },
    []
  );

  useEffect(() => {
    if (!ready || !viewer.current) return;
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    async function show() {
      try {
        let pdb = cache.current[modelKey];
        if (!pdb) {
          const response = await fetch(model.file, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error('Structure unavailable');
          pdb = await response.text();
          if (!pdb.includes('ATOM')) throw new Error('Structure unavailable');
          cache.current[modelKey] = pdb;
        }
        if (cancelled || !viewer.current) return;
        const scene = viewer.current;
        scene.spin(false);
        scene.removeAllModels();
        scene.addModel(pdb, 'pdb', { keepH: false });
        const chains = [
          ...new Set(
            pdb
              .split('\n')
              .filter((line) => line.startsWith('ATOM'))
              .map((line) => line[21])
          ),
        ];
        chains.forEach((chain, index) =>
          scene.setStyle(
            { chain },
            {
              cartoon: {
                color: model.colors[index % model.colors.length],
                thickness: 0.45,
                arrows: true,
              },
            }
          )
        );
        scene.zoomTo();
        scene.rotate(model.rotateY, 'y');
        scene.rotate(model.rotateX, 'x');
        scene.zoom(1.05);
        scene.render();
        initialView.current = scene.getView();
        setLoadedModel(modelKey);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setFailed(true);
          setLoading(false);
        }
      }
    }
    void show();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [modelKey, ready]);

  useEffect(() => {
    viewer.current?.spin(
      spinning && !reduced && inView && tabVisible && displayReady
        ? 'vy'
        : false,
      0.35
    );
  }, [spinning, reduced, inView, tabVisible, displayReady]);

  useEffect(() => {
    if (!viewport.current) return;
    const observer = new ResizeObserver(() => viewer.current?.resize());
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);

  function rotate(angle: number) {
    setSpinning(false);
    viewer.current?.rotate(angle, 'vy');
    viewer.current?.render();
  }
  function reset() {
    setSpinning(false);
    if (initialView.current.length)
      viewer.current?.setView(initialView.current);
  }
  return (
    <figure
      className={styles.study}
      data-protein="hemoglobin"
      data-model={modelKey}
      data-rendered-model={loadedModel ?? undefined}
      data-viewer={failed ? 'fallback' : displayReady ? 'ready' : 'loading'}
      data-spinning={
        spinning && !reduced && inView && tabVisible && displayReady
      }
    >
      <header className={styles.header}>
        <span className={styles.liveDot} aria-hidden="true" />
        <span>MOLECULAR EXPLORER</span>
        <span className={styles.proteinName}>{selected.label}</span>
      </header>
      <div className={styles.stage}>
        <div className={styles.orbit} aria-hidden="true" />
        <div
          ref={viewport}
          className={styles.canvas}
          role="img"
          aria-hidden={!displayReady}
          aria-label={`3D structure of ${model.name}, PDB ${model.pdb}`}
        />
        {!displayReady && (
          // Local shaded render of the same experimental coordinates.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className={`${styles.fallback} ${styles.poster}`}
            src={model.poster}
            width="600"
            height="600"
            alt={`${model.name}: structure preview from PDB ${model.pdb}`}
          />
        )}
        <div className={styles.scan} key={modelKey} aria-hidden="true" />
        <span className={styles.structureTag}>
          {model.pdb} / {selected.chains}
        </span>
        <span className={styles.stageHint}>
          {failed
            ? 'Structure Preview'
            : displayReady
              ? 'Drag To Rotate · Scroll To Zoom'
              : 'Experimental Structure'}
        </span>
      </div>
      <div className={styles.controls} aria-label="Structure Controls">
        <button
          type="button"
          disabled={!displayReady || reduced}
          onClick={() => setSpinning(!spinning)}
          aria-pressed={spinning && !reduced}
        >
          {reduced
            ? 'Rotation Paused'
            : spinning
              ? 'Pause Rotation'
              : 'Auto-Rotate'}
        </button>
        <button
          type="button"
          disabled={!displayReady}
          aria-label="Rotate Structure Left"
          onClick={() => rotate(-25)}
        >
          ↶
        </button>
        <button
          type="button"
          disabled={!displayReady}
          aria-label="Rotate Structure Right"
          onClick={() => rotate(25)}
        >
          ↷
        </button>
        <button
          type="button"
          disabled={!displayReady}
          aria-label="Zoom In"
          onClick={() => {
            viewer.current?.zoom(1.2);
            viewer.current?.render();
          }}
        >
          +
        </button>
        <button
          type="button"
          disabled={!displayReady}
          aria-label="Zoom Out"
          onClick={() => {
            viewer.current?.zoom(0.8);
            viewer.current?.render();
          }}
        >
          −
        </button>
        <button type="button" disabled={!displayReady} onClick={reset}>
          Reset View
        </button>
      </div>
      <figcaption className={styles.description}>
        <strong>{selected.title}</strong>
        <p>{selected.description}</p>
        <p className={styles.stateLabel} aria-live="polite">
          {model.name} · PDB {model.pdb}
        </p>
        <ActionLink
          href="/resources"
          event="lesson_open"
          source="home_protein"
          className={styles.lessonLink}
        >
          Explore The Biology Lessons →
        </ActionLink>
      </figcaption>
      <details className={styles.details}>
        <summary>Structures &amp; Sources</summary>
        <p>
          Experimental X-ray coordinates from{' '}
          <a
            href={`https://www.rcsb.org/structure/${model.pdb}`}
            target="_blank"
            rel="noreferrer"
          >
            RCSB PDB {model.pdb}
          </a>
          : {model.name}. Ribbons trace the protein backbone; water and ligands
          are not displayed. Colors distinguish chains, not chemical elements.
        </p>
        <p>
          <a href={model.file} download>
            Download The Displayed Coordinates
          </a>{' '}
          · Rendering by{' '}
          <a href="https://3dmol.org" target="_blank" rel="noreferrer">
            3Dmol.js
          </a>
        </p>
      </details>
    </figure>
  );
}
