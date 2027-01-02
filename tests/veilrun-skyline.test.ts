import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PAGODA_KIT,
  SKY_PAGODAS,
  TEMPLE_PRECINCTS,
  pagodaAssembly,
  templeApproach,
  createTempleCollisionPlan,
} from '../neon-district-app/src/kabuki-skyline-plan.mjs';
import {
  createHighwayNetwork,
  highwayBuildingHeight,
} from '../neon-district-app/src/highway-network.mjs';
const boxes = createTempleCollisionPlan();
const contains = (b: any, x: number, z: number, margin = 0) =>
  x > b.minX - margin &&
  x < b.maxX + margin &&
  z > b.minZ - margin &&
  z < b.maxZ + margin;

test('six tapering pagodas form a 28-tier skyline clear of streets and the motorway', () => {
  const network = createHighwayNetwork();
  assert.equal(SKY_PAGODAS.length, 6);
  assert.equal(
    SKY_PAGODAS.reduce((n, t) => n + t.tiers, 0),
    28
  );
  for (const tower of SKY_PAGODAS) {
    const a = pagodaAssembly(tower);
    assert.ok(a.height > 29 && a.height < 230);
    for (let i = 1; i < a.tiers.length; i++) {
      assert.ok(a.tiers[i].scale < a.tiers[i - 1].scale);
      assert.ok(a.tiers[i].y > a.tiers[i - 1].y);
    }
    const w = PAGODA_KIT.width * tower.scale,
      d = PAGODA_KIT.depth * tower.scale;
    assert.equal(
      highwayBuildingHeight(network, tower.x, tower.z, w, d, a.height),
      a.height
    );
    for (const axis of [-462, -330, -198]) {
      assert.ok(Math.abs(tower.x - axis) > w / 2 + 6);
      assert.ok(Math.abs(tower.z - axis) > d / 2 + 6);
    }
  }
  assert.ok(pagodaAssembly(SKY_PAGODAS[0]).height > 220);
});

test('each public terrace has a continuous shallow staircase and a clear body-height approach', () => {
  for (const p of TEMPLE_PRECINCTS) {
    const a = templeApproach(p),
      steps = boxes.filter((b) => b.label === p.name + ' stair');
    assert.equal(steps.length, p.steps);
    let previous = 0;
    for (const step of steps) {
      assert.ok(step.walkableTop && step.step);
      assert.ok(step.maxY - previous <= 0.225);
      previous = step.maxY;
    }
    assert.equal(previous, p.height);
    let floor = 0;
    for (let z = a.gateZ + 2; z >= a.endZ; z -= 0.05) {
      floor = Math.max(
        floor,
        ...boxes
          .filter(
            (b) =>
              b.walkableTop &&
              b.maxY <= floor + 0.225 &&
              contains(b, a.x, z, 0.12)
          )
          .map((b) => b.maxY)
      );
      const body = boxes.filter(
        (b) =>
          contains(b, a.x, z, b.step ? 0.12 : 0.72) &&
          b.maxY > floor + 0.045 &&
          b.minY < floor + 1.8
      );
      assert.deepEqual(
        body.map((b) => b.label),
        [],
        `${p.id} obstruction at ${z}`
      );
    }
    assert.equal(floor, p.height);
  }
});

test('sloped roofs are solid without false flat landings; Lantern Court and the armory remain clear', () => {
  assert.ok(boxes.length > 800);
  for (const b of boxes) {
    for (const key of ['minX', 'maxX', 'minY', 'maxY', 'minZ', 'maxZ'])
      assert.ok(Number.isFinite(b[key]));
    assert.ok(b.maxX > b.minX && b.maxY > b.minY && b.maxZ > b.minZ);
    if (b.label.includes('sloped roof')) assert.equal(b.walkableTop, false);
    if (b.label.endsWith('gallery')) assert.equal(b.roofY, b.maxY);
  }
  for (const x of [-279, -264, -249])
    for (let z = -214; z >= -269; z -= 1)
      assert.equal(
        boxes.some((b) => b.minY < 1.8 && b.maxY > 0 && contains(b, x, z, 0.4)),
        false,
        `${x},${z}`
      );
  assert.equal(
    boxes.some(
      (b) => b.minY < 1.8 && b.maxY > 0 && contains(b, -345, -289, 0.6)
    ),
    false
  );
});

test('exported pagoda modules retain their dimensions and silhouette at all three detail levels', () => {
  const manifest = JSON.parse(
    readFileSync('neon-district-app/assets/manifest.json', 'utf8')
  );
  assert.equal(
    manifest.assets.filter((a: any) => a.kind !== 'tree').length,
    87
  );
  for (const variant of ['pagoda-tier', 'pagoda-spire']) {
    const assets = manifest.assets
      .filter((a: any) => a.variant === variant)
      .sort((a: any, b: any) => a.lod - b.lod);
    assert.equal(assets.length, 3);
    assert.ok(
      assets[0].triangles > assets[1].triangles &&
        assets[1].triangles > assets[2].triangles
    );
    for (const asset of assets) {
      const { min, max } = asset.bounds;
      // Manifest and GLBs use Y-up. Tile ridges extend less than 4 cm past each eave.
      if (variant === 'pagoda-tier') {
        assert.ok(Math.abs(max[0] - min[0] - PAGODA_KIT.width) < 0.08);
        assert.ok(Math.abs(max[2] - min[2] - PAGODA_KIT.depth) < 0.08);
      } else assert.ok(Math.abs(max[1] - PAGODA_KIT.spireHeight) < 0.02);
    }
  }
});
