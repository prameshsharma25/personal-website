import { useEffect, useRef, useState } from 'react';
import structures from '../data/project-structures.json';
import {
  loadMolecularViewer,
  type MolecularViewer,
} from '../lib/molecular-viewer';
import styles from '../styles/ResearchProjects.module.css';
import {
  bindMolecularControls,
  molecularControlHint,
} from '../lib/molecular-controls';

export type ProjectStructure = keyof typeof structures;
export type MolecularStyleLayer = { selection: object; style: object };
export type MolecularPreviewLabel = {
  text: string;
  selection: object;
  style: object;
};
const NO_LAYERS: readonly MolecularStyleLayer[] = [];
const NO_LABELS: readonly MolecularPreviewLabel[] = [];

function applyStyles(
  scene: MolecularViewer,
  colors: string[],
  chains: string[],
  overlays: readonly MolecularStyleLayer[]
) {
  scene.setStyle({}, {});
  chains.forEach((chain, i) =>
    scene.setStyle(
      { chain },
      {
        cartoon: {
          color: colors[i % colors.length],
          colorscheme:
            colors[i % colors.length] === 'spectrum' ? 'roygb' : undefined,
          thickness: 0.5,
          arrows: true,
        },
      }
    )
  );
  overlays.forEach(({ selection, style }) => scene.setStyle(selection, style));
}

/** A shaded, locally rendered poster is available before JS, WebGL, or PDB loading. */
export default function ProjectMolecule({
  model,
  enabled,
  running,
  viewRotation = 0,
  resetViewKey = 0,
  fitToViewport = false,
  zoomFactor = 1,
  onReadyChange,
  layers = NO_LAYERS,
  labels = NO_LABELS,
}: {
  model: ProjectStructure;
  enabled: boolean;
  running: boolean;
  viewRotation?: number;
  resetViewKey?: number;
  fitToViewport?: boolean;
  zoomFactor?: number;
  onReadyChange?: (ready: boolean) => void;
  layers?: readonly MolecularStyleLayer[];
  labels?: readonly MolecularPreviewLabel[];
}) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<MolecularViewer | null>(null);
  const [state, setState] = useState<'poster' | 'loading' | 'ready'>('poster');
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [manuallyPaused, setManuallyPaused] = useState(false);
  const structure = structures[model];
  const latestLayers = useRef(layers);
  const latestLabels = useRef(labels);
  const labelHandles = useRef<unknown[]>([]);
  const chains = useRef<string[]>([]);
  const initialView = useRef<number[]>([]);
  const latestRotation = useRef(viewRotation);
  const lastReset = useRef(resetViewKey);

  useEffect(() => {
    onReadyChange?.(state === 'ready');
    return () => onReadyChange?.(false);
  }, [state, onReadyChange]);

  useEffect(() => {
    const delta = viewRotation - latestRotation.current;
    latestRotation.current = viewRotation;
    if (viewer.current && state === 'ready' && delta) {
      viewer.current.rotate(delta, 'vy');
      viewer.current.render();
    }
  }, [viewRotation, state]);

  useEffect(() => {
    if (
      resetViewKey !== lastReset.current &&
      viewer.current &&
      initialView.current.length
    ) {
      viewer.current.setView(initialView.current);
      viewer.current.render();
    }
    lastReset.current = resetViewKey;
  }, [resetViewKey]);

  useEffect(() => setManuallyPaused(false), [running]);

  // Keep an in-flight model load in sync with callouts selected before it finishes.
  useEffect(() => {
    latestLayers.current = layers;
    if (viewer.current && state === 'ready') {
      applyStyles(viewer.current, structure.colors, chains.current, layers);
      viewer.current.render();
    }
  }, [layers, structure, state]);

  useEffect(() => {
    latestLabels.current = labels;
    if (viewer.current && state === 'ready') {
      viewer.current.removeLabels(labelHandles.current);
      labelHandles.current = labels.map(({ text, style, selection }) =>
        viewer.current!.addLabel(text, { ...style }, selection, true)
      );
      viewer.current.render();
    }
  }, [labels, state]);

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setMotionAllowed(!preference.matches);
    update();
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    setState('poster');
    if (!enabled || !host.current) return;
    const element = host.current;
    const controller = new AbortController();
    let cancelled = false;
    let scene: MolecularViewer | null = null;
    let resize: ResizeObserver | undefined;
    let unbind: (() => void) | undefined;
    // 3Dmol's orthographic zoom is based on viewport width. Wide lesson
    // panels need a smaller zoom to leave room above and below the model.
    const viewportZoom = () =>
      fitToViewport
        ? structure.zoom *
          Math.min(1, element.clientHeight / Math.max(1, element.clientWidth)) *
          0.9 *
          zoomFactor
        : structure.zoom * zoomFactor;
    const lost = (event: Event) => {
      event.preventDefault();
      scene?.spin(false);
      setState('poster');
    };
    element.addEventListener('webglcontextlost', lost, true);

    async function load() {
      setState('loading');
      try {
        const [library, response] = await Promise.all([
          loadMolecularViewer(),
          fetch(structure.file, { signal: controller.signal }),
        ]);
        if (!response.ok) throw new Error('Structure unavailable');
        const pdb = await response.text();
        if (!pdb.includes('ATOM')) throw new Error('Invalid structure');
        if (cancelled) return;
        scene = library.createViewer(element, {
          backgroundColor: '#071323',
          backgroundAlpha: 0,
          antialias: true,
          cartoonQuality: 8,
          disableFog: true,
          nomouse: false,
        });
        viewer.current = scene;
        scene.setProjection('orthographic');
        scene.addModel(pdb, 'pdb', { keepH: false });
        chains.current = [
          ...new Set(
            pdb
              .split('\n')
              .filter((line) => line.startsWith('ATOM'))
              .map((line) => line[21])
          ),
        ];
        applyStyles(
          scene,
          structure.colors,
          chains.current,
          latestLayers.current
        );
        labelHandles.current = latestLabels.current.map(
          ({ text, style, selection }) =>
            scene!.addLabel(text, { ...style }, selection, true)
        );
        scene.zoomTo();
        scene.rotate(structure.rotateY, 'y');
        scene.rotate(structure.rotateX, 'x');
        scene.zoom(viewportZoom());
        initialView.current = scene.getView();
        scene.rotate(latestRotation.current, 'vy');
        scene.render();
        unbind = bindMolecularControls(
          element,
          scene,
          () => {
            scene?.setView(initialView.current);
          },
          () => setManuallyPaused(true)
        );
        resize = new ResizeObserver(() => {
          if (!scene) return;
          const pose = scene.getView();
          scene.resize();
          if (fitToViewport && element.clientWidth && element.clientHeight) {
            // Refit the reset view, retaining the reader's chosen orientation.
            scene.setView(initialView.current);
            scene.zoomTo();
            scene.zoom(viewportZoom());
            initialView.current = scene.getView();
            const fitted = [...initialView.current];
            fitted.splice(4, 4, ...pose.slice(4, 8));
            scene.setView(fitted);
            scene.render();
          }
        });
        resize.observe(element);
        setState('ready');
      } catch {
        if (!cancelled) {
          scene?.destroy();
          unbind?.();
          viewer.current = null;
          scene = null;
          element.replaceChildren();
          setState('poster');
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
      controller.abort();
      resize?.disconnect();
      unbind?.();
      element.removeEventListener('webglcontextlost', lost, true);
      scene?.spin(false);
      scene?.removeLabels(labelHandles.current);
      labelHandles.current = [];
      scene?.destroy();
      viewer.current = null;
      element.replaceChildren();
    };
  }, [enabled, structure, fitToViewport, zoomFactor]);

  const spinning =
    enabled && running && motionAllowed && !manuallyPaused && state === 'ready';
  useEffect(() => {
    viewer.current?.spin(spinning ? 'vy' : false, 0.35);
  }, [spinning, state]);

  return (
    <div
      className={styles.molecule}
      data-molecule={model}
      data-viewer={state}
      data-spinning={spinning}
    >
      {/* The parent provides the accessible name and molecular provenance. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={structure.poster}
        alt=""
        width="600"
        height="600"
        className={styles.moleculePoster}
      />
      <div
        ref={host}
        className={styles.moleculeCanvas}
        tabIndex={state === 'ready' ? 0 : undefined}
        role="group"
        aria-label={`${structure.name}. ${molecularControlHint}`}
        title={molecularControlHint}
      />
    </div>
  );
}
