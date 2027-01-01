import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createFighter,
  createMeleeWorld,
  attackPhase,
  bladePose,
  CUTS,
  MELEE_LIMITS,
} from '../neon-district-app/src/melee.mjs';
import {
  synthesizeMeleeCue,
  createMeleeAudio,
} from '../neon-district-app/src/melee-audio.mjs';
import {
  DEFAULT_BINDINGS,
  normalizeBindings,
} from '../neon-district-app/src/controls.mjs';

function duel(options: any = {}) {
  const world = createMeleeWorld(options);
  const player = world.add(createFighter('player'));
  const enemy = world.add(createFighter('enemy', { z: -2, yaw: Math.PI }));
  return { world, player, enemy };
}
function advance(world: any, duration: number, dt = 1 / 120) {
  for (let t = 0; t < duration - 1e-8; t += dt)
    world.step(Math.min(dt, duration - t));
}

test('looking up or down preserves blade length through cuts and impact recoil', () => {
  for (const pitch of [-0.48, 0, 0.48])
    for (const cut of [0, 1, 2]) {
      const { world, player, enemy } = duel();
      player.pitch = pitch;
      world.slash(player, cut);
      world.slash(enemy, cut === 0 ? 1 : 0);
      for (let i = 0; i < 140; i++) {
        world.step(1 / 120);
        const { base, tip } = bladePose(player, world.time);
        assert.ok(
          Math.abs(
            Math.hypot(tip.x - base.x, tip.y - base.y, tip.z - base.z) - 1.27
          ) < 1e-6
        );
      }
    }
});
test('ready, guard and cut grips stay within the two-handed rig reach', () => {
  for (const pitch of [-0.48, 0, 0.48])
    for (const mode of ['ready', 'guard', 0, 1, 2]) {
      const { world, player } = duel();
      player.pitch = pitch;
      if (mode === 'guard') world.guard(player, true);
      if (typeof mode === 'number') world.slash(player, mode);
      for (let i = 0; i < 130; i++) {
        world.step(1 / 120);
        const { base, tip } = bladePose(player, world.time);
        for (const side of [-1, 1]) {
          const gripOffset = side === 1 ? 0.085 : 0.245;
          const reach = Math.hypot(
            base.x - ((tip.x - base.x) / 1.27) * gripOffset - side * 0.29,
            base.y - ((tip.y - base.y) / 1.27) * gripOffset - 1.43,
            base.z - ((tip.z - base.z) / 1.27) * gripOffset + 0.06
          );
          assert.ok(
            reach < 0.95,
            `hand reach ${reach} at ${mode}, pitch ${pitch}`
          );
        }
      }
    }
});

test('every cut has a readable wind-up, real reach and only one damaging contact', () => {
  for (let cut = 0; cut < CUTS.length; cut++) {
    const { world, player, enemy } = duel();
    world.slash(player, cut);
    advance(world, CUTS[cut].windup - 0.01);
    assert.equal(enemy.health, 100);
    assert.equal(attackPhase(player, world.time), 'windup');
    advance(world, 1);
    assert.equal(enemy.health, 100 - CUTS[cut].damage);
    assert.equal(world.stats.hits, 1);
    assert.equal(attackPhase(player, world.time), 'ready');
  }
});
test('distance, elevation and solid walls prevent a body hit', () => {
  for (const setup of ['distance', 'height', 'wall']) {
    const { world, player, enemy } = duel({ blocked: () => setup === 'wall' });
    if (setup === 'distance') enemy.z = -4;
    if (setup === 'height') enemy.y = 3;
    world.slash(player);
    advance(world, 1);
    assert.equal(enemy.health, 100, setup);
    assert.equal(world.stats.hits, 0);
    if (setup === 'wall') assert.equal(world.stats.worldHits, 1);
  }
});
test('sustained frontal guard catches all three cuts and consumes posture', () => {
  for (let cut = 0; cut < 3; cut++) {
    const { world, player, enemy } = duel();
    world.guard(player, true);
    advance(world, 0.4);
    world.slash(enemy, cut);
    advance(world, 0.65);
    assert.equal(player.health, 100);
    assert.equal(world.stats.blocks, 1, `cut ${cut}`);
    assert.ok(player.posture < 100 - CUTS[cut].guardDamage);
    assert.equal(world.stats.parries, 0);
  }
});
test('a guard does not protect the back or an unequipped fighter', () => {
  for (const unarmed of [false, true]) {
    const { world, player, enemy } = duel();
    if (unarmed) player.armed = false;
    else player.yaw = Math.PI;
    world.guard(player, true);
    world.slash(enemy);
    advance(world, 1);
    assert.equal(player.health, 72);
    assert.equal(world.stats.blocks + world.stats.parries, 0);
  }
});
test('timed parry deflects the attack and enables a faster, stronger counter', () => {
  const { world, player, enemy } = duel();
  world.slash(enemy);
  advance(world, 0.24);
  world.guard(player, true);
  advance(world, 0.12);
  assert.equal(world.stats.parries, 1);
  assert.equal(player.health, 100);
  assert.equal(enemy.attack, null);
  assert.ok(enemy.staggerUntil > world.time);
  assert.ok(player.riposteUntil > world.time);
  world.guard(player, false);
  world.slash(player, 0);
  assert.ok(player.attack.windup < CUTS[0].windup);
  advance(world, 0.6);
  assert.equal(enemy.health, 62);
});
test('guard spam and held input after stagger cannot renew the parry window', () => {
  const { world, player } = duel();
  world.guard(player, true);
  advance(world, 0.08);
  world.guard(player, false);
  world.guard(player, true);
  assert.equal(player.parryArmed, false);
  world.guard(player, false);
  player.staggerUntil = world.time + 0.7;
  advance(world, 0.8);
  world.guard(player, true, false);
  assert.equal(player.guard, true);
  assert.equal(player.parryArmed, false);
  world.guard(player, false);
  advance(world, MELEE_LIMITS.parryCooldown + 0.01);
  world.guard(player, true, true);
  assert.equal(player.parryArmed, true);
});
test('crossing active blades clash symmetrically without body damage', () => {
  for (const distance of [1.7, 2, 2.2]) {
    const { world, player, enemy } = duel();
    enemy.z = -distance;
    world.slash(player, 0);
    world.slash(enemy, 1);
    advance(world, 0.65);
    assert.equal(world.stats.clashes, 1);
    assert.equal(player.health, 100);
    assert.equal(enemy.health, 100);
    assert.equal(world.stats.hits, 0);
    assert.ok(player.posture < 90 && enemy.posture < 90);
  }
});
test('guard breaks stagger the defender and stepping back restores posture', () => {
  const { world, player, enemy } = duel();
  player.posture = 12;
  world.guard(player, true);
  advance(world, 0.3);
  world.slash(enemy);
  advance(world, 0.4);
  assert.equal(world.stats.guardBreaks, 1);
  assert.equal(player.health, 90);
  assert.equal(player.guard, false);
  assert.equal(attackPhase(player, world.time), 'stagger');
  assert.equal(world.slash(player), false);
  advance(world, 5);
  assert.equal(player.posture, 100);
});
test('only one follow-up can be buffered, and cancel clears pending attacks', () => {
  const { world, player, enemy } = duel();
  enemy.z = -5;
  world.slash(player);
  assert.equal(world.slash(player), false);
  advance(world, 0.5);
  assert.equal(world.slash(player), true);
  assert.equal(world.slash(player), false);
  advance(world, 0.4);
  assert.equal(world.stats.attacks, 2);
  world.cancel(player);
  advance(world, 2);
  assert.equal(world.stats.attacks, 2);
  assert.equal(player.attack, null);
  assert.equal(player.queued, false);
});
test('swept contact gives the same outcome at 30 Hz, 60 Hz and uneven frames', () => {
  for (const schedule of [[1 / 30], [1 / 60], [0.016, 0.043, 0.01, 0.08]]) {
    const { world, player, enemy } = duel();
    world.slash(player);
    let i = 0;
    while (world.time < 1) world.step(schedule[i++ % schedule.length]);
    assert.equal(enemy.health, 72);
    assert.equal(world.stats.hits, 1);
  }
});
test('nearby opponents react after the telegraph and no more than three attack together', () => {
  const { world, player, enemy } = duel({ seed: 1 });
  enemy.ai = true;
  enemy.aggressive = true;
  enemy.nextAttackAt = 10;
  world.slash(player);
  advance(world, 0.1);
  assert.equal(enemy.guard, false);
  advance(world, 0.2);
  assert.equal(enemy.guard, true);
  const crowd = createMeleeWorld();
  crowd.add(createFighter('player'));
  for (let i = 0; i < 12; i++)
    crowd.add(
      createFighter(`npc-${i}`, {
        z: -2,
        yaw: Math.PI,
        ai: true,
        aggressive: true,
      })
    );
  crowd.step(0.01);
  assert.equal(
    [...crowd.fighters.values()].filter((f: any) => f.attack).length,
    3
  );
});
test('damage feedback respects the runtime damage callback, including invulnerability', () => {
  const { world, player, enemy } = duel({
    damage: (fighter: any) => fighter.health,
  });
  world.slash(player);
  advance(world, 0.6);
  assert.equal(enemy.health, 100);
  assert.equal(world.events.find((e: any) => e.type === 'hit').damage, 0);
});
test('adding guard preserves earlier remaps even when Q is already occupied', () => {
  const old: any = { ...DEFAULT_BINDINGS };
  delete old.KeyQ;
  old.KeyW = 'KeyQ';
  old.KeyX = 'KeyV';
  const updated = normalizeBindings(old);
  assert.equal(updated.KeyW, 'KeyQ');
  assert.equal(updated.KeyX, 'KeyV');
  assert.equal(updated.KeyQ, 'KeyB');
  assert.equal(
    new Set(Object.values(updated)).size,
    Object.keys(DEFAULT_BINDINGS).length
  );
});
test('original procedural effects are finite, varied and bounded with quiet tails', () => {
  for (const rate of [44100, 48000])
    for (const kind of [
      'swing',
      'hit',
      'clash',
      'parry',
      'block',
      'guard-break',
      'world',
    ]) {
      const first = synthesizeMeleeCue(kind, 0, rate),
        other = synthesizeMeleeCue(kind, 1, rate);
      let peak = 0,
        energy = 0;
      for (const sample of first.samples) {
        assert.ok(Number.isFinite(sample));
        peak = Math.max(peak, Math.abs(sample));
        energy += sample * sample;
      }
      assert.ok(peak > 0.3 && peak < 0.7);
      assert.ok(energy > 1);
      assert.equal(first.samples[0], 0);
      assert.ok(Math.abs(first.samples.at(-1)) < 0.002);
      assert.notDeepEqual(first.samples, other.samples);
    }
});
test('audio voices are bounded, muted input is ignored and stop releases every node', () => {
  const nodes: any[] = [];
  const node = () => {
    const n = {
      connect() {},
      disconnect() {
        n.disconnected = true;
      },
      disconnected: false,
      gain: {},
      pan: {},
      playbackRate: {},
      start() {},
      stop() {},
    };
    nodes.push(n);
    return n;
  };
  const ctx: any = {
    state: 'running',
    sampleRate: 44100,
    createBuffer: () => ({ copyToChannel() {} }),
    createBufferSource: node,
    createGain: node,
    createStereoPanner: node,
  };
  const audio = createMeleeAudio(),
    options = {
      ctx,
      destination: {},
      listener: { x: 0, y: 1.8, z: 0, yaw: 0 },
      point: { x: 1, y: 1.4, z: -1 },
    };
  assert.equal(audio.play('clash', { ...options, volume: 0 }), false);
  for (let i = 0; i < 30; i++) audio.play('clash', options);
  assert.equal(audio.diagnostics().activeVoices, 10);
  assert.equal(audio.diagnostics().cachedCues, 3);
  audio.stop();
  assert.equal(audio.diagnostics().activeVoices, 0);
  assert.ok(nodes.every((n) => n.disconnected));
});
