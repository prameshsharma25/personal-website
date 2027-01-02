import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bodyOverlaps,
  clearBodyPath,
  planBuildingLanding,
  solidSurfaceAt,
} from '../neon-district-app/src/building-traversal.mjs';
const tower = {
  minX: -12,
  maxX: 12,
  minZ: -12,
  maxZ: 12,
  minY: 0,
  maxY: 30,
  roofY: 30,
  walkableTop: true,
  label: 'Test tower',
};
test('roof approaches clear the full body, then land inside the exposed deck', () => {
  for (const hit of [
    { x: 0, y: 29, z: -12 },
    { x: 12, y: 29, z: 0 },
    { x: -12, y: 29, z: -11 },
  ]) {
    const player = { x: hit.x * 2, y: 4, z: hit.z * 2 };
    const plan = planBuildingLanding({ hit, player, boxes: [tower] });
    assert.ok(plan);
    assert.equal(bodyOverlaps(tower, plan), false);
    assert.ok(
      plan.x >= -10.4 && plan.x <= 10.4 && plan.z >= -10.4 && plan.z <= 10.4
    );
    assert.ok(clearBodyPath(player, plan.approach, [tower]));
    assert.ok(
      clearBodyPath(plan.approach, { ...plan, y: plan.y + 2.1 }, [tower])
    );
    assert.ok(clearBodyPath({ ...plan, y: plan.y + 2.1 }, plan, [tower]));
  }
});
test('planning rejects blocked roofs, undersized ledges, disabled surfaces and distant crowns', () => {
  const player = { x: 0, y: 0, z: -28 },
    hit = { x: 0, y: 29, z: -12 };
  const blocked = { ...tower, minY: 30, maxY: 38 };
  assert.equal(
    planBuildingLanding({ hit, player, boxes: [tower, blocked] }),
    null
  );
  assert.equal(
    planBuildingLanding({ hit, player, boxes: [{ ...tower, enabled: false }] }),
    null
  );
  assert.equal(
    planBuildingLanding({
      hit: { x: 0, y: 4, z: -12 },
      player,
      boxes: [tower],
    }),
    null
  );
  assert.equal(
    planBuildingLanding({
      hit: { x: 0, y: 29, z: -0.6 },
      player,
      boxes: [{ ...tower, minZ: -0.6, maxZ: 0.6 }],
    }),
    null
  );
});
test('roof equipment redirects a landing into clear space and a parapet requires overhead clearance', () => {
  const plant = { minX: -2, maxX: 2, minZ: -12, maxZ: -8, minY: 30, maxY: 33 };
  const rail = {
    minX: -12,
    maxX: 12,
    minZ: -12,
    maxZ: -11.8,
    minY: 30,
    maxY: 31.2,
  };
  const plan = planBuildingLanding({
    hit: { x: 0, y: 29, z: -12 },
    player: { x: 0, y: 4, z: -28 },
    boxes: [tower, plant, rail],
  });
  assert.ok(plan);
  assert.ok(Math.abs(plan.x) > 2.72);
  assert.ok(!bodyOverlaps(plant, plan));
  assert.ok(
    !clearBodyPath({ x: 0, y: 30, z: -14 }, { x: 0, y: 30, z: -8 }, [rail])
  );
});
test('falling hits the full solid cap and non-walkable beams instead of entering a hull', () => {
  const narrow = {
    ...tower,
    roofMinX: -8,
    roofMaxX: 8,
    roofMinZ: -8,
    roofMaxZ: 8,
  };
  assert.equal(solidSurfaceAt([narrow], 11, 0, 32, 12)?.y, 30);
  assert.equal(
    solidSurfaceAt([{ ...tower, walkableTop: false }], 0, 0, 32, 12)?.y,
    30
  );
  assert.equal(solidSurfaceAt([tower], 12.5, 0, 32, 12, 0.72)?.y, 30);
  assert.equal(solidSurfaceAt([tower], 13, 0, 32, 12, 0.72), null);
  assert.equal(
    solidSurfaceAt([{ ...tower, enabled: false }], 0, 0, 32, 12),
    null
  );
  assert.equal(solidSurfaceAt([tower], 0, 0, 12, 32), null);
});
test('swept body queries catch thin walls and ceilings at high speed', () => {
  const thin = {
    minX: -1,
    maxX: 1,
    minZ: -0.05,
    maxZ: 0.05,
    minY: 0,
    maxY: 40,
  };
  assert.ok(
    !clearBodyPath({ x: 0, y: 12, z: -20 }, { x: 0, y: 12, z: 20 }, [thin])
  );
  assert.ok(
    !clearBodyPath({ x: 0, y: 0, z: 0 }, { x: 0, y: 25, z: 0 }, [
      { ...thin, minZ: -2, maxZ: 2, minY: 8, maxY: 8.2 },
    ])
  );
  assert.ok(
    clearBodyPath({ x: 2, y: 12, z: -20 }, { x: 2, y: 12, z: 20 }, [thin])
  );
});
