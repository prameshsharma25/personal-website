import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  cellStructures,
  cellStructureIds,
  type CellStructureId,
} from '../lib/cell-atlas/data';
import styles from '../styles/CellAtlas.module.css';

type AtlasScene = {
  select: (id: string, focus?: boolean) => void;
  labels: (visible: boolean) => void;
  rotate: (angle: number) => void;
  zoom: (factor: number) => void;
  reset: () => void;
  dispose: () => void;
};

export default function CellAtlasViewer() {
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<AtlasScene | null>(null);
  const [selected, setSelected] = useState<CellStructureId>('nucleus');
  const selectedRef = useRef(selected);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>(
    'loading'
  );
  const [labels, setLabels] = useState(true);
  const detail = cellStructures[selected];
  selectedRef.current = selected;

  useEffect(() => {
    if (!stage.current) return;
    let cancelled = false;
    let mounted: AtlasScene | null = null;
    const initialSelection = selectedRef.current;
    setState('loading');
    void import('../lib/cell-atlas/scene')
      .then(({ mountCellAtlas }) => {
        if (cancelled || !stage.current) return;
        mounted = mountCellAtlas(
          stage.current,
          (id: CellStructureId) => setSelected(id),
          () => {
            setState('unavailable');
            mounted?.dispose();
            scene.current = null;
          }
        );
        scene.current = mounted;
        mounted.select(initialSelection, false);
        setLabels(true);
        setState('ready');
      })
      .catch(() => {
        if (!cancelled) {
          stage.current?.replaceChildren();
          setState('unavailable');
        }
      });
    return () => {
      cancelled = true;
      mounted?.dispose();
      scene.current = null;
    };
  }, [attempt]);

  function choose(id: CellStructureId) {
    setSelected(id);
    scene.current?.select(id);
  }

  return (
    <div className={styles.explorer} data-atlas-state={state}>
      <div className={styles.model}>
        <div className={styles.stageWrap}>
          <div
            ref={stage}
            className={styles.stage}
            data-testid="cell-atlas-stage"
            tabIndex={state === 'ready' ? 0 : -1}
            role="group"
            aria-label="Animal cell model. Drag or use arrow keys to rotate; scroll, pinch, or use plus and minus to zoom. Click a structure to explore it. Home resets the view."
            onKeyDown={(event) => {
              if (
                [
                  'ArrowLeft',
                  'ArrowRight',
                  '+',
                  '=',
                  '-',
                  '_',
                  'Home',
                ].includes(event.key)
              ) {
                event.preventDefault();
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
                  scene.current?.rotate(
                    event.key === 'ArrowLeft' ? -0.15 : 0.15
                  );
                else if (event.key === 'Home') scene.current?.reset();
                else
                  scene.current?.zoom(
                    event.key === '+' || event.key === '=' ? 0.9 : 1 / 0.9
                  );
              }
            }}
          />
          {state !== 'ready' && (
            <div
              className={styles.placeholder}
              data-loading={state === 'loading' || undefined}
            >
              <p role="status">
                {state === 'loading'
                  ? 'Loading the 3D cell…'
                  : 'The 3D viewer couldn’t start. You can still choose a structure to read about it.'}
              </p>
              {state === 'unavailable' && (
                <button
                  type="button"
                  onClick={() => setAttempt((value) => value + 1)}
                >
                  Try 3D again
                </button>
              )}
            </div>
          )}
          <noscript>
            <style>
              {'[data-atlas-state] [data-loading] { display: none; }'}
            </style>
            <div className={styles.placeholder}>
              <p>Enable JavaScript to explore the 3D cell.</p>
            </div>
          </noscript>
        </div>
        {state === 'ready' && (
          <div className={styles.controls}>
            <p>Drag to rotate · Scroll or pinch to zoom · Click to explore</p>
            <button
              type="button"
              aria-pressed={labels}
              onClick={() => {
                setLabels(!labels);
                scene.current?.labels(!labels);
              }}
            >
              Labels {labels ? 'on' : 'off'}
            </button>
            <button type="button" onClick={() => scene.current?.reset()}>
              Reset view
            </button>
          </div>
        )}
      </div>
      <article
        className={styles.detail}
        aria-labelledby="cell-detail-title"
        style={{ '--organelle-color': detail.color } as CSSProperties}
      >
        <label className={styles.selector}>
          Explore a structure
          <select
            value={selected}
            disabled={state === 'loading'}
            onChange={(event) => choose(event.target.value as CellStructureId)}
          >
            {cellStructureIds.map((id) => (
              <option key={id} value={id}>
                {cellStructures[id].name}
              </option>
            ))}
          </select>
        </label>
        <p className={styles.eyebrow}>{detail.category}</p>
        <h2 id="cell-detail-title" aria-live="polite">
          {detail.name}
        </h2>
        <p>{detail.lead}</p>
        <h3>What it does</h3>
        <p>{detail.function}</p>
        <h3>How it’s built</h3>
        <p>{detail.structure}</p>
        <p className={styles.fact}>{detail.fact}</p>
      </article>
    </div>
  );
}
