import { labelCase } from '../lib/labels';
import ActionLink from './ActionLink';
import { useEffect, useId, useRef, useState } from 'react';
import structures from '../data/rfah.json';
import models from '../data/project-structures.json';
import {
  loadMolecularViewer,
  type MolecularViewer,
} from '../lib/molecular-viewer';
import styles from '../styles/ProteinStudy.module.css';
type Fold = keyof typeof structures;
const proteins = {
  gfp: {
    label: 'GFP',
    title: 'A barrel that glows.',
    description:
      'Green fluorescent protein wraps a light-emitting center inside a barrel-shaped fold.',
    chains: 'CHAIN A',
  },
  hemoglobin: {
    label: 'Hemoglobin',
    title: 'Four chains. One oxygen carrier.',
    description:
      'Hemoglobin uses four protein chains to carry oxygen in blood. This structure shows its oxygen-free form.',
    chains: 'CHAINS A–D',
  },
  ubiquitin: {
    label: 'Ubiquitin',
    title: 'A small cellular tag.',
    description:
      'This compact protein can attach to other proteins, helping cells decide what to keep, move, or break down.',
    chains: 'CHAIN A',
  },
  rfah: {
    label: 'RfaH',
    title: 'One protein. Two folds.',
    description:
      'RfaH’s C-terminal domain can form an α-helical hairpin or a β-barrel.',
    chains: 'CHAIN A',
  },
};
type Protein = keyof typeof proteins;

export default function ProteinStudy() {
  const [protein, setProtein] = useState<Protein>('gfp');
  const [fold, setFold] = useState<Fold>('alpha');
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
  const id = useId(),
    structure = structures[fold];
  const modelKey =
    protein === 'rfah'
      ? fold === 'alpha'
        ? 'rfahAlpha'
        : 'rfahBeta'
      : protein;
  const model = models[modelKey],
    selected = proteins[protein];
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
  }, [modelKey, ready, model]);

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
      data-protein={protein}
      data-model={modelKey}
      data-rendered-model={loadedModel ?? undefined}
      data-fold={protein === 'rfah' ? fold : undefined}
      data-rendered-fold={
        loadedModel === 'rfahAlpha'
          ? 'alpha'
          : loadedModel === 'rfahBeta'
            ? 'beta'
            : undefined
      }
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
      <div
        className={`${styles.switcher} ${styles.proteinChoices}`}
        role="group"
        aria-label="Choose A Protein"
      >
        {(Object.keys(proteins) as Protein[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={protein === key}
            onClick={() => setProtein(key)}
          >
            {proteins[key].label}
          </button>
        ))}
      </div>
      {protein === 'rfah' && (
        <div
          className={`${styles.switcher} ${styles.foldChoices}`}
          role="group"
          aria-label="Choose RfaH Structure"
        >
          <button
            type="button"
            aria-pressed={fold === 'alpha'}
            onClick={() => setFold('alpha')}
          >
            <span>01</span> α-Helical State
          </button>
          <button
            type="button"
            aria-pressed={fold === 'beta'}
            onClick={() => setFold('beta')}
          >
            <span>02</span> β-Barrel State
          </button>
        </div>
      )}
      <div className={styles.stage}>
        <div className={styles.orbit} aria-hidden="true" />
        <div
          ref={viewport}
          className={styles.canvas}
          role="img"
          aria-hidden={!displayReady}
          aria-label={`3D structure of ${model.name}, PDB ${model.pdb}`}
        />
        {!displayReady &&
          (protein === 'rfah' ? (
            <svg
              className={styles.fallback}
              viewBox="0 0 420 350"
              role="img"
              aria-labelledby={`${id}-title`}
            >
              <title
                id={`${id}-title`}
              >{`RfaH ${structure.label}: backbone trace from ${structure.pdb}`}</title>
              <path
                d={structure.previewPath}
                fill="none"
                stroke={fold === 'alpha' ? '#91ffcf' : '#6edbff'}
                strokeWidth="4"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            // Local shaded render of the same experimental coordinates.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className={`${styles.fallback} ${styles.poster}`}
              src={model.poster}
              width="600"
              height="600"
              alt={`${model.name}: structure preview from PDB ${model.pdb}`}
            />
          ))}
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
          {protein === 'rfah'
            ? `${labelCase(structure.label)} · ${labelCase(structure.method)}`
            : `${model.name} · PDB ${model.pdb}`}
        </p>
        <ActionLink
          href={
            protein === 'rfah'
              ? '/resources/biology/fold-switching'
              : '/resources'
          }
          event="lesson_open"
          source="home_protein"
          className={styles.lessonLink}
        >
          {protein === 'rfah'
            ? 'Explore How One Protein Has Two Shapes →'
            : 'Explore The Biology Lessons →'}
        </ActionLink>
      </figcaption>
      <details className={styles.details}>
        <summary>Structures &amp; Sources</summary>
        {protein === 'rfah' ? (
          <>
            <p>
              Deposited coordinates from{' '}
              <a
                href="https://www.rcsb.org/structure/2OUG"
                target="_blank"
                rel="noreferrer"
              >
                2OUG
              </a>{' '}
              (α: chain A, residues 115 to 156) and{' '}
              <a
                href="https://www.rcsb.org/structure/2LCL"
                target="_blank"
                rel="noreferrer"
              >
                2LCL
              </a>{' '}
              (β: chain A, residues 115 to 162, NMR model 1 of 20).
            </p>
            <p>
              The α state is cropped from full-length RfaH; the β state was
              determined for the isolated domain. Unresolved crystal residues
              are omitted. Switching views compares structures; it does not
              simulate a folding pathway.{' '}
              <a
                href="https://doi.org/10.1016/j.cell.2012.05.042"
                target="_blank"
                rel="noreferrer"
              >
                Read The Study
              </a>
              .
            </p>
          </>
        ) : (
          <p>
            Experimental X-ray coordinates from{' '}
            <a
              href={`https://www.rcsb.org/structure/${model.pdb}`}
              target="_blank"
              rel="noreferrer"
            >
              RCSB PDB {model.pdb}
            </a>
            : {model.name}. Ribbons trace the protein backbone; water and
            ligands are not displayed. Colors distinguish chains, not chemical
            elements.
          </p>
        )}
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
