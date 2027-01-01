const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const FLIGHT_LIMITS = Object.freeze({
  acceleration: 10,
  braking: 14,
  maxSpeed: 42,
  turnRate: 0.72,
  climbSpeed: 11,
  verticalAcceleration: 6,
  bank: 0.42,
});
export function createPatrolFlight(index = 0) {
  const side = index % 4,
    points = [
      { x: -462, z: -330 },
      { x: 330, z: -462 },
      { x: 462, z: 330 },
      { x: -330, z: 462 },
    ];
  const p = points[side],
    q = points[(side + 1) % 4];
  return {
    x: p.x,
    y: 112 + index * 8,
    z: p.z,
    heading: Math.atan2(q.z - p.z, q.x - p.x),
    speed: 22 + index * 2,
    vy: 0,
    bank: 0,
    pitch: 0,
    mode: 'PATROL',
    waypoint: (side + 1) % 4,
    points,
    lastSeen: null,
    lostFor: Infinity,
    scan: 0,
    index,
  };
}
/** @type {(x:number, z:number, aheadX:number, aheadZ:number) => number} */
const noRoofClearance = () => 0;

export function stepPatrolFlight(
  flight,
  dt,
  {
    target = null,
    search = null,
    wanted = false,
    clearance = noRoofClearance,
  } = {}
) {
  if (!Number.isFinite(dt) || dt <= 0) return flight;
  // Integrate bounded steps even when traffic updates run below render rate.
  let remaining = Math.min(dt, 0.5);
  while (remaining > 0) {
    const h = Math.min(remaining, 1 / 30);
    remaining -= h;
    flight.scan += h;
    if (target) {
      flight.lastSeen = { ...target };
      flight.lostFor = 0;
    } else flight.lostFor += h;
    let goal = flight.points[flight.waypoint],
      desiredSpeed = 26 + flight.index,
      altitude = 112 + flight.index * 8;
    const contact =
      target ||
      (wanted && flight.lostFor < 9 ? flight.lastSeen || search : null);
    if (contact) {
      const d = Math.hypot(contact.x - flight.x, contact.z - flight.z),
        orbitRadius = 48 + flight.index * 7;
      flight.mode = target ? (d > 100 ? 'INTERCEPT' : 'ORBIT') : 'SEARCH';
      const lead = target ? clamp(d / 34, 0, 1.4) : 0;
      const cx = contact.x + clamp(contact.vx || 0, -30, 30) * lead,
        cz = contact.z + clamp(contact.vz || 0, -30, 30) * lead;
      if (d > 100) {
        goal = { x: cx, z: cz };
        desiredSpeed = 40;
      } else {
        const radial = Math.atan2(flight.z - cz, flight.x - cx);
        goal = {
          x: cx + Math.cos(radial + 0.75) * orbitRadius,
          z: cz + Math.sin(radial + 0.75) * orbitRadius,
        };
        desiredSpeed = 20 + clamp((d - orbitRadius) * 0.1, -3, 7);
      }
      altitude = Math.max(72, (contact.y || 0) + 32) + flight.index * 6;
    } else {
      flight.mode = 'PATROL';
      if (Math.hypot(goal.x - flight.x, goal.z - flight.z) < 65) {
        flight.waypoint = (flight.waypoint + 1) % flight.points.length;
        goal = flight.points[flight.waypoint];
      }
    }
    const error = angle(
      Math.atan2(goal.z - flight.z, goal.x - flight.x) - flight.heading
    );
    const turn = clamp(
      error * 1.35,
      -FLIGHT_LIMITS.turnRate,
      FLIGHT_LIMITS.turnRate
    );
    desiredSpeed *= 1 - Math.min(0.35, Math.abs(error) * 0.12);
    // Look ahead across the hull's path and climb before a roof, rather than
    // steering a point through it. If climbing needs time, brake into a hover.
    const ahead = clamp(flight.speed * 2 + 20, 36, 100);
    const terrain = clearance(
      flight.x,
      flight.z,
      flight.x + Math.cos(flight.heading) * ahead,
      flight.z + Math.sin(flight.heading) * ahead
    );
    altitude = Math.max(altitude, terrain + 10);
    if (terrain + 6 > flight.y) desiredSpeed = 0;
    const acceleration =
      desiredSpeed < flight.speed
        ? FLIGHT_LIMITS.braking
        : FLIGHT_LIMITS.acceleration;
    flight.speed = clamp(
      flight.speed +
        clamp(desiredSpeed - flight.speed, -acceleration * h, acceleration * h),
      0,
      FLIGHT_LIMITS.maxSpeed
    );
    flight.heading = angle(flight.heading + turn * h);
    const desiredVy = clamp(
      (altitude - flight.y) * 0.7,
      -FLIGHT_LIMITS.climbSpeed,
      FLIGHT_LIMITS.climbSpeed
    );
    flight.vy += clamp(
      desiredVy - flight.vy,
      -FLIGHT_LIMITS.verticalAcceleration * h,
      FLIGHT_LIMITS.verticalAcceleration * h
    );
    flight.y += flight.vy * h;
    flight.x += Math.cos(flight.heading) * flight.speed * h;
    flight.z += Math.sin(flight.heading) * flight.speed * h;
    const blend = 1 - Math.exp(-3 * h);
    flight.bank +=
      (clamp(
        (-turn * flight.speed) / 55,
        -FLIGHT_LIMITS.bank,
        FLIGHT_LIMITS.bank
      ) -
        flight.bank) *
      blend;
    flight.pitch +=
      (clamp(Math.atan2(flight.vy, Math.max(12, flight.speed)), -0.3, 0.3) -
        flight.pitch) *
      blend;
  }
  return flight;
}
