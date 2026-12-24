import { useEffect, useRef, useState } from 'react';
import {
  loadMolecularViewer,
  type MolecularViewer,
} from '../lib/molecular-viewer';
import {
  bindMolecularControls,
  molecularControlHint,
} from '../lib/molecular-controls';
import styles from '../styles/ProteinStructureHierarchy.module.css';

export type ProteinHierarchyModelKind = 'tertiary' | 'quaternary';

const structures = {
  tertiary: {
    file: '/structures/showcase/1UBQ.pdb',
    label: 'Ubiquitin',
    pdb: '1UBQ',
  },
  quaternary: {
    file: '/structures/showcase/4HHB.pdb',
    label: 'Human hemoglobin',
    pdb: '4HHB',
  },
} as const;

export default function ProteinHierarchyModel({
  kind,
  compact = false,
}: {
  kind: ProteinHierarchyModelKind;
  compact?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>(
    'loading'
  );
  const structure = structures[kind];

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const controller = new AbortController();
    let cancelled = false;
    let started = false;
    let scene: MolecularViewer | null = null;
    let resize: ResizeObserver | undefined;
    let unbind: (() => void) | undefined;

    async function load() {
      try {
        const [library, response] = await Promise.all([
          loadMolecularViewer(),
          fetch(structure.file, { signal: controller.signal }),
        ]);
        if (!response.ok) throw new Error('Structure unavailable');
        const pdb = await response.text();
        if (!pdb.includes('ATOM') || cancelled)
          throw new Error('Invalid structure');
        scene = library.createViewer(element, {
          backgroundColor: '#fff7ed',
          backgroundAlpha: 0,
          antialias: true,
          cartoonQuality: 10,
          disableFog: true,
          nomouse: false,
        });
        scene.setProjection('orthographic');
        scene.addModel(pdb, 'pdb', { keepH: false });
        if (kind === 'quaternary') {
          const colors = ['#4c95b5', '#e0a34c', '#7a9d75', '#9b83bd'];
          ['A', 'B', 'C', 'D'].forEach((chain, index) =>
            scene?.setStyle(
              { chain },
              {
                cartoon: {
                  color: colors[index],
                  thickness: 0.58,
                  arrows: true,
                },
              }
            )
          );
        } else {
          scene.setStyle(
            {},
            {
              cartoon: {
                color: kind === 'secondary' ? '#4d9ca2' : '#d29a4a',
                thickness: 0.58,
                arrows: true,
              },
            }
          );
        }
        scene.zoomTo();
        scene.render();
        unbind = bindMolecularControls(element, scene, () => {
          scene?.zoomTo();
          scene?.render();
        });
        resize = new ResizeObserver(() => {
          if (!scene) return;
          scene.resize();
          scene.render();
        });
        resize.observe(element);
        setState('ready');
      } catch {
        if (!cancelled) setState('unavailable');
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !started) {
          started = true;
          observer.disconnect();
          void load();
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(element);

    return () => {
      cancelled = true;
      controller.abort();
      observer.disconnect();
      resize?.disconnect();
      unbind?.();
      scene?.destroy();
      element.replaceChildren();
    };
  }, [kind, structure.file]);

  return (
    <div className={`${styles.model} ${compact ? styles.compactModel : ''}`}>
      <div
        ref={host}
        className={styles.canvas}
        role="group"
        aria-label={`${structure.label}, PDB ${structure.pdb}. ${molecularControlHint}`}
        tabIndex={state === 'ready' ? 0 : undefined}
        title={molecularControlHint}
      />
      {state !== 'ready' && (
        <p className={styles.modelStatus} role="status">
          {state === 'unavailable'
            ? 'The structure viewer could not load.'
            : 'Loading experimental structure…'}
        </p>
      )}
      <a
        className={styles.structureLabel}
        href={`https://www.rcsb.org/structure/${structure.pdb}`}
        target="_blank"
        rel="noreferrer"
      >
        {structure.label} · PDB {structure.pdb} ↗
      </a>
      {state === 'ready' && (
        <span className={styles.modelHint}>
          Drag to turn · Scroll or pinch to zoom · Arrow keys turn
        </span>
      )}
    </div>
  );
}
