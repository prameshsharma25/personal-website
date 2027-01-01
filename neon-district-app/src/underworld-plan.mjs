export const UNDERWORLD_FLOOR = -18;
export const UNDERWORLD_BOUNDS = 96;
export const UNDERWORLD_SPACES = Object.freeze([
  { id: 'east-west', x: 0, z: 0, w: 176, d: 16 },
  { id: 'north-south', x: 0, z: 0, w: 16, d: 176 },
  { id: 'signal-link', x: 20.5, z: 34, w: 25, d: 12 },
  { id: 'drainage-link', x: -19, z: -34, w: 22, d: 12 },
  { id: 'exchange-link', x: 12.5, z: -58, w: 9, d: 12 },
  {
    id: 'signal',
    name: 'LOW SIGNAL',
    x: 61,
    z: 34,
    w: 56,
    d: 42,
    color: '#d49579',
  },
  {
    id: 'drainage',
    name: 'DRAINAGE SIX',
    x: -57,
    z: -34,
    w: 54,
    d: 40,
    color: '#91b5ac',
  },
  {
    id: 'exchange',
    name: 'DEADBOLT',
    x: 49,
    z: -58,
    w: 64,
    d: 42,
    color: '#d6b772',
  },
]);
export const UNDERWORLD_CONTACTS = Object.freeze([
  {
    id: 'rook',
    name: 'Vesper Rook',
    role: 'LOW SIGNAL / SYNDICATE BOSS',
    x: 77,
    z: 22,
    yaw: Math.PI,
    outfit: 'suit',
    portrait: 'yara',
    seated: true,
    line: '“The city owns the daylight. Down here, it rents from me.”',
  },
  {
    id: 'vale',
    name: 'Iona Vale',
    role: 'DRAINAGE SIX / CREW BOSS',
    x: -72,
    z: -23,
    yaw: 0,
    outfit: 'coat',
    portrait: 'ama',
    seated: true,
    line: '“I charge the smugglers rent. That keeps these beds free. Call it whatever helps you sleep.”',
  },
  {
    id: 'nix',
    name: 'Nix Calder',
    role: 'DEADBOLT / WEAPON BROKER',
    x: 58,
    z: -69,
    yaw: Math.PI,
    outfit: 'techwear',
    portrait: 'dev',
    line: '“Every blade has had an owner. The good ones had several.”',
  },
  {
    id: 'moss',
    name: 'Moss',
    role: 'DRAINAGE SIX / UNLICENSED MEDIC',
    x: -73,
    z: -47,
    yaw: 0,
    outfit: 'medic',
    portrait: 'leila',
    line: '“Sit down before the floor makes the decision. I bill the living.”',
  },
  {
    id: 'tala',
    name: 'Tala Mercer',
    role: 'LOW SIGNAL / BAR KEEPER',
    x: 49,
    z: 49,
    yaw: 0,
    outfit: 'apron',
    portrait: 'luz',
    line: '“Hot broth. Clean cup. Ask for credit and I forget your name.”',
  },
  {
    id: 'bishop',
    name: 'Bishop',
    role: 'LOW SIGNAL / DOOR KEEPER',
    x: 36,
    z: 30,
    yaw: Math.PI / 2,
    outfit: 'coat',
    portrait: 'marlon',
    line: '“Weapons stay sheathed. Rook has a desk in the back. Debts go in; favors come out.”',
  },
  {
    id: 'patch',
    name: 'Patch',
    role: 'DEADBOLT / SALVAGE RUNNER',
    x: 27,
    z: -46,
    yaw: Math.PI / 2,
    outfit: 'workwear',
    portrait: 'ren',
    line: '“Look up at those pipes. Half the city runs through here. None of the city admits we exist.”',
  },
  {
    id: 'domino',
    name: 'Domino',
    role: 'LOW SIGNAL / CARD SHARP',
    x: 65,
    z: 45,
    yaw: Math.PI / 2,
    outfit: 'haori',
    portrait: 'emi',
    seated: true,
    line: '“Rook pays better. Vale remembers longer. That’s the only honest odds you’ll get tonight.”',
  },
]);
export const UNDERWORLD_POINTS = Object.freeze([
  ...UNDERWORLD_CONTACTS.map((c) => ({
    id: c.id,
    x: c.x,
    z:
      c.z +
      (c.id === 'rook'
        ? 6
        : c.id === 'vale'
          ? -6
          : c.id === 'nix'
            ? 4.2
            : c.id === 'tala'
              ? -5
              : c.id === 'moss'
                ? 2.5
                : c.seated
                  ? -3
                  : 0),
    label: `TALK / ${c.name.toUpperCase()}`,
  })),
  { id: 'ledger', x: 43, z: -68, label: 'NIX / SEALED DEBT REGISTER' },
  { id: 'filters', x: 30, z: -69, label: 'COLLECT CLINIC FILTERS' },
  { id: 'coils', x: -76, z: -35, label: 'COURIER LOCKER / SIGNAL COILS' },
  { id: 'locker', x: 79, z: 43, label: 'OPEN YOUR WEAPON LOCKER' },
  { id: 'rest-signal', x: 81, z: 50, label: 'LOW SIGNAL / REST AND HIDE' },
  {
    id: 'rest-drainage',
    x: -45,
    z: -45.5,
    label: 'DRAINAGE SIX / REST AND HIDE',
  },
  { id: 'cache', x: 73, z: -47, label: 'SEARCH ABANDONED LOCKBOX' },
]);
export function underworldZone(p) {
  return UNDERWORLD_SPACES.find(
    (r) =>
      r.name && Math.abs(p.x - r.x) < r.w / 2 && Math.abs(p.z - r.z) < r.d / 2
  );
}
export function underworldGoal(state) {
  if (!state.job) return null;
  const id =
    state.job.stage === 'collect'
      ? state.job.id === 'ledger'
        ? 'ledger'
        : state.job.id === 'filters'
          ? 'filters'
          : 'coils'
      : state.job.recipient;
  const point = UNDERWORLD_POINTS.find((p) => p.id === id);
  return {
    ...point,
    name: point.label,
    phase: state.job.stage === 'collect' ? 'PICKUP' : 'DROP-OFF',
    source: 'underworld',
  };
}
// Tile the union of the rooms/corridors, then create only exposed edges. Every
// crossing and branch is a real opening in both the rendered walls and collision.
export function buildUnderworldShell() {
  const xs = [
    ...new Set(
      UNDERWORLD_SPACES.flatMap((r) => [r.x - r.w / 2, r.x + r.w / 2])
    ),
  ].sort((a, b) => a - b);
  const zs = [
    ...new Set(
      UNDERWORLD_SPACES.flatMap((r) => [r.z - r.d / 2, r.z + r.d / 2])
    ),
  ].sort((a, b) => a - b);
  const inside = (x, z) =>
    UNDERWORLD_SPACES.some(
      (r) => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2
    );
  const floors = [],
    edges = [];
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < zs.length - 1; j++) {
      const x = (xs[i] + xs[i + 1]) / 2,
        z = (zs[j] + zs[j + 1]) / 2,
        w = xs[i + 1] - xs[i],
        d = zs[j + 1] - zs[j];
      if (!inside(x, z)) continue;
      floors.push({ x, z, w, d });
      if (!inside(xs[i] - 0.01, z))
        edges.push({ axis: 'z', p: xs[i], a: zs[j], b: zs[j + 1] });
      if (!inside(xs[i + 1] + 0.01, z))
        edges.push({ axis: 'z', p: xs[i + 1], a: zs[j], b: zs[j + 1] });
      if (!inside(x, zs[j] - 0.01))
        edges.push({ axis: 'x', p: zs[j], a: xs[i], b: xs[i + 1] });
      if (!inside(x, zs[j + 1] + 0.01))
        edges.push({ axis: 'x', p: zs[j + 1], a: xs[i], b: xs[i + 1] });
    }
  edges.sort((a, b) => a.axis.localeCompare(b.axis) || a.p - b.p || a.a - b.a);
  const merged = [];
  for (const e of edges) {
    const last = merged.at(-1);
    if (last && last.axis === e.axis && last.p === e.p && last.b === e.a)
      last.b = e.b;
    else merged.push({ ...e });
  }
  return {
    floors,
    walls: merged.map((e) => ({
      x: e.axis === 'x' ? (e.a + e.b) / 2 : e.p,
      z: e.axis === 'z' ? (e.a + e.b) / 2 : e.p,
      w: e.axis === 'x' ? e.b - e.a : 0.4,
      d: e.axis === 'z' ? e.b - e.a : 0.4,
    })),
  };
}
