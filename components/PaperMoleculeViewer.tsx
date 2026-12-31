import { useEffect, useRef, useState } from 'react';
import {
  loadMolecularViewer,
  type MolecularViewer,
} from '../lib/molecular-viewer';
import type { ProteinInput, Residue } from '../lib/protein-annotations';
import { paperHighlightSelections } from '../lib/paper-annotations';
import styles from '../styles/PaperStructures.module.css';

type DisplaySettings = { representation: string; highlighted: Residue[] };

function applyDisplay(
  scene: MolecularViewer,
  input: ProteinInput,
  { representation, highlighted }: DisplaySettings
) {
  const colors = [
    '#83ceff',
    '#ffb16b',
    '#b1a3ff',
    '#73d9bc',
    '#f394c9',
    '#ead375',
  ];
  scene.setStyle({}, {});
  input.chains.forEach((chain, i) =>
    scene.setStyle(
      { chain: chain.residues[0]?.viewerChain || chain.id },
      representation === 'Ribbons'
        ? {
            cartoon: {
              color: colors[i % colors.length],
              arrows: true,
              thickness: 0.4,
            },
          }
        : { stick: { color: colors[i % colors.length], radius: 0.14 } }
    )
  );
  for (const selection of paperHighlightSelections(highlighted)) {
    scene.setStyle(selection, {
      ...(representation === 'Ribbons'
        ? { cartoon: { color: '#ffd166', arrows: true, thickness: 0.55 } }
        : {}),
      stick: { color: '#ffd166', radius: 0.22 },
      sphere: { color: '#ffd166', scale: 0.24 },
    });
  }
}

export default function PaperMoleculeViewer({
  input,
  id,
  highlighted,
}: {
  input: ProteinInput;
  id: string;
  highlighted: Residue[];
}) {
  const host = useRef<HTMLDivElement>(null),
    viewer = useRef<MolecularViewer | null>(null),
    initialView = useRef<number[] | null>(null);
  const [state, setState] = useState('loading'),
    [retry, setRetry] = useState(0);
  const [representation, setRepresentation] = useState('Ribbons');
  const [rotating, setRotating] = useState(false),
    [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const display = useRef<DisplaySettings>({ representation, highlighted });
  useEffect(() => {
    display.current = { representation, highlighted };
  }, [representation, highlighted]);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setReduced(media.matches),
      visibility = () => setVisible(!document.hidden);
    motion();
    visibility();
    media.addEventListener('change', motion);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      media.removeEventListener('change', motion);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  useEffect(() => {
    const element = host.current;
    if (!element || !input.pdb) return;
    let disposed = false,
      scene: MolecularViewer | null = null,
      resize: ResizeObserver | undefined;
    setState('loading');
    setRotating(false);
    initialView.current = null;
    const lost = (e: Event) => {
      e.preventDefault();
      scene?.spin(false);
      setState('error');
    };
    element.addEventListener('webglcontextlost', lost, true);
    void loadMolecularViewer()
      .then((library) => {
        if (disposed) return;
        scene = library.createViewer(element, {
          backgroundColor: '#071321',
          backgroundAlpha: 0,
          antialias: true,
          cartoonQuality: 7,
        });
        viewer.current = scene;
        scene.addModel(input.pdb!, 'pdb', { keepH: false, doAssembly: false });
        // Cached switches can batch loading and ready into one state update.
        // Always style the new model here, before its first rendered frame.
        applyDisplay(scene, input, display.current);
        scene.zoomTo();
        initialView.current = [...scene.getView()];
        scene.render();
        resize = new ResizeObserver(() => scene?.resize());
        resize.observe(element);
        setState('ready');
      })
      .catch(() => {
        if (!disposed) setState('error');
      });
    return () => {
      disposed = true;
      resize?.disconnect();
      element.removeEventListener('webglcontextlost', lost, true);
      scene?.spin(false);
      scene?.destroy();
      viewer.current = null;
      element.replaceChildren();
    };
  }, [input, retry]);
  useEffect(() => {
    const scene = viewer.current;
    if (!scene || state !== 'ready') return;
    applyDisplay(scene, input, display.current);
    scene.render();
  }, [state, input, representation, highlighted]);
  useEffect(() => {
    viewer.current?.spin(
      state === 'ready' && rotating && visible && !reduced ? 'vy' : false,
      0.3
    );
  }, [state, rotating, visible, reduced]);
  return (
    <div
      data-paper-viewer={state}
      data-highlighted-residues={highlighted.length}
    >
      <div className={styles.molecule}>
        <div
          ref={host}
          className={styles.canvas}
          aria-label={`Interactive Structure ${id}`}
          role="img"
        />
        {state === 'loading' && (
          <p className={styles.viewerMessage} role="status">
            Rendering {id}…
          </p>
        )}
        {state === 'error' && (
          <div className={styles.viewerMessage} role="alert">
            <p>The 3D view could not start. The paper is still available.</p>
            <button onClick={() => setRetry((n) => n + 1)}>
              Retry 3D View
            </button>
          </div>
        )}
      </div>
      <div className={styles.viewerControls}>
        <label>
          Display
          <select
            aria-label="Structure Display"
            value={representation}
            onChange={(e) => setRepresentation(e.target.value)}
          >
            <option>Ribbons</option>
            <option>Atoms</option>
          </select>
        </label>
        <button
          disabled={state !== 'ready'}
          onClick={() => {
            setRotating(false);
            if (initialView.current)
              viewer.current?.setView(initialView.current);
            viewer.current?.render();
          }}
        >
          Reset View
        </button>
        <button
          disabled={state !== 'ready' || reduced}
          aria-pressed={rotating && !reduced}
          onClick={() => setRotating((v) => !v)}
        >
          {rotating && !reduced ? 'Pause Rotation' : 'Rotate'}
        </button>
      </div>
      {!!highlighted.length && (
        <p className={styles.highlightCaption} role="status">
          <span aria-hidden="true">●</span> {highlighted.length}{' '}
          {highlighted.length === 1 ? 'Residue' : 'Residues'} Highlighted In
          Gold
        </p>
      )}
      <p className={styles.caption}>
        Drag To Rotate · Scroll To Explore The Page · First Deposited Model
      </p>
    </div>
  );
}
