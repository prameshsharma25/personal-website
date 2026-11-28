import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  loadMolecularViewer,
  type MolecularViewer,
} from '../lib/molecular-viewer';
import {
  comparisonPdb,
  type ProteinComparisonResult,
} from '../lib/protein-comparison';
import {
  proteinColor,
  type ComparisonEntry,
  type ComparisonEvidence,
} from '../lib/protein-multiple';
import {
  EXTRA_COLOR_MODES,
  residueColor,
  residueColorLookup,
  type ProteinColorMode,
} from '../lib/protein-colors';
import { residuePreview } from '../lib/protein-hover';
import type { Residue } from '../lib/protein-annotations';
import ProteinColorLegend from './ProteinColorLegend';
import styles from '../styles/ProteinComparison.module.css';

type Entry = ComparisonEntry & { result: ProteinComparisonResult | null };
type Hit = {
  entry: Entry;
  model: number;
  residue: Residue;
  distance: number | null;
};
type Atom = { model: number; chain: string; resi: number; ss?: string };
type Viewer = MolecularViewer & {
  setHover(atom: Atom | null): void;
  setClickable(
    selection: object,
    enabled: boolean,
    callback: (atom: Atom, viewer: unknown, event: MouseEvent) => void
  ): void;
  setHoverable(
    selection: object,
    enabled: boolean,
    enter: (atom: Atom) => void,
    leave: () => void
  ): void;
  pngURI(): string;
};
export default function MultipleProteinViewer({
  entries,
  evidence,
  hidden,
  inspectionId,
  selected,
  focus,
  onPick,
}: {
  entries: Entry[];
  evidence: Record<string, ComparisonEvidence>;
  hidden: string[];
  inspectionId: string;
  selected: Set<string>;
  focus: number;
  onPick: (id: string, key: string, add: boolean) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    viewer = useRef<Viewer | null>(null);
  const camera = useRef<{
    id: string;
    input: ComparisonEntry['input'];
    chain: string;
    view: number[];
  } | null>(null);
  const callbacks = useRef({ onPick, hidden });
  callbacks.current = { onPick, hidden };
  const [state, setState] = useState('loading'),
    [error, setError] = useState('');
  const [sceneVersion, setSceneVersion] = useState(0);
  const [color, setColor] = useState<ProteinColorMode>('Structure');
  const [hover, setHover] = useState<Hit | null>(null);
  const lookup = useMemo(() => {
    const map = new Map<string, Hit>();
    entries.forEach((entry, model) => {
      const distances = new Map(
        entry.result?.pairs.map((pair) => [
          pair.comparison.key,
          pair.distance,
        ]) || []
      );
      for (const residue of entry.input.chains.find((c) => c.id === entry.chain)
        ?.residues || [])
        map.set(`${model}:${residue.viewerChain}:${residue.viewerPosition}`, {
          entry,
          model,
          residue,
          distance: distances.get(residue.key) ?? null,
        });
    });
    return map;
  }, [entries]);
  const colors = useMemo(
    () => entries.map((entry) => residueColorLookup(entry.input.chains)),
    [entries]
  );
  const maxDistance = Math.max(
    1,
    ...entries.map((entry) => entry.result?.maxDistance || 0)
  );
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false,
      scene: Viewer | undefined,
      resize: ResizeObserver | undefined;
    setState('loading');
    setError('');
    setHover(null);
    const lost = (event: Event) => {
      event.preventDefault();
      setState('unavailable');
      setError(
        '3D rendering is unavailable. Alignment reports and residue charts still work.'
      );
    };
    element.addEventListener('webglcontextlost', lost, true);
    void loadMolecularViewer()
      .then((library) => {
        if (disposed) return;
        scene = library.createViewer(element, {
          backgroundColor: '#06101e',
          antialias: true,
          hoverDuration: 0,
        }) as Viewer;
        viewer.current = scene;
        for (const entry of entries)
          scene.addModel(
            comparisonPdb(entry.input, entry.chain, entry.result?.transform),
            'pdb'
          );
        scene.setClickable({}, true, (atom, _, event) => {
          const hit = lookup.get(`${atom.model}:${atom.chain}:${atom.resi}`);
          if (hit && !callbacks.current.hidden.includes(hit.entry.id))
            callbacks.current.onPick(
              hit.entry.id,
              hit.residue.key,
              Boolean(event?.shiftKey || event?.ctrlKey || event?.metaKey)
            );
        });
        scene.setHoverable(
          {},
          true,
          (atom) => {
            const hit = lookup.get(`${atom.model}:${atom.chain}:${atom.resi}`);
            if (!disposed)
              setHover(
                hit && !callbacks.current.hidden.includes(hit.entry.id)
                  ? hit
                  : null
              );
          },
          () => {
            if (!disposed) setHover(null);
          }
        );
        scene.setProjection('orthographic');
        const fixed = entries[0],
          saved = camera.current;
        if (
          saved &&
          saved.id === fixed.id &&
          saved.input === fixed.input &&
          saved.chain === fixed.chain
        )
          scene.setView(saved.view);
        else {
          scene.zoomTo();
          scene.zoom(1.4);
        }
        resize = new ResizeObserver(() => scene?.resize());
        resize.observe(element);
        setSceneVersion((value) => value + 1);
        setState('ready');
      })
      .catch((e) => {
        if (disposed) return;
        setState('unavailable');
        setError(
          e instanceof Error ? e.message : 'The overlay could not be opened.'
        );
        resize?.disconnect();
        scene?.destroy();
        viewer.current = null;
        element.replaceChildren();
      });
    return () => {
      disposed = true;
      if (scene && entries[0])
        camera.current = {
          id: entries[0].id,
          input: entries[0].input,
          chain: entries[0].chain,
          view: scene.getView(),
        };
      resize?.disconnect();
      scene?.destroy();
      viewer.current = null;
      element.removeEventListener('webglcontextlost', lost, true);
      element.replaceChildren();
    };
  }, [entries, lookup]);
  useLayoutEffect(() => {
    const scene = viewer.current;
    if (state !== 'ready' || !scene) return;
    scene.setStyle({}, {});
    entries.forEach((entry, model) => {
      if (hidden.includes(entry.id)) return;
      const colorfunc = (atom: Atom) => {
        if (color !== 'Structure' && color !== 'Difference')
          return residueColor(color, atom, colors[model], '#7a8799');
        const hit = lookup.get(`${model}:${atom.chain}:${atom.resi}`);
        if (color === 'Structure') return proteinColor(entry.number);
        if (!entry.result) return '#73c5ff';
        if (hit?.distance == null) return '#7a8799';
        const t = hit.distance / maxDistance,
          rgb = [92 + 163 * t, 188 - 99 * t, 237 - 119 * t].map(Math.round);
        return (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
      };
      scene.setStyle(
        { model },
        { cartoon: { colorfunc }, line: { colorfunc, opacity: 0.15 } }
      );
      if (entry.id === inspectionId) {
        const positions =
          entry.input.chains
            .find((c) => c.id === entry.chain)
            ?.residues.filter((r) => selected.has(r.key))
            .map((r) => r.viewerPosition) || [];
        if (positions.length)
          scene.setStyle(
            { model, resi: positions },
            {
              cartoon: { color: '#ffdc76' },
              stick: { color: '#ffdc76', radius: 0.18 },
            }
          );
      }
      if (hover?.entry === entry)
        scene.setStyle(
          { model, resi: hover.residue.viewerPosition },
          {
            cartoon: { color: '#f38bff' },
            stick: { color: '#f38bff', radius: 0.23 },
            sphere: { color: '#f38bff', radius: 0.35 },
          }
        );
    });
    scene.render();
  }, [
    state,
    sceneVersion,
    entries,
    hidden,
    color,
    colors,
    lookup,
    inspectionId,
    selected,
    hover,
    maxDistance,
  ]);
  useEffect(() => {
    viewer.current?.setHover(null);
    setHover(null);
  }, [hidden, inspectionId]);
  useEffect(() => {
    if (!focus || state !== 'ready' || !viewer.current) return;
    const model = entries.findIndex((entry) => entry.id === inspectionId),
      entry = entries[model];
    if (!entry) return;
    const positions =
      entry.input.chains
        .find((c) => c.id === entry.chain)
        ?.residues.filter((r) => selected.has(r.key))
        .map((r) => r.viewerPosition) || [];
    viewer.current.zoomTo(
      positions.length ? { model, resi: positions } : { model }
    );
    viewer.current.render();
    // Only explicit focus requests move the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);
  const preview = hover
    ? residuePreview(
        hover.residue,
        hover.entry.chain,
        evidence[hover.entry.id]?.reference || null,
        evidence[hover.entry.id]?.mapping || null
      )
    : null;
  return (
    <div
      data-multiple-viewer={state}
      data-model-count={entries.length}
      data-visible-count={entries.filter((e) => !hidden.includes(e.id)).length}
      data-color-mode={color}
    >
      <div
        className={styles.viewport}
        onPointerLeave={() => {
          viewer.current?.setHover(null);
          setHover(null);
        }}
        onPointerDown={() => {
          viewer.current?.setHover(null);
          setHover(null);
        }}
      >
        <div
          ref={host}
          className={styles.canvas}
          role="img"
          aria-label="Aligned Protein Structures"
        />
        {state === 'loading' && (
          <p role="status" className={styles.overlayMessage}>
            Opening The Overlay…
          </p>
        )}
        {entries.every((e) => hidden.includes(e.id)) && (
          <p className={styles.overlayMessage}>
            Select A Structure Above To Show It
          </p>
        )}
        {hover && (
          <div role="tooltip" className={styles.tooltip}>
            <strong>
              {hover.entry.label} · {hover.residue.name} {hover.residue.number}{' '}
              · Chain {hover.entry.chain || 'Unnamed'}
            </strong>
            <p>{hover.entry.input.name}</p>
            {hover.distance != null && (
              <p>
                {hover.distance.toFixed(2)} Å From The Paired Reference Residue
              </p>
            )}
            <small>Click To Inspect This Protein And Residue</small>
            {preview?.annotations.slice(0, 2).map((a) => (
              <p key={a.id}>
                {a.source} · {a.description || a.category}
              </p>
            ))}
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className={styles.warning}>
          {error}
        </p>
      )}
      <div className={styles.controls}>
        <label>
          Color By
          <select
            value={color}
            onChange={(e) => setColor(e.target.value as ProteinColorMode)}
          >
            <option>Structure</option>
            <option>Difference</option>
            {EXTRA_COLOR_MODES.map((mode) => (
              <option key={mode}>{mode}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={state !== 'ready'}
          onClick={() => {
            viewer.current?.zoomTo();
            viewer.current?.zoom(1.4);
            viewer.current?.render();
          }}
        >
          Reset View
        </button>
        <button
          type="button"
          disabled={state !== 'ready'}
          onClick={() => {
            try {
              const link = document.createElement('a');
              link.href = viewer.current!.pngURI();
              link.download = 'multiple-protein-overlay.png';
              link.click();
            } catch {
              setError(
                'The image could not be exported. Try resetting the view.'
              );
            }
          }}
        >
          Download Image
        </button>
      </div>
      {color === 'Structure' ? (
        <p className={styles.note}>
          Each protein uses the color shown above. Yellow marks selected
          residues; pink marks the hovered residue. Selections and annotations
          belong to the inspected protein.
        </p>
      ) : (
        <ProteinColorLegend mode={color} comparison maxDistance={maxDistance} />
      )}
      {color === 'Difference' && (
        <p className={styles.note}>
          Distances use each protein’s own fit to the reference. The reference
          is blue. Gray residues have no paired reference residue.
        </p>
      )}
    </div>
  );
}
