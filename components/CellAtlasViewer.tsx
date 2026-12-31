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
  reset: () => void;
  dispose: () => void;
};

export default function CellAtlasViewer() {
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<AtlasScene | null>(null);
  const [selected, setSelected] = useState<CellStructureId>('nucleus');
  const selectedRef = useRef(selected);
  const [query, setQuery] = useState('');
  const [requested, setRequested] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<
    'idle' | 'loading' | 'ready' | 'unavailable'
  >('idle');
  const [labels, setLabels] = useState(true);
  const detail = cellStructures[selected];
  selectedRef.current = selected;
  const matching = cellStructureIds.filter((id) =>
    `${cellStructures[id].name} ${cellStructures[id].category} ${cellStructures[id].lead}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  useEffect(() => {
    if (!requested || !stage.current) return;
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
  }, [requested, attempt]);

  function choose(id: CellStructureId) {
    setSelected(id);
    scene.current?.select(id);
  }

  return (
    <div className={styles.atlas} data-atlas-state={state}>
      <div className={styles.explorer}>
        <div className={styles.model}>
          <div className={styles.modelHeader}>
            <span>Animal cell / {detail.name}</span>
            <span className={styles.modelLabel}>3D schematic</span>
          </div>
          <div className={styles.stageWrap}>
            <div
              ref={stage}
              className={styles.stage}
              data-testid="cell-atlas-stage"
              tabIndex={state === 'ready' ? 0 : -1}
              role="img"
              aria-label="Animal cell model. Drag or use arrow keys to rotate; click an organelle to explore it."
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                  event.preventDefault();
                  scene.current?.rotate(
                    event.key === 'ArrowLeft' ? -0.15 : 0.15
                  );
                }
              }}
            />
            {state !== 'ready' && (
              <div className={styles.placeholder}>
                <svg viewBox="0 0 400 270" aria-hidden="true">
                  <ellipse
                    cx="200"
                    cy="135"
                    rx="176"
                    ry="112"
                    fill="#9edbff22"
                    stroke="#397eb1"
                    strokeWidth="2"
                  />
                  <ellipse
                    cx="192"
                    cy="126"
                    rx="57"
                    ry="49"
                    fill="#b89af266"
                    stroke="#7753b0"
                    strokeWidth="2"
                  />
                  <circle cx="207" cy="122" r="17" fill="#7753b0" />
                  {[0, 1, 2].map((i) => (
                    <path
                      key={i}
                      d={`M110 ${120 + i * 14}Q165 ${184 + i * 10} 260 ${153 + i * 12}`}
                      fill="none"
                      stroke="#5c99c1"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                  ))}
                  <g fill="#efb18e" stroke="#ab603d" strokeWidth="2">
                    <ellipse
                      cx="90"
                      cy="85"
                      rx="28"
                      ry="14"
                      transform="rotate(-30 90 85)"
                    />
                    <ellipse
                      cx="300"
                      cy="176"
                      rx="30"
                      ry="15"
                      transform="rotate(25 300 176)"
                    />
                  </g>
                  {[0, 1, 2, 3].map((i) => (
                    <path
                      key={i}
                      d={`M265 ${80 + i * 9}q28 16 55 0`}
                      fill="none"
                      stroke="#ba883f"
                      strokeWidth="5"
                    />
                  ))}
                  <g fill="#75b9a6">
                    <circle cx="109" cy="191" r="10" />
                    <circle cx="286" cy="126" r="9" />
                    <circle cx="145" cy="61" r="7" />
                  </g>
                </svg>
                {state === 'loading' ? (
                  <p role="status">Opening the cell…</p>
                ) : (
                  <>
                    {state === 'unavailable' && (
                      <p role="status">
                        The 3D viewer couldn’t start. You can still explore
                        every structure below.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setRequested(true);
                        setAttempt((value) => value + 1);
                      }}
                    >
                      {state === 'unavailable'
                        ? 'Try 3D again'
                        : 'Explore in 3D'}{' '}
                      <span aria-hidden="true">↗</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          {state === 'ready' && (
            <div className={styles.controls}>
              <p>Drag to rotate · Click to explore</p>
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
          <span className={styles.detailSymbol} aria-hidden="true">
            {detail.symbol}
          </span>
          <p className={styles.eyebrow}>{detail.category}</p>
          <h2 id="cell-detail-title">{detail.name}</h2>
          <p>{detail.lead}</p>
          <h3>What it does</h3>
          <p>{detail.function}</p>
          <h3>How it’s built</h3>
          <p>{detail.structure}</p>
          <p className={styles.fact}>{detail.fact}</p>
        </article>
      </div>
      <section className={styles.parts} aria-labelledby="cell-parts-title">
        <div className={styles.partsHeader}>
          <div>
            <p className={styles.eyebrow}>One cell. Many jobs.</p>
            <h2 id="cell-parts-title">Explore the structures</h2>
          </div>
          <label>
            Find a structure
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nucleus, energy, membrane…"
            />
          </label>
        </div>
        <div className={styles.partsGrid}>
          {matching.map((id) => {
            const part = cellStructures[id];
            return (
              <article
                key={id}
                className={styles.part}
                style={{ '--organelle-color': part.color } as CSSProperties}
              >
                <h3>
                  <button
                    type="button"
                    aria-pressed={selected === id}
                    onClick={() => choose(id)}
                  >
                    <span aria-hidden="true">{part.symbol}</span>
                    <span>{part.name}</span>
                    <span aria-hidden="true">↗</span>
                  </button>
                </h3>
                <p>{part.lead}</p>
                <details>
                  <summary>Function &amp; structure</summary>
                  <p>{part.function}</p>
                  <p>{part.structure}</p>
                </details>
              </article>
            );
          })}
        </div>
        {!matching.length && (
          <p role="status">
            No matching structures. Try “membrane” or “energy”.
          </p>
        )}
      </section>
    </div>
  );
}
