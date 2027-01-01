import assert from 'node:assert/strict';
import test from 'node:test';
import {
  citySoundMix,
  spatialSound,
} from '../neon-district-app/src/city-soundscape.mjs';

const listener = { x: 0, y: 1.8, z: 0, yaw: 0 };
test('environmental sound follows head direction and attenuates with height and distance', () => {
  const point = { x: 10, y: 1.8, z: 0 };
  assert.ok(spatialSound(listener, point, 100).pan > 0);
  assert.ok(spatialSound({ ...listener, yaw: Math.PI }, point, 100).pan < 0);
  assert.ok(
    spatialSound(listener, { ...point, y: 80 }, 100).gain <
      spatialSound(listener, point, 100).gain * 0.1
  );
  assert.equal(spatialSound(listener, { ...point, x: 110 }, 100).gain, 0);
});
test('passing voices are bounded, nearest-first and exclude stationary or wrecked vehicles', () => {
  const vehicles = Array.from({ length: 100 }, (_, i) => ({
    id: `car-${i}`,
    x: 4 + i,
    y: 1,
    z: 0,
    speed: 25,
  }));
  vehicles[0].speed = 0;
  const mix = citySoundMix({
    listener,
    vehicles: [
      ...vehicles,
      { id: 'wreck', x: 1, y: 1, z: 0, speed: 40, destroyed: true },
    ],
  });
  assert.deepEqual(
    mix.passing.map((v) => v.id),
    ['car-1', 'car-2', 'car-3']
  );
  assert.ok(mix.passing[0].gain > mix.passing[2].gain);
});
test('districts change local character and interior audio does not leak outdoor emitters', () => {
  const emitters = [
    { id: 'display', kind: 'electric', x: 1, y: 2, z: 0 },
    { id: 'kitchen', kind: 'steam', x: 1, y: 2, z: 0 },
  ];
  const neon = citySoundMix({ listener, emitters, district: 'neon' });
  const federal = citySoundMix({ listener, emitters, district: 'federal' });
  assert.ok(neon.layers[1].gain > federal.layers[1].gain * 2);
  const indoor = citySoundMix({
    listener,
    emitters,
    interior: 'bathhouse',
    vehicles: [{ id: 'car', x: 1, y: 1, z: 1, speed: 40 }],
  });
  assert.equal(indoor.passing.length, 0);
  assert.equal(indoor.layers[1].gain, 0);
  assert.equal(indoor.layers[2].id, 'bathhouse-water');
  assert.ok(indoor.cutoff < neon.cutoff);
});
test('rail noise follows real train and door phases, with ducking and mute taking precedence', () => {
  const state = {
    listener: { ...listener, y: -10.2, z: -23 },
    interior: 'metro',
    volume: 0.65,
  };
  const quiet = citySoundMix({
    ...state,
    metro: { state: 'NEXT TRAIN', visible: false },
  });
  const arriving = citySoundMix({
    ...state,
    metro: { state: 'ARRIVING', x: 0, visible: true },
  });
  assert.equal(quiet.layers[3].gain, 0);
  assert.ok(arriving.layers[3].gain > 0.1);
  const doors = citySoundMix({
    ...state,
    metro: { state: 'DOORS OPENING', x: 0, visible: true },
  });
  assert.equal(doors.layers[2].id, 'metro-door-air');
  assert.ok(citySoundMix({ ...state, focus: true }).gain < arriving.gain * 0.4);
  assert.equal(citySoundMix({ ...state, enabled: false }).gain, 0);
  assert.equal(citySoundMix({ ...state, volume: 0 }).gain, 0);
});
