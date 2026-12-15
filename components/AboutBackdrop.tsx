import { useEffect, useRef, useState } from 'react';
import structures from '../data/project-structures.json';
import {
  loadMolecularViewer,
  type MolecularViewer,
} from '../lib/molecular-viewer';
import styles from '../styles/AboutBackdrop.module.css';

function BackgroundProtein({
  model,
  enabled,
  className,
}: {
  model: 'aboutGfp' | 'aboutHemoglobin';
  enabled: boolean;
  className: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const structure = structures[model];

  useEffect(() => {
    setReady(false);
    setSpinning(false);
    if (!enabled || !host.current) return;
    const element = host.current;
    const controller = new AbortController();
    let scene: MolecularViewer | null = null;
    let cancelled = false;
    let visible = false;
    let loading = false;
    let failed = false;

    function updateMotion() {
      const active = visible && !document.hidden && !failed;
      if (active && !scene && !loading) void load();
      scene?.spin(active ? 'vy' : false, 0.12);
      setSpinning(active && Boolean(scene));
    }

    async function load() {
      loading = true;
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
          backgroundAlpha: 0,
          antialias: true,
          cartoonQuality: 6,
          disableFog: true,
          nomouse: true,
        });
        scene.setProjection('orthographic');
        scene.addModel(pdb, 'pdb', { keepH: false });
        scene.setStyle(
          {},
          {
            cartoon: {
              color: structure.colors[0],
              thickness: 0.5,
              arrows: true,
            },
          }
        );
        scene.zoomTo();
        scene.rotate(structure.rotateY, 'y');
        scene.rotate(structure.rotateX, 'x');
        scene.zoom(structure.zoom);
        scene.render();
        setReady(true);
        updateMotion();
      } catch {
        if (!cancelled) {
          failed = true;
          scene?.destroy();
          scene = null;
          element.replaceChildren();
          setReady(false);
          setSpinning(false);
        }
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updateMotion();
    });
    observer.observe(element);
    const resize = new ResizeObserver(() => scene?.resize());
    resize.observe(element);
    const lost = (event: Event) => {
      event.preventDefault();
      failed = true;
      scene?.spin(false);
      setReady(false);
      setSpinning(false);
    };
    element.addEventListener('webglcontextlost', lost, true);
    document.addEventListener('visibilitychange', updateMotion);
    return () => {
      cancelled = true;
      controller.abort();
      observer.disconnect();
      resize.disconnect();
      element.removeEventListener('webglcontextlost', lost, true);
      document.removeEventListener('visibilitychange', updateMotion);
      scene?.spin(false);
      scene?.destroy();
      element.replaceChildren();
    };
  }, [enabled, structure]);

  return (
    <div
      className={`${styles.structure} ${className}`}
      data-background-protein={model}
      data-viewer={ready ? 'ready' : 'poster'}
      data-spinning={spinning}
    >
      {/* Shaded local renders also work without JavaScript or WebGL. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={structure.poster}
        alt=""
        width="600"
        height="600"
        className={styles.poster}
      />
      <div ref={host} className={styles.canvas} />
    </div>
  );
}

export default function AboutBackdrop() {
  const [animated, setAnimated] = useState(false);
  useEffect(() => {
    const preference = matchMedia(
      '(min-width: 1024px) and (prefers-reduced-motion: no-preference)'
    );
    const update = () => setAnimated(preference.matches);
    update();
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  return (
    <div className={styles.backdrop} aria-hidden="true">
      <BackgroundProtein
        model="aboutGfp"
        enabled={animated}
        className={styles.alpha}
      />
      <BackgroundProtein
        model="aboutHemoglobin"
        enabled={animated}
        className={styles.beta}
      />
    </div>
  );
}
