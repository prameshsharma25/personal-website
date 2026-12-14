import { useEffect, useRef, useState } from 'react';
import {
  loadMolecularViewer,
  type MolecularViewer,
} from '../lib/molecular-viewer';
import {
  foldingFile,
  frameFoldingModel,
  styleFoldingModel,
  type FoldingTopic,
} from '../lib/protein-folding';
import styles from '../styles/ProteinFolding.module.css';
import {
  bindMolecularControls,
  molecularControlHint,
} from '../lib/molecular-controls';

type Presentation = {
  topic: FoldingTopic;
  close: boolean;
  guides: boolean;
  rotation: number;
  resetViewKey: number;
};

export default function ProteinForcesModel({
  topic,
  close,
  guides,
  rotation,
  resetViewKey = 0,
  onReady,
}: {
  topic: FoldingTopic;
  close: boolean;
  guides: boolean;
  rotation: number;
  resetViewKey?: number;
  onReady: (ready: boolean) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const redraw = useRef<((previous?: Presentation) => void) | null>(null);
  const latest = useRef({ topic, close, guides, rotation, resetViewKey });
  const [state, setState] = useState<'poster' | 'loading' | 'ready'>('poster');

  useEffect(() => {
    const previous = latest.current;
    latest.current = { topic, close, guides, rotation, resetViewKey };
    redraw.current?.(previous);
  }, [topic, close, guides, rotation, resetViewKey]);

  useEffect(() => {
    onReady(state === 'ready');
    return () => onReady(false);
  }, [state, onReady]);

  useEffect(() => {
    const element = host.current!;
    const controller = new AbortController();
    let scene: MolecularViewer | null = null;
    let resize: ResizeObserver | undefined;
    let unbind: (() => void) | undefined;
    let cancelled = false;
    let started = false;
    const lost = (event: Event) => {
      event.preventDefault();
      redraw.current = null;
      setState('poster');
    };
    element.addEventListener('webglcontextlost', lost, true);
    async function load() {
      setState('loading');
      try {
        const [library, response] = await Promise.all([
          loadMolecularViewer(),
          fetch(foldingFile, { signal: controller.signal }),
        ]);
        if (!response.ok) throw new Error('Structure unavailable');
        const pdb = await response.text();
        if (!pdb.includes('ATOM')) throw new Error('Invalid structure');
        if (cancelled) return;
        scene = library.createViewer(element, {
          backgroundColor: '#fff7ed',
          backgroundAlpha: 0,
          antialias: true,
          cartoonQuality: 8,
          disableFog: true,
          nomouse: false,
        });
        scene.setProjection('orthographic');
        scene.addModel(pdb, 'pdb', { keepH: false });
        const neutral = scene.getView();
        let resetView: number[] = [];
        const fit = () => {
          if (!scene) return;
          scene.setView(neutral);
          const current = latest.current;
          frameFoldingModel(
            scene,
            current.topic,
            current.close,
            element.clientWidth,
            element.clientHeight
          );
          resetView = scene.getView();
        };
        redraw.current = (previous) => {
          if (!scene || !element.clientWidth || !element.clientHeight) return;
          const current = latest.current;
          if (
            !previous ||
            previous.topic !== current.topic ||
            previous.close !== current.close ||
            previous.guides !== current.guides
          ) {
            styleFoldingModel(
              scene,
              current.topic,
              current.close,
              current.guides
            );
          }
          if (
            !previous ||
            previous.topic !== current.topic ||
            previous.close !== current.close ||
            previous.resetViewKey !== current.resetViewKey
          ) {
            fit();
            scene.rotate(current.rotation, 'vy');
          } else if (previous.rotation !== current.rotation) {
            scene.rotate(current.rotation - previous.rotation, 'vy');
          }
          scene.render();
        };
        redraw.current();
        unbind = bindMolecularControls(element, scene, () =>
          scene?.setView(resetView)
        );
        resize = new ResizeObserver(() => {
          if (!scene) return;
          const pose = scene.getView();
          scene.resize();
          fit();
          const fitted = [...resetView];
          fitted.splice(4, 4, ...pose.slice(4, 8));
          scene.setView(fitted);
          scene.render();
        });
        resize.observe(element);
        setState('ready');
      } catch {
        if (!cancelled) {
          redraw.current = null;
          unbind?.();
          scene?.destroy();
          scene = null;
          element.replaceChildren();
          setState('poster');
        }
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
      { rootMargin: '150px' }
    );
    observer.observe(element);
    return () => {
      cancelled = true;
      controller.abort();
      observer.disconnect();
      resize?.disconnect();
      unbind?.();
      element.removeEventListener('webglcontextlost', lost, true);
      redraw.current = null;
      scene?.destroy();
      element.replaceChildren();
    };
  }, []);

  return (
    <div
      className={styles.molecule}
      data-viewer={state}
      data-topic={topic}
      data-close={close}
    >
      {/* Coordinate-rendered stills keep each concept visible without WebGL. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/images/biology/folding-${topic}-${close && topic !== 'water' ? 'close' : 'whole'}.webp`}
        width="600"
        height="520"
        alt=""
        className={styles.poster}
      />
      <div
        ref={host}
        className={styles.canvas}
        tabIndex={state === 'ready' ? 0 : undefined}
        role="group"
        aria-label={`BPTI interactive protein model. ${molecularControlHint}`}
        title={molecularControlHint}
      />
    </div>
  );
}
