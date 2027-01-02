// Bounded foot navigation and a persistent cruiser crew. The caller supplies
// world collision and observed targets; this module never teleports a pursuer.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const mix = (a, b, t) => a + (b - a) * t;
export const POLICE_RESPONSE = Object.freeze({
  exitRadius: 14,
  exitSpeed: 0.35,
  exitSeconds: 1.25,
  enterSeconds: 1.1,
  footSpeed: 5.2,
  meleeDistance: 1.58,
  returnDistance: 34,
  searchSeconds: 4,
  routeNodes: 224,
  routeInterval: 0.8,
});
export function cruiserSeat(car, side = -1) {
  return local(car, 0.45, side * 0.65);
}
export function cruiserExit(car, side = -1) {
  return local(car, 0.45, side * 3.15);
}
function local(car, along, side) {
  return {
    x: car.x + Math.cos(car.heading) * along + Math.sin(car.heading) * side,
    z: car.z - Math.sin(car.heading) * along + Math.cos(car.heading) * side,
  };
}
export function footLineClear(a, b, blocked) {
  const steps = Math.max(1, Math.ceil(distance(a, b) / 0.3));
  for (let i = 1; i <= steps; i++)
    if (blocked(mix(a.x, b.x, i / steps), mix(a.z, b.z, i / steps)))
      return false;
  return true;
}
function approachPoint(from, to, stop) {
  const d = Math.max(0.001, distance(from, to)),
    t = Math.max(0, 1 - stop / d);
  return { x: mix(from.x, to.x, t), z: mix(from.z, to.z, t) };
}
function vehicleDepth(x, z, car) {
  const dx = x - car.x,
    dz = z - car.z;
  const along = dx * Math.cos(car.heading) - dz * Math.sin(car.heading);
  const across = dx * Math.sin(car.heading) + dz * Math.cos(car.heading);
  return Math.max(
    0,
    Math.min(
      car.halfLength + 0.42 - Math.abs(along),
      car.halfWidth + 0.42 - Math.abs(across)
    )
  );
}
// Moving traffic can overlap a foot actor between updates. Separate at walking
// speed, only reducing existing penetration; never enter another hull or wall.
export function separateOfficerFromVehicles(
  state,
  vehicles,
  dt,
  blocked = /** @type {(x: number, z: number) => boolean} */ (() => false)
) {
  const depths = vehicles.map((car) => vehicleDepth(state.x, state.z, car));
  const depth = depths.reduce((a, b) => a + b, 0);
  if (depth === 0) return false;
  const step = POLICE_RESPONSE.footSpeed * Math.min(dt, 0.15);
  let best = null,
    bestDepth = depth;
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8;
    const p = {
      x: state.x + Math.cos(angle) * step,
      z: state.z + Math.sin(angle) * step,
    };
    if (!footLineClear(state, p, blocked)) continue;
    const next = vehicles.map((car) => vehicleDepth(p.x, p.z, car));
    if (next.some((n, index) => n > depths[index] + 1e-7)) continue;
    const sum = next.reduce((a, b) => a + b, 0);
    if (sum < bestDepth - 1e-7) {
      bestDepth = sum;
      best = p;
    }
  }
  if (best) {
    state.yaw = Math.atan2(state.x - best.x, state.z - best.z);
    state.x = best.x;
    state.z = best.z;
    state.path = [];
    state.nextPlan = 0;
  }
  return true;
}
export function planOfficerRoute(from, to, blocked, stop = 0.2, firstStep = 0) {
  // A coarse route segment can graze a rotated hull between its samples.
  // Validate the actual first walking step too, so replanning can choose a
  // different edge when the movement collision check rejects that corner.
  const clear = (a, b) => {
    if (a === from && firstStep > 0) {
      const d = distance(a, b),
        step = Math.min(firstStep, d, Math.max(0, distance(a, to) - stop));
      const next = {
        x: mix(a.x, b.x, step / (d || 1)),
        z: mix(a.z, b.z, step / (d || 1)),
      };
      if (!footLineClear(a, next, blocked)) return false;
    }
    return footLineClear(a, b, blocked);
  };
  const goal = approachPoint(from, to, stop);
  if (clear(from, goal)) return [goal];
  const cell = 1.2,
    key = (x, z) => x + ',' + z;
  const start = { x: from.x, z: from.z, ix: 0, iz: 0, g: 0, parent: null };
  const open = [start],
    costs = new Map([[key(0, 0), 0]]);
  let best = start;
  for (let n = 0; open.length && n < POLICE_RESPONSE.routeNodes; n++) {
    open.sort((a, b) => a.g + distance(a, to) - b.g - distance(b, to));
    const p = open.shift();
    if (distance(p, to) < distance(best, to)) best = p;
    const end = approachPoint(p, to, stop);
    if (clear(p === start ? from : p, end)) {
      best = { ...end, parent: p };
      break;
    }
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const ix = p.ix + dx,
        iz = p.iz + dz;
      if (Math.abs(ix) > 18 || Math.abs(iz) > 18) continue;
      const q = {
        x: from.x + ix * cell,
        z: from.z + iz * cell,
        ix,
        iz,
        g: p.g + Math.hypot(dx, dz) * cell,
        parent: p,
      };
      if (
        (costs.get(key(ix, iz)) ?? Infinity) <= q.g ||
        !clear(p === start ? from : p, q)
      )
        continue;
      costs.set(key(ix, iz), q.g);
      open.push(q);
    }
  }
  const path = [];
  for (let p = best; p.parent; p = p.parent) path.unshift({ x: p.x, z: p.z });
  return path;
}
export function moveOfficer(
  state,
  goal,
  dt,
  { time, blocked, stop = 0.2, speed = POLICE_RESPONSE.footSpeed }
) {
  if (distance(state, goal) <= stop + 0.04) return;
  if (
    time >= (state.nextPlan ?? 0) ||
    !state.goal ||
    distance(state.goal, goal) > 3
  ) {
    state.path = planOfficerRoute(
      state,
      goal,
      blocked,
      stop,
      speed * Math.min(dt, 0.15)
    );
    state.goal = { ...goal };
    state.nextPlan = time + POLICE_RESPONSE.routeInterval;
    state.plans = (state.plans || 0) + 1;
  }
  while (
    state.path?.length &&
    distance(state, state.path[0]) < (state.path.length > 1 ? 0.12 : 0.02)
  )
    state.path.shift();
  const p = state.path?.[0];
  if (!p) return;
  const dx = p.x - state.x,
    dz = p.z - state.z,
    d = Math.max(0.001, Math.hypot(dx, dz));
  const step = Math.min(
    speed * Math.min(dt, 0.15),
    d,
    Math.max(0, distance(state, goal) - stop)
  );
  const next = { x: state.x + (dx / d) * step, z: state.z + (dz / d) * step };
  if (footLineClear(state, next, blocked)) {
    state.x = next.x;
    state.z = next.z;
    state.yaw = Math.atan2(-dx, -dz);
  } else {
    state.nextPlan = 0;
  }
}
export function createPoliceResponse() {
  return {
    phase: 'SEATED',
    phaseAt: 0,
    readyAt: 0,
    side: -1,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    door: 0,
    visible: false,
    aggressive: false,
    holdVehicle: false,
    deployments: 0,
    nextPlan: 0,
    path: [],
    plans: 0,
    lastSeen: null,
    lastSeenAt: -Infinity,
  };
}
function change(state, phase, time) {
  state.phase = phase;
  state.phaseAt = time;
  state.nextPlan = 0;
  state.path = [];
}
export function stepPoliceResponse(
  state,
  dt,
  {
    time,
    car,
    target = null,
    wanted = false,
    assigned = false,
    canDeploy = true,
    alive = true,
    canMove = true,
    blocked = /** @type {(x: number, z: number) => boolean} */ (() => false),
    exitBlocked = blocked,
  }
) {
  state.aggressive = false;
  const eligible =
    wanted &&
    assigned &&
    target &&
    (target.y ?? 1.8) < 4 &&
    (!target.vehicle || Math.abs(target.speed) < 2);
  if (!alive && state.phase !== 'DOWN') change(state, 'DOWN', time);
  if (state.phase === 'DOWN') {
    state.visible = false;
    state.door = 0;
    state.holdVehicle = true;
    return;
  }
  if (target && wanted && assigned) {
    state.lastSeen = { ...target };
    state.lastSeenAt = time;
  }
  if (state.phase === 'SEATED') {
    Object.assign(state, cruiserSeat(car, state.side));
    state.y = 0.2;
    state.yaw = car.heading - Math.PI / 2;
    state.visible = false;
    state.door = 0;
    if (
      eligible &&
      canDeploy &&
      time >= state.readyAt &&
      distance(car, target) <= POLICE_RESPONSE.exitRadius
    )
      change(state, 'BRAKING', time);
  }
  if (state.phase === 'BRAKING') {
    if (!eligible || distance(car, target) > POLICE_RESPONSE.exitRadius + 8)
      change(state, 'SEATED', time);
    else if (Math.abs(car.speed) <= POLICE_RESPONSE.exitSpeed) {
      const sides = [-1, 1].sort(
        (a, b) =>
          distance(cruiserExit(car, a), target) -
          distance(cruiserExit(car, b), target)
      );
      const side = sides.find((s) =>
        footLineClear(cruiserSeat(car, s), cruiserExit(car, s), exitBlocked)
      );
      if (side !== undefined) {
        state.side = side;
        change(state, 'EXITING', time);
        state.deployments++;
      }
    }
  }
  if (state.phase === 'EXITING' || state.phase === 'ENTERING') {
    const exiting = state.phase === 'EXITING',
      duration = exiting
        ? POLICE_RESPONSE.exitSeconds
        : POLICE_RESPONSE.enterSeconds;
    const t = clamp((time - state.phaseAt) / duration, 0, 1),
      seat = cruiserSeat(car, state.side),
      exit = cruiserExit(car, state.side);
    let p = exiting
      ? clamp((t - 0.22) / 0.6, 0, 1)
      : 1 - clamp((t - 0.15) / 0.65, 0, 1);
    p = p * p * (3 - 2 * p);
    state.x = mix(seat.x, exit.x, p);
    state.z = mix(seat.z, exit.z, p);
    state.y = 0.2 * (1 - p);
    state.yaw = car.heading - Math.PI / 2 + (state.side * Math.PI) / 2;
    state.visible = exiting ? t > 0.22 : t < 0.82;
    state.door = Math.min(clamp(t / 0.2, 0, 1), clamp((1 - t) / 0.18, 0, 1));
    if (t >= 1) {
      change(state, exiting ? 'ON_FOOT' : 'SEATED', time);
      state.readyAt = time + 3;
      state.visible = exiting;
      state.y = 0;
    }
  }
  if (state.phase === 'ON_FOOT') {
    state.visible = true;
    state.y = 0;
    const fleeing =
      target &&
      (distance(state, target) > POLICE_RESPONSE.returnDistance ||
        (target.vehicle && Math.abs(target.speed) > 6));
    if (
      !wanted ||
      !assigned ||
      fleeing ||
      time - state.lastSeenAt > POLICE_RESPONSE.searchSeconds
    )
      change(state, 'RETURNING', time);
    else {
      const goal = target || state.lastSeen;
      if (goal) {
        const stop = goal.vehicle ? 5 : POLICE_RESPONSE.meleeDistance;
        if (canMove) moveOfficer(state, goal, dt, { time, blocked, stop });
        if (distance(state, goal) < 6 && canMove)
          state.yaw = Math.atan2(state.x - goal.x, state.z - goal.z);
        state.aggressive =
          !!target &&
          !target.vehicle &&
          Math.abs((target.y ?? 1.8) - 1.8) < 1.6;
      }
    }
  }
  if (state.phase === 'RETURNING') {
    state.visible = true;
    state.y = 0;
    // Traffic can obstruct the door used on exit. Walk around to the other
    // side if its entry corridor is clear; never board through another car.
    const entryClear = (side) =>
      footLineClear(
        cruiserExit(car, side),
        cruiserSeat(car, side),
        exitBlocked
      );
    if (!entryClear(state.side) && entryClear(-state.side)) {
      state.side *= -1;
      state.nextPlan = 0;
      state.path = [];
    }
    const exit = cruiserExit(car, state.side);
    if (canMove)
      moveOfficer(state, exit, dt, { time, blocked, stop: 0.12, speed: 4.2 });
    if (
      !car.destroyed &&
      distance(state, exit) < 0.2 &&
      footLineClear(exit, cruiserSeat(car, state.side), exitBlocked)
    )
      change(state, 'ENTERING', time);
    else if (eligible && distance(state, target) < 10)
      change(state, 'ON_FOOT', time);
  }
  state.holdVehicle = state.phase !== 'SEATED';
}
