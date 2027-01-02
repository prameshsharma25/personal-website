import type { Page } from '@playwright/test';

// A renderer can take longer than the parry window to answer a browser-protocol
// round trip. React in the browser on the observed combat frame instead. These
// events still use the game's input handlers, clock, blade contact and damage;
// the fixture only asks the opponent to begin its normal attack.
export async function reactToAttack(
  page: Page,
  id: string,
  action: 'guard' | 'strike' | 'parry-and-counter',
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
        const parries = game.neonDistrictDiagnostics().melee.parries;
        let guarding = false;
        const target = document.activeElement || document;
        function guard(on: boolean) {
          target.dispatchEvent(
            new KeyboardEvent(on ? 'keydown' : 'keyup', {
              key: 'q',
              code: 'KeyQ',
              bubbles: true,
              cancelable: true,
            })
          );
        }
        function strike() {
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
        function react() {
          const melee = game.neonDistrictDiagnostics().melee;
          const fighter = melee.fighters.find((f: any) => f.id === id);
          if (!fighter || performance.now() - started > 10000) {
            if (guarding) guard(false);
            reject(new Error('Opponent never reached the reaction frame'));
            return;
          }
          if (guarding) {
            if (melee.parries > parries) {
              const player = melee.fighters.find((f: any) => f.id === 'player');
              guard(false);
              if (!player?.riposte) {
                reject(new Error('Parry counter window was missed'));
                return;
              }
              strike();
              resolve();
            } else {
              requestAnimationFrame(react);
            }
            return;
          }
          if (fighter.attackAge < at) {
            requestAnimationFrame(react);
            return;
          }
          // A low-rate renderer may first show the reaction frame just as the
          // blade starts moving. Guarding is still valid before actual contact.
          if (
            fighter.phase !== 'windup' &&
            !(action !== 'strike' && fighter.phase === 'strike')
          ) {
            reject(
              new Error(
                `Missed wind-up: ${fighter.phase} at ${fighter.attackAge}`
              )
            );
            return;
          }
          if (action !== 'strike') {
            guard(true);
            if (action === 'parry-and-counter') {
              guarding = true;
              requestAnimationFrame(react);
              return;
            }
          } else {
            strike();
          }
          resolve();
        }
        react();
      }),
    { id, action, at, cut }
  );
}
