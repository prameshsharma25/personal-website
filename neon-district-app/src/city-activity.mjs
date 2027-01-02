// Lightweight, visible activity. The existing neighborhood population budget
// selects agents for this system; the remaining population stays dormant.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const roles = ['resident', 'worker', 'shopkeeper', 'courier', 'visitor'];
const schedules = {
  resident: [['HOME', .15, 15], ['SHOPPING', .58, 12], ['SOCIALIZE', .84, 16]],
  worker: [['COMMUTE', .86, 14], ['SHOPPING', .46, 8], ['HOME', .12, 17]],
  shopkeeper: [['OPEN_SHOP', .6, 36], ['SUPPLY_RUN', .19, 8], ['SOCIALIZE', .83, 8]],
  courier: [['COLLECT', .15, 3], ['DELIVER', .83, 4], ['SHOPPING', .55, 5]],
  visitor: [['PHOTOGRAPH', .8, 10], ['SHOPPING', .35, 12], ['SOCIALIZE', .6, 10]],
};
const modulo = (v, n) => ((v % n) + n) % n;
const signalKey = s => `${s.x},${s.z}`;
const carLength = car => car.isMotorcycle ? 3.0 : 7.4;
const variation = (seed, salt) => {
  let value = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  value = Math.imul(value ^ value >>> 16, 0x21f0aaad);
  value = Math.imul(value ^ value >>> 15, 0x735a2d97);
  return ((value ^ value >>> 15) >>> 0) / 4294967296;
};

export function createSpatialGrid(items, size = 2, point = item => item) {
  const cells = new Map();
  for (const item of items) {
    const p = point(item), key = `${Math.floor(p.x / size)},${Math.floor(p.z / size)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(item);
  }
  return {
    near(x, z, radius = size) {
      const found = [];
      for (let ix = Math.floor((x - radius) / size); ix <= Math.floor((x + radius) / size); ix++) {
        for (let iz = Math.floor((z - radius) / size); iz <= Math.floor((z + radius) / size); iz++) {
          const bucket = cells.get(`${ix},${iz}`);
          if (bucket) found.push(...bucket);
        }
      }
      return found;
    },
  };
}

// Static exterior footprints are indexed lazily after city construction. Door
// enable flags and vertical lift positions remain live properties of each box.
export function createPedestrianBlocker(boxes, radius = .3, size = 24) {
  let count = -1;
  const cells = new Map();
  return (x, z) => {
    if (count !== boxes.length) {
      count = boxes.length;
      cells.clear();
      for (const box of boxes) {
        for (let ix = Math.floor((box.minX - radius) / size); ix <= Math.floor((box.maxX + radius) / size); ix++) {
          for (let iz = Math.floor((box.minZ - radius) / size); iz <= Math.floor((box.maxZ + radius) / size); iz++) {
            const key = `${ix},${iz}`;
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push(box);
          }
        }
      }
    }
    const nearby = cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) || [];
    return nearby.some(box => box.enabled !== false && (box.minY ?? 0) < 1.7 && box.maxY > .3
      && x > box.minX - radius && x < box.maxX + radius && z > box.minZ - radius && z < box.maxZ + radius);
  };
}

/**
 * @param {{ signals?: Array<{ x: number, z: number }>, signalState?: (signal: any, axis: string, elapsed: number) => string, blocked?: (x: number, z: number) => boolean, loopLength?: number }} [options]
 */
export function createCityActivity({ signals = [], signalState = () => 'GREEN', blocked = () => false, loopLength = 1120 } = {}) {
  let serial = 0;
  let crowdGrid = createSpatialGrid([]);
  let vehicleGrid = createSpatialGrid([], 22);
  const signalGrid = createSpatialGrid(signals, 64);
  let activeAgents = [];
  let trafficCars = [];
  const pedestrianCrossings = new Map();
  const carReservations = new Map();
  const leaders = new Map();
  const routes = [];
  let regularTraffic = new Set();
  const counters = { visits: 0, crossings: 0, avoidance: 0, trafficStops: 0 };
  let lastPlayer = { x: Infinity, z: Infinity };

  function registerRoutes(newRoutes = []) {
    for (const route of newRoutes) {
      const points = (route.points || route.waypoints || []).filter(p => Number.isFinite(p.x) && Number.isFinite(p.z));
      if (points.length > 1 && !routes.some(r => r.id === route.id)) routes.push({ ...route, points, centerX: points.reduce((sum, point) => sum + point.x, 0) / points.length });
    }
  }

  function initializeAgent(agent, elapsed, hour) {
    if (agent.activity) return agent.activity;
    const id = serial++;
    const role = roles[id % roles.length];
    const seed = (Math.floor((agent.phase || 0) * 1048576) ^ Math.floor(agent.x * 1024) ^ Math.floor(agent.z * 8192)) >>> 0;
    const shift = hour >= 6 && hour < 18 ? 0 : hour < 23 ? 1 : 2;
    const state = {
      id, role, task: (id + shift) % 3, until: 0,
      destination: null, route: null, point: 0, nextSteering: elapsed,
      crossing: null, travelSpeed: 1.1 + (id % 9) * .09,
      waiting: false, moving: true, steerX: 0, steerZ: 0, slowdown: 1,
      seed, routeDirection: variation(seed, 1) < .5 ? -1 : 1, initialPauseUntil: 0,
    };
    agent.activity = state;
    agent.activityRole = role;
    chooseDestination(agent, state, elapsed);
    if (state.route?.varied && state.destination.dwell > 0 && distance(agent, state.destination) > .45
      && distance(agent, state.destination) < 2.5 && variation(seed, 2) < .5) {
      state.initialPauseUntil = elapsed + 1.5 + variation(seed, 3) * 5;
    }
    return state;
  }

  function chooseDestination(agent, state, elapsed) {
    // A modest subset takes authored market/courtyard loops. Others retain the
    // connected sidewalk lanes, rather than teleporting to far-away shops.
    if (!state.route && state.id % 3 !== 0) {
      let best = null;
      for (const route of routes) {
        for (let i = 0; i < route.points.length; i++) {
          const point = route.points[i], d = distance(agent, point);
          if (d < (route.captureRadius || 24) && (!best || d < best.distance)) best = { route, point: i, distance: d };
        }
      }
      if (best) { state.route = best.route; state.point = best.point; }
    }
    if (state.route) {
      const point = state.route.points[modulo(state.point, state.route.points.length)];
      const varied = state.route.varied === true;
      let x = point.x + (varied ? (variation(state.seed, 4) - .5) * 1.1 : 0);
      let z = point.z + (varied ? (variation(state.seed, 5) - .5) * 1.4 : 0);
      if (varied && blocked(x, z)) { x = point.x; z = point.z; }
      state.destination = { x, z, purpose: (point.purpose || point.kind || 'VISIT_MARKET').toUpperCase(), name: point.name || state.route.name || 'Neighborhood visit', dwell: (point.dwell ?? 5) * (varied ? .65 + variation(state.seed, 6 + state.task) * .9 : 1) };
    } else {
      const [purpose, fraction, dwell] = schedules[state.role][state.task % 3];
      let along = agent.min + (agent.max - agent.min) * clamp(fraction + (state.id % 7 - 3) * .015, .06, .94);
      // Waiting and shopping happen at the pavement, never halfway across a road.
      for (const signal of signals) {
        const across = agent.axis === 'x' ? signal.z : signal.x;
        if (Math.abs(agent.fixed - across) > 27 || Math.abs(along - signal[agent.axis]) > 20) continue;
        const low = signal[agent.axis] - 21, high = signal[agent.axis] + 21;
        along = low >= agent.min && (along < signal[agent.axis] || high > agent.max) ? low : high <= agent.max ? high : along;
      }
      state.destination = { x: agent.axis === 'x' ? along : agent.fixed, z: agent.axis === 'z' ? along : agent.fixed, purpose, name: `${state.role} / ${purpose.toLowerCase().replaceAll('_', ' ')}`, dwell };
    }
    state.until = 0;
    state.nextSteering = elapsed;
    agent.activityDestination = { ...state.destination };
  }

  function beginCrowd(agents, elapsed, player, hour = 21) {
    activeAgents = agents;
    lastPlayer = player;
    pedestrianCrossings.clear();
    for (const agent of agents) {
      const state = initializeAgent(agent, elapsed, hour);
      if (state.crossing && (agent[state.crossing.axis] - state.crossing.coordinate) * state.crossing.direction > 19) state.crossing = null;
      if (state.crossing) {
        const key = signalKey(state.crossing.signal);
        if (!pedestrianCrossings.has(key)) pedestrianCrossings.set(key, new Set());
        pedestrianCrossings.get(key).add(state.crossing.axis);
      }
    }
    crowdGrid = createSpatialGrid(agents.filter(a => a.alive !== false));
  }

  function pedestrianMayCross(agent, state, vx, vz, elapsed) {
    if (state.crossing) return true; // Finish crossing if the light changes.
    const axis = Math.abs(vx) > Math.abs(vz) ? 'x' : 'z';
    const crossAxis = axis === 'x' ? 'z' : 'x';
    const direction = Math.sign(axis === 'x' ? vx : vz);
    let next = null;
    for (const signal of signalGrid.near(agent.x, agent.z, 30)) {
      if (Math.abs(agent[crossAxis] - signal[crossAxis]) > 27) continue;
      const ahead = (signal[axis] - agent[axis]) * direction;
      if (ahead > 14.8 && ahead < 19 && (!next || ahead < next.ahead)) next = { signal, ahead };
    }
    if (!next) return true;
    const crossingCars = vehicleGrid.near(next.signal.x, next.signal.z, 18).some(car => {
      if (car.axis === axis || car.destroyed) return false;
      const p = vehiclePoint(car);
      return Math.abs(p.x - next.signal.x) < 17 && Math.abs(p.z - next.signal.z) < 17;
    });
    if (signalState(next.signal, axis, elapsed) !== 'GREEN' || crossingCars) return false;
    state.crossing = { signal: next.signal, axis, coordinate: next.signal[axis], direction };
    const key = signalKey(next.signal);
    if (!pedestrianCrossings.has(key)) pedestrianCrossings.set(key, new Set());
    pedestrianCrossings.get(key).add(axis);
    counters.crossings++;
    return true;
  }

  function stepPedestrian(agent, dt, elapsed, player = lastPlayer) {
    const state = initializeAgent(agent, elapsed, 21);
    const goal = state.destination;
    state.moving = false;
    if (!goal || !dt) return 0;
    if (elapsed < state.initialPauseUntil) {
      agent.activityState = goal.purpose; agent.bob = 0;
      agent.yaw = agent.x < state.route.centerX ? Math.PI / 2 : -Math.PI / 2;
      return 0;
    }
    const d = distance(agent, goal);
    if (d < .45) {
      if (!state.until) {
        state.until = elapsed + goal.dwell;
        agent.activityState = goal.purpose;
        counters.visits++;
      }
      if (elapsed < state.until) { agent.bob = 0; return 0; }
      state.task++;
      if (state.route) state.point += state.routeDirection;
      chooseDestination(agent, state, elapsed);
      return 0;
    }
    let vx = (goal.x - agent.x) / d, vz = (goal.z - agent.z) / d;
    if (!pedestrianMayCross(agent, state, vx, vz, elapsed)) {
      state.waiting = true;
      agent.activityState = 'WAIT_CROSSING';
      agent.bob = 0;
      return 0;
    }
    state.waiting = false;
    const playerDistance = distance(agent, player);
    if (elapsed >= state.nextSteering) {
      let slowdown = 1, steerX = 0, steerZ = 0;
      for (const other of crowdGrid.near(agent.x, agent.z, 1.9)) {
        if (other === agent || other.alive === false) continue;
        const dx = agent.x - other.x, dz = agent.z - other.z, separation = Math.hypot(dx, dz);
        if (separation >= 1.7) continue;
        const facing = -(dx * vx + dz * vz);
        if (facing > 0 && separation < 1.2) slowdown = Math.min(slowdown, .2 + separation * .35);
        if (separation > .01) {
          const strength = (1.7 - separation) * .65;
          steerX += dx / separation * strength;
          steerZ += dz / separation * strength;
        } else {
          // Stable opposite choices separate agents that spawn at the same point.
          const side = state.id < (other.activity?.id ?? Infinity) ? -1 : 1;
          steerX += -vz * side; steerZ += vx * side;
        }
      }
      const pd = playerDistance;
      if (pd < 1.5 && pd > .01) {
        steerX += (agent.x - player.x) / pd * (1.5 - pd);
        steerZ += (agent.z - player.z) / pd * (1.5 - pd);
      }
      if (Math.abs(steerX) + Math.abs(steerZ) > .1) counters.avoidance++;
      state.steerX = steerX; state.steerZ = steerZ; state.slowdown = slowdown;
      state.nextSteering = elapsed + (playerDistance > 140 ? 1.2 : playerDistance > 70 ? .55 : .07);
    }
    const { steerX, steerZ, slowdown } = state;
    vx += steerX; vz += steerZ;
    const length = Math.hypot(vx, vz) || 1;
    const step = Math.min(d, state.travelSpeed * slowdown * dt);
    let nx = agent.x + vx / length * step, nz = agent.z + vz / length * step;
    if (!state.route) {
      // Avoidance stays on the sidewalk corridor rather than drifting into walls.
      if (agent.axis === 'x') nz = clamp(nz, agent.fixed - 1.15, agent.fixed + 1.15);
      else nx = clamp(nx, agent.fixed - 1.15, agent.fixed + 1.15);
    }
    if (blocked(nx, nz)) {
      if (!blocked(nx, agent.z)) nz = agent.z;
      else if (!blocked(agent.x, nz)) nx = agent.x;
      else { agent.activityState = 'YIELD_OBSTACLE'; agent.bob = 0; return 0; }
    }
    if (Math.hypot(nx - agent.x, nz - agent.z) < .0001) return 0;
    agent.yaw = Math.atan2(agent.x - nx, agent.z - nz);
    agent.direction = (agent.axis === 'x' ? nx - agent.x : nz - agent.z) >= 0 ? 1 : -1;
    agent.x = nx; agent.z = nz; agent.along = agent[agent.axis];
    state.moving = true;
    agent.activityState = slowdown < .6 ? 'YIELD_PEDESTRIAN' : `TO_${goal.purpose}`;
    agent.bob = Math.abs(Math.sin(elapsed * 5.5 + agent.phase)) * .035;
    return Math.sin(elapsed * 5.5 + agent.phase) * .4 * slowdown;
  }

  function normalizeVehicle(car, elapsed) {
    if (car.motionCoord == null) {
      car.motionCoord = modulo(elapsed * car.speed + car.phase, loopLength) - loopLength / 2;
      car.aiDirection = Math.sign(car.speed) || 1;
      car.aiSpeed = Math.abs(car.speed);
    }
    if (!car.activityLaneAssigned) {
      const side = car.axis === 'x' ? -1 : 1;
      car.lane = Math.abs(car.lane || 7) * car.aiDirection * side;
      car.activityLaneAssigned = true;
    }
    return `${car.axis}:${car.laneOffset}:${car.lane}:${car.aiDirection}`;
  }

  function vehiclePoint(car) {
    if (regularTraffic.has(car) && car.aiState !== 'WARRANT_PURSUIT') return car.axis === 'x'
      ? { x: car.motionCoord, z: car.laneOffset + car.lane }
      : { x: car.laneOffset + car.lane, z: car.motionCoord };
    return car.group?.position || car;
  }

  function prepareTraffic(cars, elapsed, driven = null) {
    // Pursuit uses free movement in main.js. Its previous lane coordinate must
    // never become a ghost queue leader or retain an old junction reservation.
    trafficCars = cars.filter(car => !car.destroyed && car !== driven && !car.parked && car.aiState !== 'WARRANT_PURSUIT');
    regularTraffic = new Set(trafficCars);
    leaders.clear();
    const lanes = new Map();
    for (const car of trafficCars) {
      const key = normalizeVehicle(car, elapsed);
      if (!lanes.has(key)) lanes.set(key, []);
      lanes.get(key).push(car);
    }
    for (const lane of lanes.values()) {
      lane.sort((a, b) => a.motionCoord * a.aiDirection - b.motionCoord * b.aiDirection);
      if (lane.length < 2) continue;
      for (let i = 0; i < lane.length; i++) {
        const car = lane[i], front = lane[(i + 1) % lane.length];
        leaders.set(car, { car: front, gap: modulo((front.motionCoord - car.motionCoord) * car.aiDirection, loopLength) });
      }
    }
    vehicleGrid = createSpatialGrid(cars.filter(car => !car.destroyed), 22, vehiclePoint);
    for (const [key, reservation] of carReservations) {
      const owner = reservation.owner;
      if (owner.destroyed || owner.parked || owner === driven || !regularTraffic.has(owner) || (owner.motionCoord - reservation.coordinate) * owner.aiDirection > 20 || elapsed - reservation.since > 12) carReservations.delete(key);
    }
    // A car already inside a junction on the first simulation tick must finish
    // crossing even if its light is red. Approaching traffic then waits for it.
    for (const car of trafficCars) {
      const p = vehiclePoint(car);
      for (const signal of signalGrid.near(p.x, p.z, 18)) {
        if (Math.abs(car.laneOffset - signal[car.axis === 'x' ? 'z' : 'x']) > .25 || Math.abs(car.motionCoord - signal[car.axis]) >= 16) continue;
        const key = signalKey(signal);
        if (!carReservations.has(key)) carReservations.set(key, { owner: car, coordinate: signal[car.axis], since: elapsed });
      }
    }
  }

  function nextJunction(car) {
    let best = null;
    for (const signal of signals) {
      const row = car.axis === 'x' ? signal.z : signal.x;
      if (Math.abs(row - car.laneOffset) > .25) continue;
      const coord = car.axis === 'x' ? signal.x : signal.z;
      const ahead = modulo((coord - car.motionCoord) * car.aiDirection, loopLength);
      if (ahead > .1 && (!best || ahead < best.ahead)) best = { signal, coordinate: coord, ahead };
    }
    return best;
  }

  function stepVehicle(car, dt, elapsed) {
    dt = clamp(dt, 0, .25);
    normalizeVehicle(car, elapsed);
    const cruise = car.cruiseSpeed || 15;
    let speed = cruise, maxTravel = Infinity;
    car.aiState = 'CRUISE';
    const leader = leaders.get(car);
    if (leader) {
      const safe = (carLength(car) + carLength(leader.car)) / 2 + 2.2;
      maxTravel = Math.max(0, leader.gap - safe);
      speed = Math.min(speed, Math.max(0, (leader.gap - safe) / .8));
      if (speed < cruise) car.aiState = speed < .3 ? 'QUEUE' : 'FOLLOW_TRAFFIC';
    }
    const position = vehiclePoint(car), crossAxis = car.axis === 'x' ? 'z' : 'x';
    // Driven and parked cars are obstacles too. The hash makes this a local
    // query even in the dense parking districts.
    for (const other of vehicleGrid.near(position.x, position.z, 32)) {
      if (other === car || (regularTraffic.has(other) && other.aiState !== 'WARRANT_PURSUIT')) continue;
      const point = vehiclePoint(other), gap = (point[car.axis] - position[car.axis]) * car.aiDirection;
      if (gap <= 0 || Math.abs(point[crossAxis] - position[crossAxis]) > 2.8) continue;
      const room = Math.max(0, gap - (carLength(car) + carLength(other)) / 2 - 2.2);
      maxTravel = Math.min(maxTravel, room);
      speed = Math.min(speed, room / .8);
      if (speed < cruise) car.aiState = 'YIELD_VEHICLE';
    }
    const junction = nextJunction(car);
    if (junction && junction.ahead < 52) {
      const key = signalKey(junction.signal), reservation = carReservations.get(key);
      const crossingAxes = pedestrianCrossings.get(key);
      const pedConflict = crossingAxes?.has(car.axis === 'x' ? 'z' : 'x');
      const green = signalState(junction.signal, car.axis, elapsed) === 'GREEN';
      const owns = reservation?.owner === car;
      const exitBlocked = (leader && leader.gap < junction.ahead + 25) || vehicleGrid.near(junction.signal.x, junction.signal.z, 38).some(other => {
        if (other === car || regularTraffic.has(other)) return false;
        const p = vehiclePoint(other), downstream = (p[car.axis] - junction.coordinate) * car.aiDirection;
        return downstream >= 0 && downstream < 28 && Math.abs(p[crossAxis] - position[crossAxis]) < 2.8;
      });
      const occupied = vehicleGrid.near(junction.signal.x, junction.signal.z, 18).some(other => {
        if (other === car || (regularTraffic.has(other) && other.axis === car.axis)) return false;
        const p = vehiclePoint(other);
        return Math.abs(p.x - junction.signal.x) < 16 && Math.abs(p.z - junction.signal.z) < 16;
      });
      const conflict = (reservation && !owns) || occupied;
      const within = junction.ahead < 17.8;
      if (!owns && (!green || conflict || pedConflict || exitBlocked)) {
        const room = Math.max(0, junction.ahead - 18);
        maxTravel = Math.min(maxTravel, room);
        speed = Math.min(speed, Math.sqrt(2 * 8.5 * room));
        car.aiState = pedConflict ? 'YIELD_CROSSING' : conflict ? 'YIELD_JUNCTION' : exitBlocked ? 'WAIT_EXIT_SPACE' : 'WAIT_SIGNAL';
      } else if (!reservation && !pedConflict && green && !exitBlocked && junction.ahead <= 20) {
        carReservations.set(key, { owner: car, coordinate: junction.coordinate, since: elapsed });
      } else if (within && green && !conflict) car.aiState = 'CROSS_JUNCTION';
    }
    const accel = speed < car.aiSpeed ? 13.5 : 4.6;
    car.aiSpeed += clamp(speed - car.aiSpeed, -accel * dt, accel * dt);
    let travel = Math.min(maxTravel, Math.max(0, car.aiSpeed) * dt);
    if (!Number.isFinite(travel)) travel = 0;
    if (travel < .01 && car.aiState !== 'CRUISE') counters.trafficStops++;
    if (dt > 0 && travel < car.aiSpeed * dt) car.aiSpeed = travel / dt;
    car.speed = car.aiDirection * car.aiSpeed;
    car.motionCoord = modulo(car.motionCoord + travel * car.aiDirection + loopLength / 2, loopLength) - loopLength / 2;
  }

  function diagnostics() {
    const states = {}, roles = {}, destinations = {};
    for (const agent of activeAgents) {
      const state = agent.activityState || 'STARTING';
      states[state] = (states[state] || 0) + 1;
      roles[agent.activityRole || 'resident'] = (roles[agent.activityRole || 'resident'] || 0) + 1;
      const destination = agent.activityDestination?.purpose;
      if (destination) destinations[destination] = (destinations[destination] || 0) + 1;
    }
    const traffic = {};
    for (const car of trafficCars) traffic[car.aiState] = (traffic[car.aiState] || 0) + 1;
    const pedestrians = activeAgents.filter(agent => distance(agent, lastPlayer) < 70).slice(0, 24).map(agent => ({
      id: agent.activity?.id, x: agent.x, z: agent.z, role: agent.activityRole,
      state: agent.activityState, route: agent.activity?.route?.id || null,
      destination: agent.activityDestination?.name, moving: !!agent.activity?.moving,
      destinationPosition: agent.activityDestination ? { x: agent.activityDestination.x, z: agent.activityDestination.z } : null,
    }));
    return { states, roles, destinations, traffic, routes: routes.map(route => route.id),
      routeVisitors: activeAgents.filter(agent => agent.activity?.route).length,
      activeAgents: activeAgents.length, reservations: carReservations.size, pedestrians, ...counters };
  }
  return { registerRoutes, beginCrowd, stepPedestrian, prepareTraffic, stepVehicle, diagnostics };
}
