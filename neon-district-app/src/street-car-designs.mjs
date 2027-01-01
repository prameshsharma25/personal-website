// Local +X is forward. All six bodies fit the existing street collision hull.
export const STREET_CARS = Object.freeze([
  {
    id: 'sable',
    name: 'SABLE K2',
    kind: 'coupe',
    length: 6.4,
    width: 2.88,
    roof: 1.18,
    rear: -1.12,
    front: 0.48,
    paint: 0x9d4941,
    alternate: 0x929d9c,
    maxSpeed: 44,
    acceleration: 29,
    steering: 1.42,
  },
  {
    id: 'mica',
    name: 'MICA 3',
    kind: 'hatch',
    length: 5.3,
    width: 2.56,
    roof: 1.53,
    rear: -1.65,
    front: 0.38,
    paint: 0x6c9585,
    alternate: 0xb6af85,
    maxSpeed: 32,
    acceleration: 23,
    steering: 1.6,
  },
  {
    id: 'regent',
    name: 'REGENT 8',
    kind: 'sedan',
    length: 7.0,
    width: 2.9,
    roof: 1.48,
    rear: -1.62,
    front: 0.72,
    paint: 0x556c82,
    alternate: 0x9a777c,
    maxSpeed: 39,
    acceleration: 24,
    steering: 1.3,
  },
  {
    id: 'morrow',
    name: 'MORROW TC / CITY CAB',
    kind: 'taxi',
    length: 6.4,
    width: 2.8,
    roof: 1.72,
    rear: -2.05,
    front: 0.54,
    paint: 0xc99946,
    alternate: 0xb99751,
    maxSpeed: 34,
    acceleration: 22,
    steering: 1.43,
  },
  {
    id: 'tender',
    name: 'TENDER C6 / NIGHT FREIGHT',
    kind: 'van',
    length: 6.8,
    width: 2.9,
    roof: 2.02,
    rear: -2.85,
    front: 0.67,
    paint: 0x9bafa8,
    alternate: 0x7b8d98,
    maxSpeed: 29,
    acceleration: 18,
    steering: 1.22,
  },
  {
    id: 'forge',
    name: 'FORGE U4',
    kind: 'pickup',
    length: 6.7,
    width: 2.9,
    roof: 1.65,
    rear: -0.42,
    front: 1.02,
    paint: 0xb18056,
    alternate: 0x88916b,
    maxSpeed: 33,
    acceleration: 21,
    steering: 1.29,
  },
]);
export const streetCarDesign = (index) =>
  STREET_CARS[
    ((index % STREET_CARS.length) + STREET_CARS.length) % STREET_CARS.length
  ];
export const MPS_TO_MPH = 3600 / 1609.344;
export function vehicleReadout({
  speed = 0,
  throttle = 0,
  fuel = 100,
  health = 100,
  trip = 0,
  handbrake = false,
} = {}) {
  const mph = Math.abs(Number.isFinite(speed) ? speed : 0) * MPS_TO_MPH;
  return {
    mph: Math.round(mph),
    needle: -130 + Math.min(1, mph / 160) * 260,
    gear:
      speed < -0.15
        ? 'R'
        : speed > 0.15
          ? 'D'
          : handbrake
            ? 'P'
            : throttle < 0
              ? 'R'
              : throttle > 0
                ? 'D'
                : 'N',
    fuel: Math.max(0, Math.min(100, fuel)),
    health: Math.max(0, Math.min(100, health)),
    lowFuel: fuel <= 10,
    damaged: health <= 25,
    miles: Math.max(0, trip) / 1609.344,
  };
}
