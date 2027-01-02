// Ground pursuit uses persistent world coordinates. A cruiser never returns to
// a stale looping-traffic coordinate when it reaches or loses the suspect.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const headingError = (a, b) =>
  Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const PURSUIT = Object.freeze({
  maxSpeed: 49,
  acceleration: 13,
  braking: 25,
  maxUnits: 3,
  pitCooldown: 6.5,
});
const forward = (h) => ({ x: Math.cos(h), z: -Math.sin(h) });
const right = (h) => ({ x: Math.sin(h), z: Math.cos(h) });
const offset = (p, h, along, side) => {
  const f = forward(h),
    r = right(h);
  return {
    x: p.x + f.x * along + r.x * side,
    z: p.z + f.z * along + r.z * side,
  };
};

/** @param {number[]} axes @param {{blocked?:(x:number,z:number)=>boolean}} [options] */
export function createPursuitNavigator(axes, { blocked = () => false } = {}) {
  const nodes = axes.flatMap((x) => axes.map((z) => ({ x, z }))),
    edges = nodes.map(() => []);
  let built = false,
    plans = 0;
  function clear(a, b) {
    const length = distance(a, b),
      n = Math.max(1, Math.ceil(length / 5));
    let escaping = blocked(a.x, a.z);
    for (let i = 0; i <= n; i++) {
      if (blocked(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) {
        // A side maneuver can enter the navigator's conservative margin while
        // the oriented hull remains clear. Permit a short outward escape; the
        // separate swept hull test still rejects every actual wall collision.
        if (escaping && (length * i) / n < 4.5) continue;
        return false;
      }
      escaping = false;
    }
    return !escaping;
  }
  function build() {
    if (built) return;
    built = true;
    for (let i = 0; i < nodes.length; i++)
      for (const j of [i + 1, i + axes.length]) {
        if (
          j >= nodes.length ||
          (j === i + 1 &&
            Math.floor(i / axes.length) !== Math.floor(j / axes.length))
        )
          continue;
        if (blocked(nodes[i].x, nodes[i].z) || blocked(nodes[j].x, nodes[j].z))
          continue;
        if (clear(nodes[i], nodes[j])) {
          edges[i].push(j);
          edges[j].push(i);
        }
      }
  }
  function visibleNodes(p) {
    return nodes
      .map((n, i) => ({ i, d: distance(p, n) }))
      .sort((a, b) => a.d - b.d)
      .filter((v) => clear(p, nodes[v.i]))
      .slice(0, 4);
  }
  function route(from, to) {
    plans++;
    if (clear(from, to)) return [{ ...to }];
    build();
    const starts = visibleNodes(from),
      ends = visibleNodes(to),
      cost = new Map(),
      parent = new Map(),
      open = new Set();
    for (const s of starts) {
      cost.set(s.i, s.d);
      open.add(s.i);
    }
    while (open.size) {
      const i = [...open].reduce((a, b) => (cost.get(a) < cost.get(b) ? a : b));
      open.delete(i);
      for (const j of edges[i]) {
        const next = cost.get(i) + distance(nodes[i], nodes[j]);
        if (next < (cost.get(j) ?? Infinity)) {
          cost.set(j, next);
          parent.set(j, i);
          open.add(j);
        }
      }
    }
    const best = ends
      .filter((v) => cost.has(v.i))
      .sort((a, b) => cost.get(a.i) + a.d - cost.get(b.i) - b.d)[0];
    if (!best) return [];
    const path = [{ ...to }];
    let i = best.i;
    while (i !== undefined) {
      path.unshift(nodes[i]);
      i = parent.get(i);
    }
    while (path.length > 1 && clear(from, path[1])) path.shift();
    return path;
  }
  function patrolGoal(p, index = 0) {
    build();
    const near = visibleNodes(p)[0];
    if (!near) return { x: p.x, z: p.z };
    if (near.d > 18) return nodes[near.i];
    const choices = edges[near.i];
    return nodes[choices[index % Math.max(1, choices.length)] ?? near.i];
  }
  return {
    clear,
    route,
    patrolGoal,
    diagnostics: () => ({
      plans,
      nodes: nodes.length,
      edges: edges.reduce((s, e) => s + e.length, 0) / 2,
    }),
  };
}

export function createCruiser({
  id = 0,
  x = 0,
  z = 0,
  heading = 0,
  speed = 0,
} = {}) {
  return {
    id,
    x,
    z,
    heading,
    speed,
    steering: 0,
    mode: 'PATROL',
    role: 0,
    side: id % 2 ? 1 : -1,
    lastSeen: null,
    route: [],
    nextPlan: 0,
    modeUntil: 0,
    nextPit: 0,
    aligned: 0,
    stuck: 0,
    reverseUntil: 0,
    nextContact: 0,
    patrolIndex: id,
    patrolTarget: null,
    contacts: 0,
    pits: 0,
    maxStep: 0,
    lastContact: '',
    active: false,
  };
}
function changeMode(unit, mode) {
  if (unit.mode !== mode) {
    unit.mode = mode;
    unit.nextPlan = 0;
    unit.aligned = 0;
  }
}

// Steering and contact decisions are deterministic and independent of Three.js.
// Inputs contain only observed/dispatch information, never an unseen live target.
/**
 * @param {ReturnType<typeof createCruiser>} unit
 * @param {number} delta
 * @param {{time?:number,wanted?:boolean,assigned?:boolean,role?:number,target?:any,lastKnown?:any,navigator:ReturnType<typeof createPursuitNavigator>,blocked?:(x:number,z:number,heading:number)=>boolean,obstacles?:any[],hold?:boolean}} options
 */
export function stepCruiser(
  unit,
  delta,
  {
    time = 0,
    wanted = false,
    assigned = false,
    role = 0,
    target = null,
    lastKnown = null,
    navigator,
    blocked = () => false,
    obstacles = [],
    hold = false,
  }
) {
  if (!Number.isFinite(delta) || delta <= 0) return;
  let remaining = Math.min(delta, 0.15);
  while (remaining > 1e-7) {
    const dt = Math.min(remaining, 1 / 60);
    remaining -= dt;
    unit.active = assigned && wanted;
    unit.role = role;
    if (target && unit.active) unit.lastSeen = { ...target };
    else if (lastKnown && unit.active && !unit.lastSeen)
      unit.lastSeen = { ...lastKnown };
    const contact = target && unit.active ? target : null;
    let goal,
      desiredSpeed = 16,
      tracking = false,
      slot = null;
    if (contact) {
      const f = forward(contact.heading),
        r = right(contact.heading),
        dx = unit.x - contact.x,
        dz = unit.z - contact.z;
      const along = dx * f.x + dz * f.z,
        lateral = dx * r.x + dz * r.z,
        d = distance(unit, contact);
      const aligned =
        Math.abs(headingError(unit.heading, contact.heading)) < 0.32;
      if (!contact.vehicle || Math.abs(contact.speed) < 4) {
        changeMode(unit, 'CONTAIN');
        goal = offset(
          contact,
          contact.heading,
          role === 1 ? 7 : -7,
          (role - 1) * 5
        );
        desiredSpeed = Math.min(24, Math.max(0, distance(unit, goal) - 2) * 2);
      } else {
        tracking = true;
        if (unit.mode === 'PIT' && time >= unit.modeUntil) {
          changeMode(unit, 'RECOVER');
          unit.nextPit = time + PURSUIT.pitCooldown;
        }
        const mayPit =
          role === 0 &&
          !contact.motorcycle &&
          contact.speed >= 8 &&
          contact.speed <= 40 &&
          time >= unit.nextPit;
        if (unit.mode !== 'PIT') {
          if (mayPit && d < 45 && along < 5 && aligned)
            changeMode(unit, 'SETUP_PIT');
          else if (role === 1 || contact.motorcycle)
            changeMode(
              unit,
              along > 11 && aligned ? 'ROLLING_BLOCK' : 'INTERCEPT'
            );
          else changeMode(unit, time < unit.nextPit ? 'RECOVER' : 'CHASE');
        }
        const side = unit.side;
        if (unit.mode === 'SETUP_PIT' || unit.mode === 'PIT') {
          const width = contact.halfWidth + 1.6;
          slot = offset(
            contact,
            contact.heading,
            -5.3,
            side * (width + (unit.mode === 'PIT' ? -0.32 : 1.0))
          );
          const safe =
            navigator.clear(
              unit,
              offset(contact, contact.heading, 18, side * (width + 0.9))
            ) &&
            navigator.clear(
              contact,
              offset(contact, contact.heading, 24, -side * 3)
            );
          if (!safe) {
            changeMode(unit, 'CHASE');
            unit.nextPit = time + 1.5;
            unit.side *= -1;
            slot = null;
          } else if (unit.mode === 'SETUP_PIT') {
            const ready =
              Math.abs(along + 5.3) < 2.3 &&
              Math.abs(lateral - side * (width + 1)) < 0.85 &&
              Math.abs(unit.speed - contact.speed) < 6;
            unit.aligned = ready ? unit.aligned + dt : 0;
            if (unit.aligned > 0.32) {
              changeMode(unit, 'PIT');
              unit.modeUntil = time + 1.35;
            }
          }
        }
        if (!slot) {
          const ahead =
            unit.mode === 'ROLLING_BLOCK'
              ? 12
              : unit.mode === 'INTERCEPT'
                ? 26
                : -12 - role * 7;
          slot = offset(
            contact,
            contact.heading,
            ahead,
            unit.mode === 'INTERCEPT'
              ? side * 5.1
              : unit.mode === 'ROLLING_BLOCK'
                ? 0
                : side * 1.8
          );
        }
        const error = (slot.x - unit.x) * f.x + (slot.z - unit.z) * f.z;
        desiredSpeed = clamp(contact.speed + error * 0.65, 0, PURSUIT.maxSpeed);
        if (unit.mode === 'ROLLING_BLOCK')
          desiredSpeed = Math.min(
            desiredSpeed,
            Math.max(4, contact.speed * 0.76)
          );
        goal = offset(
          slot,
          contact.heading,
          clamp(unit.speed * 0.48, 7, 19),
          0
        );
        if (!navigator.clear(unit, goal)) {
          tracking = false;
          goal = offset(contact, contact.heading, clamp(d * 0.25, 0, 38), 0);
          desiredSpeed = Math.min(PURSUIT.maxSpeed, contact.speed + 10);
        }
      }
    } else if (unit.active && unit.lastSeen) {
      changeMode(unit, 'SEARCH');
      goal = unit.lastSeen;
      desiredSpeed = Math.min(25, Math.max(0, distance(unit, goal) - 4) * 1.3);
    } else {
      changeMode(unit, 'PATROL');
      unit.lastSeen = null;
      if (!unit.patrolTarget || distance(unit, unit.patrolTarget) < 10) {
        unit.patrolTarget = navigator.patrolGoal(unit, unit.patrolIndex++);
        unit.nextPlan = 0;
      }
      goal = unit.patrolTarget;
      desiredSpeed = 16;
    }
    if (time >= unit.nextPlan) {
      unit.route = tracking ? [goal] : navigator.route(unit, goal);
      unit.nextPlan = time + (unit.active ? 0.55 : 2.0);
    }
    if (tracking) unit.route = [goal];
    while (
      unit.route.length > 1 &&
      distance(unit, unit.route[0]) < Math.max(5, unit.speed * 0.2)
    )
      unit.route.shift();
    let aim = unit.route[0];
    if (!aim) {
      desiredSpeed = 0;
    }
    if (unit.active && aim) {
      const f = forward(unit.heading),
        r = right(unit.heading);
      const ahead = obstacles
        .map((other) => ({
          other,
          a: (other.x - unit.x) * f.x + (other.z - unit.z) * f.z,
          b: (other.x - unit.x) * r.x + (other.z - unit.z) * r.z,
        }))
        .filter(
          (p) =>
            p.a > 3 &&
            p.a < Math.max(18, unit.speed * 1.2) &&
            Math.abs(p.b) < 3.4
        )
        .sort((a, b) => a.a - b.a)[0];
      if (ahead)
        for (const side of [unit.side, -unit.side]) {
          const detour = offset(
            unit,
            unit.heading,
            clamp(ahead.a + 8, 12, 32),
            side * 6
          );
          if (
            navigator.clear(unit, detour) &&
            !obstacles.some((o) => distance(o, detour) < 6)
          ) {
            aim = detour;
            desiredSpeed = Math.min(desiredSpeed, 22);
            break;
          }
        }
    }
    const error = aim
      ? headingError(
          Math.atan2(-(aim.z - unit.z), aim.x - unit.x),
          unit.heading
        )
      : 0;
    const steerLimit = clamp(3.5 / (1 + Math.abs(unit.speed) * 0.07), 0.65, 2);
    const desiredTurn = hold ? 0 : clamp(error * 2.4, -steerLimit, steerLimit);
    unit.steering += (desiredTurn - unit.steering) * (1 - Math.exp(-6 * dt));
    if (Math.abs(error) > 0.3)
      desiredSpeed = Math.min(
        desiredSpeed,
        Math.max(5, 20 / (1 + Math.abs(error) * 2.5))
      );
    if (unit.route.length > 1) {
      const a = unit.route[0],
        b = unit.route[1],
        turn = Math.abs(
          headingError(Math.atan2(-(b.z - a.z), b.x - a.x), unit.heading)
        );
      if (turn > 0.5)
        desiredSpeed = Math.min(
          desiredSpeed,
          Math.sqrt(
            9 * 9 + 2 * PURSUIT.braking * Math.max(0, distance(unit, a) - 7)
          )
        );
    }
    const f = forward(unit.heading),
      r = right(unit.heading);
    // Traffic and other cruisers remain physical obstacles. Only the assigned
    // suspect is allowed into the tighter contact envelope used by a PIT.
    for (const other of obstacles) {
      if (other.id === unit.id) continue;
      const dx = other.x - unit.x,
        dz = other.z - unit.z,
        ahead = dx * f.x + dz * f.z,
        side = dx * r.x + dz * r.z;
      if (ahead <= 0 || ahead > 58 || Math.abs(side) > 3.5) continue;
      const room = Math.max(0, ahead - 7.8),
        alongSpeed =
          (other.speed || 0) *
          Math.cos(headingError(other.heading || 0, unit.heading));
      desiredSpeed = Math.min(
        desiredSpeed,
        Math.max(0, alongSpeed) + Math.sqrt(2 * PURSUIT.braking * room)
      );
      if (room < 3) desiredSpeed = Math.min(desiredSpeed, room);
    }
    // A stopped target is an obstacle too; never drive through a person.
    if (
      contact &&
      (!contact.vehicle || contact.speed < 4) &&
      distance(unit, contact) < 8
    )
      desiredSpeed = 0;
    const probe = clamp(
      (unit.speed * unit.speed) / (2 * PURSUIT.braking) + 4,
      5,
      55
    );
    if (aim && !navigator.clear(unit, offset(unit, unit.heading, probe, 0)))
      desiredSpeed = Math.min(desiredSpeed, 6);
    if (time < unit.reverseUntil) {
      desiredSpeed = -5;
      unit.steering = -unit.side * 0.8;
    }
    if (hold) { desiredSpeed = 0; unit.steering = 0; }
    const accel =
      desiredSpeed < unit.speed ? PURSUIT.braking : PURSUIT.acceleration;
    unit.speed += clamp(desiredSpeed - unit.speed, -accel * dt, accel * dt);
    const old = { x: unit.x, z: unit.z };
    const heading =
      unit.heading +
      unit.steering *
        dt *
        Math.sign(unit.speed) *
        Math.min(1, Math.abs(unit.speed) / 3);
    const h = forward(heading),
      nx = unit.x + h.x * unit.speed * dt,
      nz = unit.z + h.z * unit.speed * dt;
    if (
      contact &&
      !contact.vehicle &&
      Math.hypot(nx - contact.x, nz - contact.z) < 5.8
    ) {
      unit.speed = 0;
    } else if (blocked(nx, nz, heading)) {
      unit.speed *= Math.exp(-18 * dt);
      unit.stuck += dt;
      if (unit.stuck > 0.7) {
        unit.reverseUntil = time + 1.1;
        unit.nextPlan = time + 1.2;
        unit.stuck = 0;
        unit.side *= -1;
      }
    } else {
      unit.x = nx;
      unit.z = nz;
      unit.heading = heading;
      if (Math.abs(unit.speed) > 2) unit.stuck = Math.max(0, unit.stuck - dt);
    }
    unit.maxStep = Math.max(unit.maxStep, distance(unit, old));
  }
}

// Four separating axes give real hull overlap instead of a large distance
// bubble. Returns a normal pointing from a towards b and penetration depth.
export function vehicleContact(a, b) {
  const af = forward(a.heading),
    ar = right(a.heading),
    bf = forward(b.heading),
    br = right(b.heading);
  const dx = b.x - a.x,
    dz = b.z - a.z;
  let depth = Infinity,
    normal = null;
  for (const axis of [af, ar, bf, br]) {
    const extent = (p) =>
      Math.abs(p.f.x * axis.x + p.f.z * axis.z) * p.l +
      Math.abs(p.r.x * axis.x + p.r.z * axis.z) * p.w;
    const separation = dx * axis.x + dz * axis.z;
    const overlap =
      extent({ f: af, r: ar, l: a.halfLength ?? 3.6, w: a.halfWidth ?? 1.6 }) +
      extent({ f: bf, r: br, l: b.halfLength ?? 3.6, w: b.halfWidth ?? 1.6 }) -
      Math.abs(separation);
    if (overlap <= 0) return null;
    if (overlap < depth) {
      depth = overlap;
      normal = {
        x: axis.x * Math.sign(separation || 1),
        z: axis.z * Math.sign(separation || 1),
      };
    }
  }
  return { ...normal, depth };
}
// Limit continuous inward motion separately from damage cooldowns. A driver
// holding the accelerator against a blocker must not tunnel through its hull.
export function pursuitContactSpeeds(unit, target, normal) {
  const uf = forward(unit.heading),
    tf = forward(target.heading);
  const un = uf.x * normal.x + uf.z * normal.z;
  const tn = tf.x * normal.x + tf.z * normal.z;
  let unitSpeed = unit.speed,
    targetSpeed = target.speed;
  if (
    targetSpeed * tn < 0 &&
    targetSpeed * tn < unitSpeed * un &&
    Math.abs(tn) > 0.45
  )
    targetSpeed = Math.min(0, unitSpeed * un) / tn;
  if (
    unitSpeed * un > 0 &&
    unitSpeed * un > targetSpeed * tn &&
    Math.abs(un) > 0.45
  )
    unitSpeed = Math.max(0, targetSpeed * tn) / un;
  return { unitSpeed: unitSpeed + 0, targetSpeed: targetSpeed + 0 };
}
export function pursuitImpact(unit, target, time) {
  const contact = vehicleContact(unit, target);
  if (!contact) return null;
  const uf = forward(unit.heading),
    tf = forward(target.heading),
    tr = right(target.heading);
  const closing = Math.max(
    0,
    (uf.x * unit.speed - tf.x * target.speed) * contact.x +
      (uf.z * unit.speed - tf.z * target.speed) * contact.z
  );
  const along = (unit.x - target.x) * tf.x + (unit.z - target.z) * tf.z;
  const side =
    Math.sign((unit.x - target.x) * tr.x + (unit.z - target.z) * tr.z) ||
    unit.side;
  const pit =
    unit.mode === 'PIT' &&
    !target.motorcycle &&
    target.speed >= 8 &&
    target.speed <= 40 &&
    along < -0.8 &&
    along > -8 &&
    Math.abs(headingError(unit.heading, target.heading)) < 0.45;
  if (time < unit.nextContact)
    return {
      ...contact,
      kind: 'RESTING',
      damage: 0,
      yaw: 0,
      shove: 0,
      slow: 1,
    };
  unit.nextContact = time + 0.85;
  unit.contacts++;
  const kind = pit ? 'PIT' : closing > 4 ? 'IMPACT' : 'CONTACT';
  unit.lastContact = kind;
  if (pit) {
    unit.pits++;
    unit.nextPit = time + PURSUIT.pitCooldown;
    unit.mode = 'RECOVER';
    unit.nextPlan = 0;
  }
  return {
    ...contact,
    kind,
    damage: pit ? 6 : clamp(closing * 0.65, 0, 32),
    yaw: pit ? -side * clamp(target.speed * 0.055, 0.6, 1.65) : 0,
    shove: pit ? 3 : clamp(closing * 0.12, 0, 3.5),
    slow: pit ? 0.74 : clamp(1 - closing * 0.012, 0.4, 1),
  };
}
