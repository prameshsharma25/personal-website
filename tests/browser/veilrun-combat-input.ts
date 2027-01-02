import type { Page } from '@playwright/test';

// A renderer can take longer than the parry window to answer a browser-protocol
// round trip. React in the browser on the observed combat frame instead. These
// events still use the game's input handlers, clock, blade contact and damage;
// the fixture only asks the opponent to begin its normal attack.
export async function reactToAttack(
  page: Page,
  id: string,
  action: 'guard' | 'strike',
  at: number,
  cut = 0
) {
  await page.evaluate(
    ({ id, action, at, cut }) =>
      new Promise<void>((resolve, reject) => {
        const game = window as any;
        if (!game.veilrunTest.enemyKatanaAttack(id, cut)) {
          reject(new Error('Opponent could not start its attack'));
          return;
        }
        const started = performance.now();
        function react() {
          const fighter = game
            .neonDistrictDiagnostics()
            .melee.fighters.find((f: any) => f.id === id);
          if (!fighter || performance.now() - started > 10000) {
            reject(new Error('Opponent never reached the reaction frame'));
            return;
          }
          if (fighter.attackAge < at) {
            requestAnimationFrame(react);
            return;
          }
          if (fighter.phase !== 'windup') {
            reject(
              new Error(
                `Missed wind-up: ${fighter.phase} at ${fighter.attackAge}`
              )
            );
            return;
          }
          const target = document.activeElement || document;
          if (action === 'guard') {
            target.dispatchEvent(
              new KeyboardEvent('keydown', {
                key: 'q',
                code: 'KeyQ',
                bubbles: true,
                cancelable: true,
              })
            );
          } else {
            for (const type of ['mousedown', 'mouseup']) {
              target.dispatchEvent(
                new MouseEvent(type, {
                  button: 0,
                  bubbles: true,
                  cancelable: true,
                })
              );
            }
          }
          resolve();
        }
        react();
      }),
    { id, action, at, cut }
  );
}
