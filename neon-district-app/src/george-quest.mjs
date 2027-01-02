// George is a persistent, non-combat resident. The reward and completion flag
// are committed together by the caller, using the ordinary game save.
export const TATTOO_SHOP = Object.freeze({
  type: 'tattoo',
  name: 'KAGE IREZUMI',
  owner: 'Ren',
  x: -219.5,
  z: -218,
  w: 9,
  d: 6,
  h: 8,
  frontX: -225.75,
  frontZ: -218,
  yaw: Math.PI / 2,
  interactionRadius: 2.5,
});
export const GEORGE_REWARD = 1000;
export const GEORGE_ROUTE = Object.freeze([
  { x: -229, z: -248.5 },
  { x: -229, z: -234.5 },
  { x: -298, z: -234.5 },
  { x: -298, z: -248.5 },
  { x: -229, z: -248.5 },
  { x: -229, z: -218 },
  { x: -229, z: -210 },
  { x: -229, z: -248.5 },
]);
export function normalizeGeorge(raw = {}) {
  if (!raw || typeof raw !== 'object') raw = {};
  const status = ['wandering', 'carrying', 'home'].includes(raw.status)
    ? raw.status
    : 'wandering';
  return { status, metRen: raw.metRen === true || status !== 'wandering' };
}
export function canPickUpGeorge(
  quest,
  cat,
  player,
  { interior = false, vehicle = false, blocked = false } = {}
) {
  return (
    quest.status === 'wandering' &&
    !interior &&
    !vehicle &&
    !blocked &&
    player.y >= 1.5 &&
    player.y < 2.6 &&
    Math.hypot(cat.x - player.x, cat.z - player.z) < 2.3
  );
}
export function pickUpGeorge(quest) {
  if (quest.status !== 'wandering') return false;
  quest.status = 'carrying';
  quest.metRen = true;
  return true;
}
export function returnGeorge(quest, { inShop = false, nearRen = false } = {}) {
  if (quest.status !== 'carrying' || !inShop || !nearRen) return 0;
  quest.status = 'home';
  quest.metRen = true;
  return GEORGE_REWARD;
}
export function recoverGeorge(quest) {
  if (quest.status !== 'carrying') return false;
  quest.status = 'wandering';
  return true;
}
export function georgeGoal(quest) {
  if (quest.status === 'home' || !quest.metRen) return null;
  const carrying = quest.status === 'carrying';
  return {
    source: 'george',
    phase: carrying ? 'BRING GEORGE HOME' : 'FIND GEORGE',
    name: carrying
      ? 'REN / KAGE IREZUMI · $1,000 REWARD'
      : 'SEARCH RAIN ALLEY & LANTERN COURT',
    x: carrying ? TATTOO_SHOP.frontX : GEORGE_ROUTE[0].x,
    z: carrying ? TATTOO_SHOP.frontZ : GEORGE_ROUTE[0].z,
  };
}
export function createGeorgeRoaming() {
  const state = {
    ...GEORGE_ROUTE[0],
    yaw: 0,
    node: 1,
    pause: 1.5,
    moving: false,
    distance: 0,
  };
  function reset() {
    Object.assign(state, GEORGE_ROUTE[0], {
      node: 1,
      pause: 1.5,
      moving: false,
    });
  }
  function step(dt, player, active, blocked = (_x, _z) => false) {
    state.moving = false;
    if (!active || Math.hypot(player.x - state.x, player.z - state.z) > 160)
      return;
    dt = Math.max(0, Math.min(dt, 0.05));
    // He notices an approaching courier and waits to be picked up.
    if (
      Math.hypot(player.x - state.x, player.z - state.z) < 3.3 &&
      player.y < 3
    )
      return;
    if (state.pause > 0) {
      state.pause -= dt;
      return;
    }
    const goal = GEORGE_ROUTE[state.node],
      dx = goal.x - state.x,
      dz = goal.z - state.z;
    const distance = Math.hypot(dx, dz),
      speed = state.node % 3 ? 2.1 : 3.5;
    if (distance < 0.08) {
      state.node = (state.node + 1) % GEORGE_ROUTE.length;
      state.pause = 1.4 + (state.node % 3);
      return;
    }
    const move = Math.min(distance, dt * speed),
      x = state.x + (dx / distance) * move,
      z = state.z + (dz / distance) * move;
    if (blocked(x, z)) {
      state.pause = 0.5;
      return;
    }
    state.x = x;
    state.z = z;
    state.yaw = Math.atan2(dx, dz);
    state.distance += move;
    state.moving = true;
  }
  return { state, reset, step };
}
