import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NIGHT_MARKETS,
  NIGHT_VENUES,
  NIGHT_SERVICES,
  NIGHT_WALKS,
  COURT_PASSAGES,
  COURT_WALL_SEGMENTS,
  purchaseNightService,
} from '../neon-district-app/src/kabuki-nightlife-plan.mjs';

test('night market paths and all venue doors clear the authored buildings with a player capsule', () => {
  const buildings = [...NIGHT_MARKETS, ...NIGHT_VENUES];
  const blocked = (x: number, z: number) =>
    buildings.find(
      (b) =>
        Math.abs(b.x - x) < b.w / 2 + 0.72 && Math.abs(b.z - z) < b.d / 2 + 0.72
    );
  for (const v of NIGHT_VENUES)
    assert.equal(blocked(v.frontX, v.frontZ), undefined, v.name);
  for (const r of NIGHT_WALKS)
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i],
        n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.25);
      for (let j = 0; j <= n; j++)
        assert.equal(
          blocked(a.x + ((b.x - a.x) * j) / n, a.z + ((b.z - a.z) * j) / n),
          undefined,
          r.id
        );
    }
});
test('cross passages open both full height walls, and the new precinct stays off public roads', () => {
  for (const z of COURT_PASSAGES)
    assert.equal(
      COURT_WALL_SEGMENTS.some(([a, b]) => z + 0.72 > a && z - 0.72 < b),
      false
    );
  for (const b of [...NIGHT_MARKETS, ...NIGHT_VENUES])
    for (const road of [-330, -198]) {
      assert.ok(Math.abs(road - b.x) > b.w / 2 + 6, b.name);
      assert.ok(Math.abs(road - b.z) > b.d / 2 + 6, b.name);
    }
});
test('bath and food purchases restore only missing health, charge once, and reject insufficient funds', () => {
  for (const s of [
    ...Object.values(NIGHT_SERVICES),
    ...NIGHT_MARKETS.filter((s) => s.price),
  ]) {
    assert.deepEqual(purchaseNightService(s, { health: 100, credits: 500 }), {
      health: 100,
      credits: 500,
      status: 'full',
    });
    assert.deepEqual(
      purchaseNightService(s, { health: 50, credits: s.price - 1 }),
      { health: 50, credits: s.price - 1, status: 'insufficient' }
    );
    const paid = purchaseNightService(s, { health: 91, credits: s.price });
    assert.deepEqual(paid, { health: 100, credits: 0, status: 'purchased' });
    assert.deepEqual(purchaseNightService(s, paid), {
      ...paid,
      status: 'full',
    });
  }
});
test('browsing shops cannot spend money or manufacture inventory', () => {
  for (const s of NIGHT_MARKETS.filter((s) => !s.price))
    assert.deepEqual(purchaseNightService(s, { health: 42, credits: 60 }), {
      health: 42,
      credits: 60,
      status: 'browse',
    });
});
