// One combat clock and one blade pose drive hit detection and animation.
// No renderer dependency: both sides obey the same reach and contact rules.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const mul = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const lerp = (a, b, t) => ({
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t),
  z: mix(a.z, b.z, t),
});
const length = (a) => Math.sqrt(dot(a, a));
export const CUTS = Object.freeze([
  {
    name: 'DIAGONAL CUT',
    windup: 0.25,
    active: 0.19,
    recovery: 0.32,
    damage: 28,
    guardDamage: 22,
    cost: 9,
  },
  {
    name: 'RETURN CUT',
    windup: 0.23,
    active: 0.18,
    recovery: 0.34,
    damage: 27,
    guardDamage: 21,
    cost: 9,
  },
  {
    name: 'DESCENDING CUT',
    windup: 0.34,
    active: 0.21,
    recovery: 0.43,
    damage: 36,
    guardDamage: 31,
    cost: 14,
  },
]);
export const BATON_STRIKES = Object.freeze([
  {
    name: 'FOREHAND STRIKE',
    windup: 0.32,
    active: 0.19,
    recovery: 0.4,
    damage: 15,
    guardDamage: 18,
    cost: 9,
  },
  {
    name: 'BACKHAND STRIKE',
    windup: 0.3,
    active: 0.18,
    recovery: 0.42,
    damage: 14,
    guardDamage: 17,
    cost: 9,
  },
  {
    name: 'OVERHEAD STRIKE',
    windup: 0.4,
    active: 0.21,
    recovery: 0.5,
    damage: 20,
    guardDamage: 27,
    cost: 14,
  },
]);
export const MELEE_WEAPONS = Object.freeze({
  katana: { reach: 1.27, attackDistance: 2.22, cuts: CUTS },
  baton: { reach: 0.92, attackDistance: 1.85, cuts: BATON_STRIKES },
});
const weaponFor = (f) => MELEE_WEAPONS[f.weapon] || MELEE_WEAPONS.katana;
export const MELEE_LIMITS = Object.freeze({
  parryWindow: 0.16,
  parryCooldown: 0.56,
  guardCone: Math.cos((65 * Math.PI) / 180),
  maxFighters: 13,
  maxAttackers: 3,
});
export function createFighter(id, options = {}) {
  return {
    id,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    health: 100,
    posture: 100,
    armed: true,
    weapon: 'katana',
    enabled: true,
    guard: false,
    guardAt: -Infinity,
    parryReadyAt: 0,
    parryArmed: false,
    attack: null,
    attackSerial: 0,
    combo: 0,
    comboUntil: 0,
    queued: false,
    staggerUntil: 0,
    riposteUntil: 0,
    lastExertion: -10,
    recoilUntil: 0,
    freezeUntil: 0,
    nextAttackAt: 0,
    observedAttack: 0,
    defendAt: Infinity,
    releaseGuardAt: 0,
    aiGuardHeld: false,
    guardElevation: 0,
    ai: false,
    damageScale: 1,
    attackCostScale: 1,
    ...options,
  };
}
export function segmentContact(a, b, c, d) {
  const u = sub(b, a),
    v = sub(d, c),
    w = sub(a, c),
    aa = dot(u, u),
    bb = dot(u, v),
    cc = dot(v, v),
    dd = dot(u, w),
    ee = dot(v, w);
  let s = 0,
    t = 0;
  if (aa < 1e-9) t = clamp(ee / (cc || 1), 0, 1);
  else if (cc < 1e-9) s = clamp(-dd / aa, 0, 1);
  else {
    const denominator = aa * cc - bb * bb;
    s = denominator > 1e-9 ? clamp((bb * ee - cc * dd) / denominator, 0, 1) : 0;
    t = (bb * s + ee) / cc;
    if (t < 0) {
      t = 0;
      s = clamp(-dd / aa, 0, 1);
    } else if (t > 1) {
      t = 1;
      s = clamp((bb - dd) / aa, 0, 1);
    }
  }
  const first = add(a, mul(u, s)),
    second = add(c, mul(v, t));
  return {
    distance: length(sub(first, second)),
    point: lerp(first, second, 0.5),
    first,
    second,
  };
}
export function facing(fighter, other) {
  const dx = other.x - fighter.x,
    dz = other.z - fighter.z;
  return (
    (-Math.sin(fighter.yaw) * dx - Math.cos(fighter.yaw) * dz) /
    Math.max(0.001, Math.hypot(dx, dz))
  );
}
function localPoint(fighter, x, y, forward, yaw = fighter.yaw) {
  return {
    x: fighter.x + Math.cos(yaw) * x - Math.sin(yaw) * forward,
    y: fighter.y + y,
    z: fighter.z - Math.sin(yaw) * x - Math.cos(yaw) * forward,
  };
}
export function attackPhase(fighter, time) {
  if (time < fighter.staggerUntil) return 'stagger';
  const a = fighter.attack;
  if (!a) return fighter.guard ? 'guard' : 'ready';
  const age = time - a.start;
  return age < a.windup
    ? 'windup'
    : age < a.windup + a.active && !a.spent
      ? 'strike'
      : 'recovery';
}
export function bladePose(fighter, time) {
  if (time < fighter.freezeUntil && fighter.contactPose)
    return fighter.contactPose;
  let grip = [0.32, 1.23, 0.48],
    direction = [-0.16, 0.95, 0.27],
    yaw = fighter.yaw;
  const attack = fighter.attack;
  if (attack) {
    yaw = attack.yaw;
    const age = time - attack.start,
      cut = attack.cut;
    const wind = ease(age / attack.windup),
      strike = clamp((age - attack.windup) / attack.active, 0, 1);
    const returning = ease(
      (age - attack.windup - attack.active) / attack.recovery
    );
    const side = cut === 1 ? -1 : 1;
    if (cut < 2) {
      const angle =
        age < attack.windup
          ? mix(0.25, 1.28, wind) * side
          : mix(1.28, -1.24, ease(strike)) * side;
      grip = [0.24 * side, 1.28, 0.48 + Math.sin(strike * Math.PI) * 0.15];
      direction = [
        Math.sin(angle),
        0.12 + (cut === 0 ? 0.18 : -0.1) * Math.cos(strike * Math.PI),
        Math.cos(angle),
      ];
    } else {
      const angle =
        age < attack.windup
          ? mix(0.45, 1.18, wind)
          : mix(1.18, -0.58, ease(strike));
      grip = [0.12, 1.35, 0.52];
      direction = [-0.08, Math.sin(angle), Math.cos(angle)];
    }
    grip = grip.map((v, i) => mix(v, [0.32, 1.23, 0.48][i], returning));
    direction = direction.map((v, i) =>
      mix(v, [-0.16, 0.95, 0.27][i], returning)
    );
  } else if (fighter.guard) {
    const raised = ease((time - fighter.guardAt) / 0.085);
    grip = [
      mix(0.32, 0.18, raised),
      mix(1.23, 1.38, raised),
      mix(0.48, 0.5, raised),
    ];
    grip[1] += fighter.guardElevation * raised;
    direction = [
      mix(-0.16, -0.93, raised),
      mix(0.95, 0.36, raised),
      mix(0.27, 0.08, raised),
    ];
  }
  const norm = Math.hypot(...direction),
    reach = weaponFor(fighter).reach;
  const recoil = Math.max(0, (fighter.recoilUntil - time) / 0.24);
  grip[2] -= 0.17 * Math.sin(Math.min(1, recoil) * Math.PI * 0.8);
  const pitch = clamp(fighter.pitch || 0, -0.48, 0.48);
  grip[1] += Math.sin(pitch) * 0.35;
  const base = localPoint(fighter, ...grip, yaw);
  const pitchedY =
    direction[1] * Math.cos(pitch) + direction[2] * Math.sin(pitch);
  const pitchedForward =
    direction[2] * Math.cos(pitch) - direction[1] * Math.sin(pitch);
  const tip = localPoint(
    fighter,
    grip[0] + (direction[0] / norm) * reach,
    grip[1] + (pitchedY / norm) * reach,
    grip[2] + (pitchedForward / norm) * reach,
    yaw
  );
  if (fighter.contactPose && time < fighter.recoilUntil) {
    const t = ease((time - fighter.freezeUntil) / 0.2),
      bounce = Math.sin(t * Math.PI) * 0.1;
    const reboundingBase = lerp(fighter.contactPose.base, base, t),
      reboundingTip = lerp(fighter.contactPose.tip, tip, t);
    reboundingTip.x += Math.cos(yaw) * bounce;
    reboundingTip.y += bounce;
    const axis = sub(reboundingTip, reboundingBase);
    return {
      base: reboundingBase,
      tip: add(
        reboundingBase,
        mul(axis, reach / Math.max(0.001, length(axis)))
      ),
    };
  }
  return { base, tip };
}
function sweptContact(oldA, a, oldB, b) {
  let best = { distance: Infinity };
  // Fixed substeps already bound tip motion. These intermediates cover contact
  // between samples rather than relying on a single instantaneous ray.
  for (const t of [0, 0.5, 1]) {
    const hit = segmentContact(
      lerp(oldA.base, a.base, t),
      lerp(oldA.tip, a.tip, t),
      lerp(oldB.base, b.base, t),
      lerp(oldB.tip, b.tip, t)
    );
    if (hit.distance < best.distance) best = hit;
  }
  return best;
}
export function createMeleeWorld({
  seed = 731204,
  blocked = /** @type {(from: {x: number, y: number, z: number}, to: {x: number, y: number, z: number}) => boolean} */ (() => false),
  damage = null,
} = {}) {
  let time = 0,
    sequence = 0,
    randomSeed = seed >>> 0;
  const fighters = new Map(),
    events = [],
    stats = {
      hits: 0,
      blocks: 0,
      parries: 0,
      clashes: 0,
      guardBreaks: 0,
      worldHits: 0,
      attacks: 0,
    };
  const random = () => {
    randomSeed = (Math.imul(randomSeed, 1664525) + 1013904223) >>> 0;
    return randomSeed / 4294967296;
  };
  function emit(type, attacker, defender, point, amount = 0) {
    const event = {
      id: ++sequence,
      time,
      type,
      attacker: attacker.id,
      defender: defender?.id,
      point,
      damage: amount,
      weapon: attacker.weapon,
      defenderWeapon: defender?.weapon,
    };
    events.push(event);
    if (events.length > 64) events.shift();
    return event;
  }
  function guard(f, on, freshPress = true) {
    on =
      !!on &&
      f.enabled &&
      f.armed &&
      f.health > 0 &&
      time >= f.staggerUntil &&
      !f.attack &&
      f.posture > 1;
    if (on && !f.guard) {
      f.guardAt = time;
      f.parryArmed = freshPress && time >= f.parryReadyAt;
      f.parryReadyAt = Math.max(
        f.parryReadyAt,
        time + MELEE_LIMITS.parryCooldown
      );
    }
    if (!on) f.parryArmed = false;
    f.guard = on;
    return on;
  }
  function slash(f, cut = null) {
    if (!f.enabled || !f.armed || f.health <= 0 || time < f.staggerUntil)
      return false;
    if (f.attack) {
      if (
        time - f.attack.start > f.attack.windup + f.attack.active &&
        !f.queued
      ) {
        f.queued = true;
        return true;
      }
      return false;
    }
    if (time > f.comboUntil) f.combo = 0;
    const index = cut ?? f.combo,
      profile = weaponFor(f).cuts[index],
      riposte = time < f.riposteUntil;
    if (!profile) return false;
    const cost = profile.cost * (f.attackCostScale ?? 1);
    if (f.posture < cost + 2) return false;
    guard(f, false);
    f.posture -= cost;
    f.lastExertion = time;
    f.attack = {
      ...profile,
      cut: index,
      start: time,
      yaw: f.yaw,
      windup: profile.windup * (riposte ? 0.68 : 1),
      damage: profile.damage + (riposte ? 10 : 0),
      spent: false,
      sounded: false,
      id: ++f.attackSerial,
    };
    f.riposteUntil = 0;
    f.combo = (index + 1) % CUTS.length;
    f.comboUntil = time + 1.5;
    f.queued = false;
    stats.attacks++;
    emit('windup', f, null, bladePose(f, time).base);
    return true;
  }
  function cancel(f, { recover = false } = {}) {
    f.attack = null;
    f.guard = false;
    f.queued = false;
    f.parryArmed = false;
    f.aiGuardHeld = false;
    f.contactPose = null;
    f.freezeUntil = 0;
    f.recoilUntil = 0;
    f.guardElevation = 0;
    f.pose = null;
    f.previousPose = null;
    if (recover) {
      f.posture = 100;
      f.staggerUntil = 0;
      f.riposteUntil = 0;
      f.nextAttackAt = time + 0.8;
      f.combo = 0;
      f.comboUntil = 0;
      f.parryReadyAt = time;
    }
  }
  function deflect(f, stagger) {
    f.contactPose = bladePose(f, time);
    f.freezeUntil = time + 0.045;
    f.recoilUntil = time + 0.24;
    f.attack = null;
    f.queued = false;
    f.staggerUntil = Math.max(f.staggerUntil, time + stagger);
    f.guard = false;
    f.lastExertion = time;
  }
  function wound(attacker, defender, amount, point, type = 'hit') {
    const scaled = Math.round(amount * attacker.damageScale),
      before = defender.health;
    defender.health = damage
      ? damage(defender, scaled, attacker)
      : Math.max(0, defender.health - scaled);
    defender.lastExertion = time;
    defender.contactPose = bladePose(defender, time);
    defender.freezeUntil = time;
    defender.recoilUntil = time + 0.24;
    if (defender.health <= 0) cancel(defender);
    emit(
      type,
      attacker,
      defender,
      point,
      Math.max(0, before - defender.health)
    );
  }
  function ai(f, target, slots) {
    if (
      !f.ai ||
      !f.aggressive ||
      !target ||
      target.health <= 0 ||
      !target.enabled
    )
      return;
    const distance = Math.hypot(f.x - target.x, f.z - target.z);
    if (distance > 3.3 || Math.abs(f.y - target.y) > 1.5) {
      guard(f, false);
      f.aiGuardHeld = false;
      return;
    }
    const incoming = target.attack;
    if (
      incoming &&
      incoming.id !== f.observedAttack &&
      facing(f, target) > 0.1
    ) {
      f.observedAttack = incoming.id;
      const choice = random();
      f.defendAt = choice < 0.72 ? time + 0.12 + random() * 0.13 : Infinity;
      f.releaseGuardAt = time + 0.6 + random() * 0.16;
    }
    const wantsGuard =
      !f.attack && time >= f.defendAt && time < f.releaseGuardAt;
    guard(f, wantsGuard, wantsGuard && !f.aiGuardHeld);
    f.aiGuardHeld = wantsGuard;
    if (wantsGuard)
      f.nextAttackAt = Math.max(f.nextAttackAt, f.releaseGuardAt + 0.09);
    if (
      !f.attack &&
      !f.guard &&
      time >= f.nextAttackAt &&
      time >= f.staggerUntil &&
      distance < weaponFor(f).attackDistance &&
      slots.count < MELEE_LIMITS.maxAttackers
    ) {
      if (slash(f)) {
        slots.count++;
        f.nextAttackAt = time + 1.05 + random() * 0.6;
      }
    }
  }
  function step(dt, targetId = 'player') {
    const active = [...fighters.values()]
      .filter((f) => f.enabled && f.health > 0)
      .slice(0, MELEE_LIMITS.maxFighters);
    const count = Math.max(1, Math.ceil(Math.min(0.2, Math.max(0, dt)) * 120)),
      h = Math.min(0.2, Math.max(0, dt)) / count;
    for (let tick = 0; tick < count; tick++) {
      time += h;
      const slots = { count: active.filter((f) => f.ai && f.attack).length };
      for (const f of active) {
        if (f.guard) {
          f.posture = Math.max(0, f.posture - h * 2);
          if (f.posture <= 1) guard(f, false);
        } else if (
          !f.attack &&
          time >= f.staggerUntil &&
          time - f.lastExertion > 0.7
        )
          f.posture = Math.min(100, f.posture + 24 * h);
        const a = f.attack;
        if (a) {
          if (time - a.start < a.windup * 0.65) {
            const d = Math.atan2(
              Math.sin(f.yaw - a.yaw),
              Math.cos(f.yaw - a.yaw)
            );
            a.yaw += clamp(d, -4 * h, 4 * h);
          }
          if (!a.sounded && time >= a.start + a.windup) {
            a.sounded = true;
            emit('swing', f, null, bladePose(f, time).base);
          }
          if (time >= a.start + a.windup + a.active + a.recovery) {
            f.attack = null;
            if (f.queued) slash(f);
          }
        }
        ai(f, fighters.get(targetId), slots);
        const highGuard =
          f.guard &&
          active.some(
            (other) =>
              other !== f &&
              other.attack?.cut === 2 &&
              facing(f, other) > 0.4 &&
              Math.hypot(f.x - other.x, f.z - other.z) < 3.3
          );
        f.guardElevation += clamp(
          (highGuard ? 0.48 : 0) - f.guardElevation,
          -h * 4,
          h * 4
        );
        f.previousPose = f.pose || bladePose(f, time - h);
        f.pose = bladePose(f, time);
      }
      const contacts = [];
      for (const a of active) {
        if (attackPhase(a, time) !== 'strike') continue;
        for (const b of active) {
          if (
            a === b ||
            (a.id !== 'player' && b.id !== 'player') ||
            Math.hypot(a.x - b.x, a.z - b.z) > 3.25 ||
            Math.abs(a.y - b.y) > 1.6
          )
            continue;
          const blade = sweptContact(
            a.previousPose,
            a.pose,
            b.previousPose,
            b.pose
          );
          if (
            b.armed &&
            b.guard &&
            facing(b, a) >= MELEE_LIMITS.guardCone &&
            blade.distance < 0.27
          )
            contacts.push({ type: 'guard', a, b, hit: blade, priority: 0 });
          else if (
            b.armed &&
            attackPhase(b, time) === 'strike' &&
            blade.distance < 0.19 &&
            facing(a, b) > 0.1 &&
            facing(b, a) > 0.1
          )
            contacts.push({ type: 'clash', a, b, hit: blade, priority: 0 });
          const body = {
            base: { x: b.x, y: b.y + 0.55, z: b.z },
            tip: { x: b.x, y: b.y + 1.96, z: b.z },
          };
          const hit = sweptContact(a.previousPose, a.pose, body, body);
          if (hit.distance < 0.38)
            contacts.push({ type: 'body', a, b, hit, priority: 1 });
        }
      }
      contacts.sort(
        (a, b) =>
          a.priority - b.priority ||
          length(sub(a.hit.point, a.a.pose.base)) -
            length(sub(b.hit.point, b.a.pose.base))
      );
      for (const c of contacts) {
        const { a, b, hit } = c;
        if (
          attackPhase(a, time) !== 'strike' ||
          b.health <= 0 ||
          blocked(localPoint(a, 0, 1.4, 0), hit.point)
        )
          continue;
        if (c.type === 'guard' && b.guard) {
          const damage = a.attack.guardDamage;
          a.attack.spent = true;
          b.lastExertion = time;
          b.contactPose = bladePose(b, time);
          b.freezeUntil = time + 0.035;
          b.recoilUntil = time + 0.24;
          if (b.parryArmed && time - b.guardAt <= MELEE_LIMITS.parryWindow) {
            b.parryArmed = false;
            b.posture = Math.max(0, b.posture - 4);
            b.riposteUntil = time + 0.72;
            a.posture = Math.max(0, a.posture - 17);
            deflect(a, 0.52);
            stats.parries++;
            emit('parry', a, b, hit.point);
          } else if (b.posture < damage) {
            b.posture = 0;
            deflect(b, 0.78);
            stats.guardBreaks++;
            wound(a, b, 10, hit.point, 'guard-break');
            deflect(a, 0.18);
          } else {
            b.posture -= damage;
            deflect(a, 0.2);
            stats.blocks++;
            emit('block', a, b, hit.point);
          }
        } else if (c.type === 'clash' && attackPhase(b, time) === 'strike') {
          a.posture = Math.max(0, a.posture - 11);
          b.posture = Math.max(0, b.posture - 11);
          deflect(a, 0.26);
          deflect(b, 0.26);
          stats.clashes++;
          emit('clash', a, b, hit.point);
        } else if (c.type === 'body') {
          const damage = a.attack.damage;
          a.attack.spent = true;
          wound(a, b, damage, hit.point);
          stats.hits++;
        }
      }
      for (const f of active)
        if (
          attackPhase(f, time) === 'strike' &&
          blocked(f.pose.base, f.pose.tip)
        ) {
          f.attack.spent = true;
          stats.worldHits++;
          emit('world', f, null, f.pose.tip);
          deflect(f, 0.22);
        }
    }
    return events;
  }
  return {
    get time() {
      return time;
    },
    fighters,
    events,
    stats,
    step,
    guard,
    slash,
    cancel,
    add(f) {
      fighters.set(f.id, f);
      return f;
    },
    remove(id) {
      fighters.delete(id);
    },
    snapshot() {
      return {
        time,
        ...stats,
        fighters: [...fighters.values()].map((f) => ({
          id: f.id,
          weapon: f.weapon,
          enabled: f.enabled,
          aggressive: !!f.aggressive,
          health: f.health,
          posture: f.posture,
          guard: f.guard,
          phase: attackPhase(f, time),
          cut: f.attack?.cut,
          attackAge: f.attack ? time - f.attack.start : null,
          parryReady: f.parryArmed,
          riposte: time < f.riposteUntil,
          stagger: Math.max(0, f.staggerUntil - time),
          blade: bladePose(f, time),
        })),
        events: events.slice(-16),
      };
    },
  };
}
