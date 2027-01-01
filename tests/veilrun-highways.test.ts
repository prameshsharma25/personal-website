import test from 'node:test';
import assert from 'node:assert/strict';
import { createHighwayNetwork, createHighwayTraffic, highwayBuildingHeight, sampleHighway } from '../neon-district-app/src/highway-network.mjs';

test('all highway lanes join continuously, have an onward route and remain within the city', () => {
  const network = createHighwayNetwork();
  assert.equal(network.roads.length, 11);
  assert.equal(network.roads.filter((r: any) => r.kind === 'ramp').length, 8);
  for (const edge of network.edges) {
    assert.ok(edge.next.length > 0, `${edge.id} ends in mid-air`);
    const end = sampleHighway(edge.path, edge.path.length);
    for (const id of edge.next) {
      const start = sampleHighway(network.byId.get(id).path, 0);
      assert.ok(Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z) < .01, `${edge.id} -> ${id} jumps`);
      assert.ok(end.tx * start.tx + end.tz * start.tz > .998, `${edge.id} -> ${id} turns abruptly`);
    }
  }
  for (const road of network.roads) for (let s = 0; s <= road.path.length; s += 2) {
    const p = sampleHighway(road.path, s);
    assert.ok(Math.abs(p.grade) <= .08, `${road.id} has an excessive grade`);
    assert.ok(Math.abs(p.x) + road.width / 2 < 519 && Math.abs(p.z) + road.width / 2 < 519);
  }
});

test('expressways cross with vehicle clearance and buildings respect the surveyed right of way', () => {
  const n = createHighwayNetwork();
  const crossings = n.surfaces.query(198, -66);
  const heights = [...new Set(crossings.map((h: any) => h.y))] as number[];
  assert.deepEqual(heights.sort((a, b) => a - b), [70, 82]);
  assert.ok(82 - 70 - 2.25 > 4.7);
  assert.ok(highwayBuildingHeight(n, -396, -40, 40, 40, 150) < 65);
  assert.equal(highwayBuildingHeight(n, -264, -264, 40, 40, 150), 150);
});

test('decks support landings and barrier collisions without blocking street traffic underneath', () => {
  const n = createHighwayNetwork(), surfaces = n.surfaces;
  assert.equal(surfaces.surface(0, -63.6, 70)?.y, 70);
  assert.equal(surfaces.landing(0, -63.6, 90, 65)?.y, 70);
  assert.equal(surfaces.surface(0, -40, 70), null);
  assert.equal(surfaces.collides(0, -63.6, 0, .72), false);
  assert.equal(surfaces.collides(0, -63.6, 70, .72), false);
  assert.equal(surfaces.collides(0, -63.6, 68, .72), true);
  assert.equal(surfaces.collides(0, -59.6, 70, .72), true);
  assert.equal(surfaces.collides(0, -66, 70, .72), true);
});

test('ten minutes of traffic follow continuous routes with bounded speed, headway and a fixed population', () => {
  const n = createHighwayNetwork(), traffic = createHighwayTraffic(n, 64);
  let minGap = Infinity, maxAcceleration = 0, nonzero = 0, overlaps = 0;
  for (let frame = 0; frame < 6000; frame++) {
    const before = traffic.cars.map((c: any) => c.speed);
    traffic.step(.1);
    for (const car of traffic.cars) {
      assert.ok(Number.isFinite(car.position.x + car.position.y + car.position.z));
      assert.ok(car.speed >= 0 && car.speed <= 25);
      maxAcceleration = Math.max(maxAcceleration, (car.speed - before[car.id]) / .1);
      if (car.speed > 1) nonzero++;
      for (const other of traffic.cars) {
        if (car.edge === other.edge && other.s > car.s) minGap = Math.min(minGap, other.s - car.s - (car.length + other.length) / 2);
        if (frame % 5 || car.id >= other.id || Math.abs(car.position.y - other.position.y) > 2) continue;
        const p=car.position,q=other.position,dx=p.x-q.x,dz=p.z-q.z;
        if(Math.hypot(dx,dz)>8)continue;
        // Oriented body rectangles also catch sideswipes across graph edges
        // during a merge; centre distance alone would miss these collisions.
        const axes=[[p.tx,p.tz],[-p.tz,p.tx],[q.tx,q.tz],[-q.tz,q.tx]];
        if(axes.every(([x,z])=>Math.abs(dx*x+dz*z)<Math.abs(p.tx*x+p.tz*z)*car.length/2+Math.abs(-p.tz*x+p.tx*z)*.975+Math.abs(q.tx*x+q.tz*z)*other.length/2+Math.abs(-q.tz*x+q.tx*z)*.975-.03))overlaps++;
      }
    }
  }
  assert.equal(traffic.cars.length, 64);
  assert.ok(traffic.stats.transitions > 600);
  assert.ok(traffic.stats.rampEntries > 70);
  assert.ok(traffic.stats.mergeYields > 0);
  assert.ok(traffic.stats.maxStep <= 1.251, 'traffic must never wrap an open curve');
  assert.ok(maxAcceleration <= 2.201);
  assert.ok(minGap > 1.3, `closest bumper gap ${minGap}`);
  assert.equal(overlaps, 0, 'vehicles cannot sideswipe at a merge');
  assert.ok(nonzero > 6000 * 64 * .95, 'traffic is not deadlocked');
});

test('all ramp joins and live lane centres are free of median and barrier collisions', () => {
  const n = createHighwayNetwork();
  for (const edge of n.edges) for (let s = 0; s < edge.path.length; s += 2) {
    const p = sampleHighway(edge.path, s);
    assert.equal(n.surfaces.collides(p.x, p.z, p.y + .01, .9, 2), false, `${edge.id} at ${s} hits another deck or rail`);
  }
});
