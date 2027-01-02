// Geometry, walking rules and the visible departure board share these dimensions.
export const METRO = Object.freeze({
  headway: 48,
  approach: 6,
  openAt: 7.4,
  closeAt: 21.4,
  departAt: 23,
  clearAt: 30,
  floor: -12,
  stairTop: 8,
  stairBottom: -16,
  stepRun: 0.4,
  stepRise: 0.2,
  steps: 60,
  trainZ: -31,
  platformEdge: -27.7,
  doorZ: -28.2,
  doors: Object.freeze([-18, 0, 18]),
});
const smooth = (x) => x * x * (3 - 2 * x);
export function metroServiceAt(time) {
  const phase = ((time % METRO.headway) + METRO.headway) % METRO.headway;
  let state = 'NEXT TRAIN',
    x = -90,
    doors = 0,
    visible = false;
  if (phase < METRO.approach) {
    state = 'ARRIVING';
    visible = true;
    x = -90 * (1 - smooth(phase / METRO.approach));
  } else if (phase < METRO.openAt) {
    state = 'DOORS OPENING';
    x = 0;
    visible = true;
    doors = (phase - METRO.approach) / (METRO.openAt - METRO.approach);
  } else if (phase < METRO.closeAt) {
    state = 'BOARDING';
    x = 0;
    doors = 1;
    visible = true;
  } else if (phase < METRO.departAt) {
    state = 'DOORS CLOSING';
    x = 0;
    visible = true;
    doors = 1 - (phase - METRO.closeAt) / (METRO.departAt - METRO.closeAt);
  } else if (phase < METRO.clearAt) {
    state = 'DEPARTING';
    visible = true;
    x =
      90 * smooth((phase - METRO.departAt) / (METRO.clearAt - METRO.departAt));
  }
  return {
    phase,
    state,
    x,
    doors,
    visible,
    boarding: state === 'BOARDING',
    arrivalSeconds:
      state === 'BOARDING'
        ? 0
        : (METRO.openAt - phase + METRO.headway) % METRO.headway,
    departureSeconds: Math.max(0, METRO.closeAt - phase),
  };
}
export function advanceMetroService(time, dt, doorwayOccupied = false) {
  const next = time + Math.max(0, dt);
  const phase = metroServiceAt(time).phase;
  // Reopen/hold before departure, including a player standing across the threshold.
  if (
    doorwayOccupied &&
    phase >= METRO.openAt &&
    phase < METRO.departAt &&
    phase + dt >= METRO.closeAt - 0.02
  ) {
    return time - phase + METRO.closeAt - 0.02;
  }
  return next;
}
export function metroDoorAt(x, clearance = 1.0) {
  return METRO.doors.find((door) => Math.abs(x - door) <= clearance);
}
export function metroFloorAt(x, z) {
  if (z >= METRO.stairTop) return 0;
  if (z > METRO.stairBottom && Math.abs(x) < 3.4) {
    return (
      -Math.min(
        METRO.steps,
        Math.ceil((METRO.stairTop - z) / METRO.stepRun - 1e-7)
      ) * METRO.stepRise
    );
  }
  return METRO.floor;
}
export function metroCanWalk(x, z, radius = 0.45, service = metroServiceAt(0)) {
  if (z > 27.5 - radius || z < METRO.trainZ - 2.6 + radius) return false;
  if (z >= METRO.stairTop) {
    for (const side of [-1, 1])
      for (const gate of [7, 12]) {
        if (
          Math.abs(x - side * gate) < 0.6 + radius &&
          Math.abs(z - 11) < 1.25 + radius
        )
          return false;
        if (
          Math.abs(x - side * (gate + 1)) < 1 + radius &&
          Math.abs(z - 26) < 0.4 + radius
        )
          return false;
      }
    return Math.abs(x) < 17.8 - radius;
  }
  if (z > METRO.stairBottom) return Math.abs(x) < 3.2 - radius;
  if (z >= METRO.platformEdge + radius) {
    for (const column of [-25, -11, 11, 25])
      if (
        Math.abs(x - column) < 0.275 + radius &&
        Math.abs(z + 17.2) < 0.275 + radius
      )
        return false;
    return Math.abs(x) < 28 - radius;
  }
  if (!service.boarding) return false;
  // Keep the threshold corridor connected to the radius-inset cabin floor.
  if (z > METRO.trainZ + 2.6 - radius)
    return metroDoorAt(x, 1.25 - radius) !== undefined;
  // Solid carriage end walls; each doorway leads into its own walkable car.
  const car = METRO.doors.find((door) => Math.abs(x - door) < 8.35 - radius);
  return (
    car !== undefined && metroCanWalkCar(x - car, z - METRO.trainZ, radius)
  );
}
export function metroCanWalkCar(x, z, radius = 0.45) {
  if (Math.abs(x) > 8.25 - radius || Math.abs(z) > 2.6 - radius) return false;
  return !(Math.abs(x) > 1.7 - radius && Math.abs(z) > 1.72 - radius);
}
export function metroLocalRoute(position, boarding = false) {
  const door = METRO.doors.reduce((a, b) =>
    Math.abs(position.x - a) < Math.abs(position.x - b) ? a : b
  );
  // Route around furniture before joining the central stairs. These authored
  // lanes remain clear at the same .72 m radius used by the player capsule.
  const hallZ =
    position.z <= 9.1 ? 8.5 : Math.min(24.6, Math.max(13.2, position.z));
  const hall =
    Math.abs(position.x) < 2.4
      ? [{ x: 0, z: position.z }]
      : [
          { x: position.x, z: hallZ },
          { x: 0, z: hallZ },
        ];
  const column = [-25, -11, 11, 25].find(
    (x) => Math.abs(position.x - x) < 1.2 && position.z > -18.4
  );
  const aisleX =
    column === undefined
      ? position.x
      : column + Math.sign(position.x - column || 1) * 1.2;
  const platform = [
    ...(column === undefined ? [] : [{ x: aisleX, z: position.z }]),
    { x: aisleX, z: Math.max(-26, Math.min(position.z, -20)) },
  ];
  const carExit = [
    { x: door, z: -30 },
    { x: door, z: -26 },
  ];
  let points;
  if (boarding) {
    points =
      position.z > METRO.stairBottom
        ? [
            ...(position.z >= 8 ? hall : []),
            { x: 0, z: -16.5 },
            { x: 0, z: -26 },
          ]
        : position.z < METRO.doorZ
          ? carExit
          : [...platform, { x: door, z: -26 }];
  } else {
    points =
      position.z <= METRO.stairBottom
        ? [
            ...(position.z < METRO.doorZ ? carExit : platform),
            { x: 0, z: -20 },
            { x: 0, z: -16.5 },
            { x: 0, z: 9 },
            { x: 0, z: 26 },
          ]
        : position.z < 8
          ? [
              { x: 0, z: 9 },
              { x: 0, z: 26 },
            ]
          : [...hall, { x: 0, z: 26 }];
  }
  let from = {
      x: position.x,
      z: position.z,
      y: metroFloorAt(position.x, position.z),
    },
    distance = 0;
  const segments = [];
  for (const p of points) {
    const to = { ...p, y: metroFloorAt(p.x, p.z) };
    const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    if (d > 0.1) {
      segments.push({ from, to, mode: 'walk', distance: d, seconds: d / 7 });
      distance += d;
    }
    from = to;
  }
  return {
    segments,
    distance,
    seconds: distance / 7,
    modes: ['walk'],
    goal: {
      ...from,
      name: boarding ? 'PLATFORM 01 / OPEN TRAIN DOORS' : 'EXIT A / STREET',
    },
  };
}
export function metroTime(seconds) {
  const value = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}
