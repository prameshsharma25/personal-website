// Loaded only in the browser when the homepage structure enters the viewport.
export type MolecularViewer = {
  addModel: (data: string, format: string, options?: object) => unknown;
  addCylinder: (spec: object) => unknown;
  removeAllShapes: () => void;
  removeAllModels: () => void;
  addLabel: (text: string, style: object, selection?: object, noShow?: boolean) => unknown;
  removeLabels: (labels: unknown[]) => void;
  setStyle: (selection: object, style: object) => void;
  setProjection: (projection: string) => void;
  zoomTo: (selection?: object) => void;
  zoom: (factor: number) => void;
  rotate: (angle: number, axis: string) => void;
  getView: () => number[];
  setView: (view: number[]) => void;
  render: () => void;
  resize: () => void;
  spin: (axis: string | boolean, speed?: number) => void;
  destroy: () => void;
};
type MolecularLibrary = { createViewer: (element: HTMLElement, config: object) => MolecularViewer };
declare global { interface Window { $3Dmol?: MolecularLibrary } }
let pending: Promise<MolecularLibrary> | undefined;
const configured = new WeakMap<MolecularLibrary, MolecularLibrary>();
function rotationOnly(library: MolecularLibrary): MolecularLibrary {
  const existing = configured.get(library);
  if (existing) return existing;
  const wrapped = {
    createViewer(element: HTMLElement, config: object) {
      // Keep programmatic fitting, but own gestures so wheel/pinch never move
      // the camera or consume page scrolling. All molecular viewers share this.
      const viewer = library.createViewer(element, { ...config, nomouse: true });
      const events = new AbortController();
      const pointers = new Set<number>();
      let drag: { id: number; x: number; y: number } | null = null;
      element.style.touchAction = 'pan-y pinch-zoom';
      element.dataset.zoom = 'locked';
      element.querySelectorAll('canvas').forEach(canvas => { canvas.style.touchAction = 'pan-y pinch-zoom'; });
      element.addEventListener('pointerdown', event => {
        pointers.add(event.pointerId);
        if (event.button !== 0 || pointers.size !== 1) { drag = null; return; }
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        element.setPointerCapture(event.pointerId);
      }, { signal: events.signal });
      element.addEventListener('pointermove', event => {
        if (!drag || drag.id !== event.pointerId || pointers.size !== 1) return;
        viewer.rotate((event.clientX - drag.x) * .45, 'y');
        viewer.rotate((event.clientY - drag.y) * .45, 'x');
        drag.x = event.clientX; drag.y = event.clientY;
        viewer.render();
      }, { signal: events.signal });
      const end = (event: PointerEvent) => { pointers.delete(event.pointerId); drag = null; };
      element.addEventListener('pointerup', end, { signal: events.signal });
      element.addEventListener('pointercancel', end, { signal: events.signal });
      element.addEventListener('lostpointercapture', end, { signal: events.signal });
      const destroy = viewer.destroy.bind(viewer);
      viewer.destroy = () => { events.abort(); pointers.clear(); destroy(); };
      return viewer;
    },
  };
  configured.set(library, wrapped);
  return wrapped;
}
export function loadMolecularViewer() {
  if (window.$3Dmol) return Promise.resolve(rotationOnly(window.$3Dmol));
  if (pending) return pending;
  pending = new Promise<MolecularLibrary>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/3dmol/3Dmol-3.0.0.min.js'; script.async = true;
    script.onload = () => { if (window.$3Dmol) resolve(rotationOnly(window.$3Dmol)); else { pending = undefined; script.remove(); reject(new Error('Viewer unavailable')); } };
    script.onerror = () => { pending = undefined; script.remove(); reject(new Error('Viewer unavailable')); };
    document.head.appendChild(script);
  });
  return pending;
}
