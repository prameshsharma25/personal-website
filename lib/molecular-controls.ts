import type { MolecularViewer } from './molecular-viewer';

export const molecularControlHint =
  'Drag to rotate. Scroll or pinch to zoom. Arrow keys rotate; + and − zoom; Home resets the view.';

/** Add keyboard equivalents and pause automatic motion when a reader takes over. */
export function bindMolecularControls(
  host: HTMLElement,
  scene: MolecularViewer,
  reset: () => void,
  onInteract: () => void = () => {}
) {
  const takeControl = () => {
    scene.spin(false);
    onInteract();
  };
  const pointer = () => {
    host.focus({ preventScroll: true });
    takeControl();
  };
  const keyboard = (event: KeyboardEvent) => {
    const turns: Record<string, [number, string]> = {
      ArrowLeft: [-15, 'vy'],
      ArrowRight: [15, 'vy'],
      ArrowUp: [-15, 'vx'],
      ArrowDown: [15, 'vx'],
    };
    if (
      !turns[event.key] &&
      !['+', '=', '-', '_', 'Home', '0'].includes(event.key)
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    takeControl();
    if (turns[event.key]) scene.rotate(...turns[event.key]);
    else if (event.key === '+' || event.key === '=') scene.zoom(1.15);
    else if (event.key === '-' || event.key === '_') scene.zoom(1 / 1.15);
    else reset();
    scene.render();
  };
  host.addEventListener('pointerdown', pointer);
  host.addEventListener('wheel', takeControl, { passive: true });
  host.addEventListener('keydown', keyboard);
  return () => {
    host.removeEventListener('pointerdown', pointer);
    host.removeEventListener('wheel', takeControl);
    host.removeEventListener('keydown', keyboard);
  };
}
