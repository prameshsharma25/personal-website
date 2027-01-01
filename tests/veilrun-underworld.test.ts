import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeUnderworld,
  buyBlade,
  equipBlade,
  buyUnderworldService,
  beginUnderworldJob,
  collectUnderworldJob,
  chooseLedgerRecipient,
  finishUnderworldJob,
  claimUnderworldCache,
  restUnderworld,
  tickUnderworld,
  absorbUnderworldDamage,
  BLADES,
} from '../neon-district-app/src/underworld.mjs';
import {
  buildUnderworldShell,
  UNDERWORLD_POINTS,
  UNDERWORLD_SPACES,
  underworldGoal,
} from '../neon-district-app/src/underworld-plan.mjs';
import {
  normalizeSave,
  serializeSave,
  parseSaveFile,
} from '../neon-district-app/src/save.mjs';
import {
  createFighter,
  createMeleeWorld,
} from '../neon-district-app/src/melee.mjs';
import { createRoutePlanner } from '../neon-district-app/src/route-guidance.mjs';

test('all entrances and underground destinations share a physically open floor plan', () => {
  const shell = buildUnderworldShell();
  const boxes = shell.walls.map((w) => ({
    minX: w.x - w.w / 2,
    maxX: w.x + w.w / 2,
    minZ: w.z - w.d / 2,
    maxZ: w.z + w.d / 2,
    minY: 0,
    maxY: 5.8,
  }));
  const planner = createRoutePlanner({
    boxes,
    bounds: 96,
    cell: 1,
    radius: 0.72,
  });
  const field = planner.begin({ x: 0, z: 68 });
  while (!field.ready) field.advance(20);
  for (const p of [
    ...UNDERWORLD_POINTS,
    { id: 'west', x: -68, z: 0 },
    { id: 'east', x: 68, z: 0 },
    { id: 'north', x: 0, z: -68 },
  ]) {
    const route = field.route(p);
    assert.ok(route, p.id);
    for (const segment of route.segments) {
      const n = Math.ceil(segment.distance / 0.25);
      for (let i = 0; i <= n; i++) {
        const x =
            segment.from.x +
            ((segment.to.x - segment.from.x) * i) / Math.max(1, n),
          z =
            segment.from.z +
            ((segment.to.z - segment.from.z) * i) / Math.max(1, n);
        assert.ok(
          UNDERWORLD_SPACES.some(
            (r) => Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2
          ),
          p.id
        );
      }
    }
  }
});
test('ledger must be collected, has exactly one recipient and pays once', () => {
  for (const recipient of ['rook', 'vale']) {
    const s = normalizeUnderworld();
    assert.equal(beginUnderworldJob(s, 'ledger'), true);
    assert.equal(beginUnderworldJob(s, 'filters'), false);
    assert.equal(finishUnderworldJob(s, 'rook'), null);
    assert.equal(collectUnderworldJob(s, 'filters'), false);
    assert.equal(collectUnderworldJob(s, 'ledger'), true);
    assert.equal(collectUnderworldJob(s, 'ledger'), false);
    chooseLedgerRecipient(s, recipient);
    assert.equal(underworldGoal(s)?.id, recipient);
    const result = finishUnderworldJob(s, recipient);
    assert.equal(result?.credits, recipient === 'rook' ? 480 : 320);
    assert.equal(s.ledgerChoice, recipient);
    assert.equal(finishUnderworldJob(s, recipient), null);
    tickUnderworld(s, 90);
    assert.equal(beginUnderworldJob(s, 'ledger'), false);
  }
});
test('repeatable jobs require pickup and delivery and honor persisted client cooldowns', () => {
  const s = normalizeUnderworld();
  beginUnderworldJob(s, 'filters');
  assert.equal(underworldGoal(s)?.id, 'filters');
  collectUnderworldJob(s, 'filters');
  assert.equal(finishUnderworldJob(s, 'rook'), null);
  assert.equal(finishUnderworldJob(s, 'vale')?.credits, 160);
  assert.equal(beginUnderworldJob(s, 'filters'), false);
  tickUnderworld(s, 30);
  const restored = normalizeUnderworld(s);
  assert.equal(restored.cooldown.vale, 30);
  tickUnderworld(restored, 30);
  assert.equal(beginUnderworldJob(restored, 'filters'), true);
  assert.equal(restored.shelter, 1);
});
test('weapon transactions reject insufficient funds, locks and duplicate purchases without mutation', () => {
  const s = normalizeUnderworld(),
    before = structuredClone(s);
  assert.equal(buyBlade(s, 'streetsteel', 419).ok, false);
  assert.deepEqual(s, before);
  assert.equal(buyBlade(s, 'ghost', 5000).ok, false);
  assert.deepEqual(s, before);
  assert.equal(buyBlade(s, 'unknown', 5000).ok, false);
  assert.deepEqual(s, before);
  assert.equal(buyBlade(s, 'streetsteel', 1000).credits, 580);
  assert.equal(s.equipped, 'streetsteel');
  assert.equal(buyBlade(s, 'streetsteel', 580).credits, 580);
  assert.equal(equipBlade(s, 'redline'), false);
  s.syndicate = 2;
  assert.equal(buyBlade(s, 'ghost', 1000).credits, 208);
  assert.equal(equipBlade(s, 'streetsteel'), true);
});
test('vests absorb finite combat damage, discounted repairs and medical services charge only when useful', () => {
  const s = normalizeUnderworld();
  s.shelter = 2;
  assert.equal(buyUnderworldService(s, 'armour', 194).ok, false);
  assert.equal(s.armourOwned, false);
  assert.equal(buyUnderworldService(s, 'armour', 300).credits, 105);
  assert.equal(absorbUnderworldDamage(s, 40), 30);
  assert.equal(s.armour, 50);
  assert.equal(absorbUnderworldDamage(s, 400), 350);
  assert.equal(s.armour, 0);
  assert.equal(absorbUnderworldDamage(s, 10), 10);
  assert.equal(buyUnderworldService(s, 'armour', 100).credits, 55);
  assert.equal(buyUnderworldService(s, 'armour', 100).credits, 100);
  assert.equal(buyUnderworldService(s, 'clinic', 100, 100).credits, 100);
  assert.equal(buyUnderworldService(s, 'clinic', 20, 40).health, 40);
  assert.equal(buyUnderworldService(s, 'clinic', 100, 40).health, 100);
});
test('cache and rest cannot be farmed by repeated interaction or save reload', () => {
  const s = normalizeUnderworld();
  assert.equal(claimUnderworldCache(s), 85);
  assert.equal(claimUnderworldCache(s), 0);
  assert.equal(restUnderworld(s, 'signal', 50).health, 68);
  assert.equal(restUnderworld(s, 'signal', 68).health, 68);
  const saved = normalizeUnderworld(s);
  assert.equal(claimUnderworldCache(saved), 0);
  assert.equal(restUnderworld(saved, 'signal', 68).health, 68);
  tickUnderworld(saved, 90);
  assert.equal(restUnderworld(saved, 'signal', 68).health, 86);
  assert.equal(restUnderworld(saved, 'bad', 30).health, 30);
});
test('old saves retain their katana; jobs, weapon selection and faction consequences survive export/import', () => {
  const legacy = normalizeSave({ katanaOwned: true });
  assert.deepEqual(legacy.underworld.owned, ['mono']);
  const s = normalizeUnderworld();
  s.shelter = 2;
  buyBlade(s, 'ghost', 1000);
  beginUnderworldJob(s, 'ledger');
  collectUnderworldJob(s, 'ledger');
  chooseLedgerRecipient(s, 'vale');
  const save = normalizeSave({ underworld: s, credits: 765 });
  assert.equal(save.katanaOwned, true);
  assert.deepEqual(parseSaveFile(serializeSave(save)), save);
  const hostile = normalizeUnderworld({
    owned: ['unknown', 'ghost', 'ghost'],
    equipped: 'unknown',
    armour: 999,
    syndicate: Infinity,
    job: { id: 'unknown' },
    ledgerChoice: 'both',
  });
  assert.deepEqual(hostile.owned, ['ghost']);
  assert.equal(hostile.equipped, 'ghost');
  assert.equal(hostile.armour, 0);
  assert.equal(hostile.job, null);
  for (const id of ['constructor', '__proto__', 'toString'])
    assert.equal(normalizeUnderworld({ job: { id } }).job, null);
  assert.equal(
    normalizeUnderworld({
      ledgerChoice: 'vale',
      job: { id: 'ledger', stage: 'deliver' },
    }).job,
    null
  );
});
test('purchased blade tradeoffs feed the actual combat posture and damage profiles', () => {
  const costs = [];
  for (const blade of [
    BLADES.streetsteel,
    BLADES.mono,
    BLADES.redline,
    BLADES.ghost,
  ]) {
    const world = createMeleeWorld(),
      fighter = world.add(
        createFighter('player', {
          damageScale: blade.damage,
          attackCostScale: blade.effort,
        })
      );
    assert.equal(world.slash(fighter), true);
    costs.push(100 - fighter.posture);
    const enemy = world.add(
      createFighter('enemy', { z: -2, yaw: Math.PI, armed: false })
    );
    for (let i = 0; i < 100; i++) world.step(1 / 120);
    assert.equal(100 - enemy.health, Math.round(28 * blade.damage));
  }
  assert.ok(costs[2] > costs[1] && costs[1] > costs[0] && costs[0] > costs[3]);
});
