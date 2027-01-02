import type { Page } from '@playwright/test';

// Follow the same camera fixture and W input as a manual walk, but observe
// braking in the browser. Protocol round trips can otherwise miss a waypoint
// entirely on software renderers and repeatedly reverse at full speed.
export async function walkWithKeys(
  page: Page,
  target: { x: number; z: number },
  { radius = 0.8, timeout = 30000 } = {}
) {
  await page.evaluate(
    ({ target, radius, timeout }) =>
      new Promise<void>((resolve, reject) => {
        const game = window as any;
        let held = false;
        let braking = false;
        let pulse = false;
        let frame = 0;
        function forward(on: boolean) {
          if (held === on) return;
          held = on;
          (document.activeElement || document).dispatchEvent(
            new KeyboardEvent(on ? 'keydown' : 'keyup', {
              key: 'w',
              code: 'KeyW',
              bubbles: true,
              cancelable: true,
            })
          );
        }
        const timer = setTimeout(() => {
          cancelAnimationFrame(frame);
          forward(false);
          reject(
            new Error(
              `Walk timed out: ${JSON.stringify(game.neonDistrictDiagnostics().position)} toward ${JSON.stringify(target)}`
            )
          );
        }, timeout);
        function tick() {
          const d = game.neonDistrictDiagnostics();
          const distance = Math.hypot(
            d.position.x - target.x,
            d.position.z - target.z
          );
          const speed = Math.hypot(d.motion.vx, d.motion.vz);
          if (d.paused) {
            forward(false);
          } else if (pulse) {
            // One rendered frame of real input, then let momentum settle.
            forward(false);
            pulse = false;
            braking = true;
          } else if (braking && speed >= 0.12) {
            forward(false);
          } else if (distance < radius && speed < 0.12) {
            forward(false);
            clearTimeout(timer);
            resolve();
            return;
          } else if (distance < 3 && speed >= 0.12) {
            forward(false);
            braking = true;
          } else {
            game.veilrunTest.lookAt({ x: target.x, z: target.z });
            braking = false;
            forward(true);
            pulse = distance < 3;
          }
          frame = requestAnimationFrame(tick);
        }
        tick();
      }),
    { target, radius, timeout }
  );
}
