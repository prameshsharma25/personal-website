import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCityDirectory,
  filterDirectory,
  courierDirectory,
  courierSelection,
} from '../neon-district-app/src/city-directory.mjs';
import { buildCourierContracts } from '../neon-district-app/src/missions.mjs';
import {
  DEFAULT_BINDINGS,
  normalizeBindings,
  canonicalKey,
} from '../neon-district-app/src/controls.mjs';
test('directory routes to public approaches and preserves rooftop elevation', () => {
  const entries = [
    {
      type: 'tattoo',
      name: 'KAGE IREZUMI',
      x: -219.5,
      z: -218,
      frontX: -225.75,
      frontZ: -218,
    },
  ];
  const places = buildCityDirectory({
    entries,
    stations: [
      { id: 'kabuki', name: 'Kabuki Metro', frontX: -330, frontZ: -180 },
    ],
    hatches: [],
    fuel: [],
  });
  const tattoo = places.find((p) => p.id === 'door-tattoo')!;
  assert.equal(tattoo.x, -225.75);
  assert.equal(tattoo.entryType, 'tattoo');
  assert.equal(new Set(places.map((p) => p.id)).size, places.length);
  assert.equal(places.find((p) => p.id === 'federal-roof')!.y, 96);
  assert.ok(places.find((p) => p.id === 'temple-thousand-eaves')!.z > -350);
  assert.deepEqual(filterDirectory(places, 'kabuki irezumi'), [tattoo]);
  assert.equal(filterDirectory(places, 'does-not-exist').length, 0);
  assert.equal(filterDirectory(places, '  ').length, places.length);
});
test('jobs can be chosen out of order but a live parcel cannot be replaced or restarted', () => {
  const entries = Object.fromEntries(
    ['clinic', 'federal', 'apartment', 'lab', 'market'].map((k) => [
      k,
      { x: 30, z: 40 },
    ])
  );
  const jobs = buildCourierContracts(entries);
  assert.deepEqual(courierSelection(jobs, 'memory-parcel', 0, 'idle'), {
    index: 3,
    accept: true,
  });
  for (const status of ['pickup', 'delivery']) {
    assert.equal(courierSelection(jobs, 'cold-chain', 3, status), null);
    assert.deepEqual(courierSelection(jobs, 'memory-parcel', 3, status), {
      index: 3,
      accept: false,
    });
    const list = courierDirectory(jobs, 3, status);
    assert.equal(list[0].id, 'memory-parcel');
    assert.ok(list[0].active);
    assert.ok(list.slice(1).every((j) => j.disabled));
  }
  assert.equal(courierSelection(jobs, 'not-a-contract', 0, 'idle'), null);
  assert.ok(courierDirectory(jobs, 0, 'idle').every((j) => !j.disabled));
});
test('adding navigation preserves both generations of saved controls, including occupied M', () => {
  for (const preGuard of [false, true]) {
    const old = { ...DEFAULT_BINDINGS };
    delete old.KeyM;
    if (preGuard) delete old.KeyQ;
    old.KeyW = 'KeyM';
    const migrated = normalizeBindings(old);
    assert.equal(migrated.KeyW, 'KeyM');
    assert.notEqual(migrated.KeyM, 'KeyM');
    assert.equal(canonicalKey(migrated, migrated.KeyM), 'KeyM');
    assert.equal(
      new Set(Object.values(migrated)).size,
      Object.keys(DEFAULT_BINDINGS).length
    );
    for (const [action, key] of Object.entries(old))
      assert.equal(migrated[action], key);
  }
});

test('separate towers sharing an interior type retain distinct selectable entrances', () => {
  const places = buildCityDirectory({
    entries: [
      { type: 'corporate', name: 'NEXUS', frontX: 66, frontZ: 90 },
      { type: 'corporate', name: 'OCTANT EXCHANGE', frontX: 0, frontZ: -19.5 },
    ],
  });
  const towers = places.filter((p) => p.entryType === 'corporate');
  assert.equal(towers.length, 2);
  assert.notEqual(towers[0].id, towers[1].id);
  assert.equal(places.find((p) => p.name === 'OCTANT EXCHANGE').z, -19.5);
});
