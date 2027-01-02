// Persistent underground economy. Transactions validate before changing state.
export const BLADES = Object.freeze({
  mono: {
    name: 'Monofilament',
    price: 700,
    damage: 1,
    effort: 1,
    color: 0xc0cbd1,
    grip: 0x24232b,
    description: 'Balanced damage and guard effort. Aya’s licensed blade.',
  },
  streetsteel: {
    name: 'Streetsteel',
    price: 420,
    damage: 0.9,
    effort: 0.8,
    color: 0xbaa28c,
    grip: 0x785346,
    description:
      'A rebuilt rail-steel katana. 10% less damage; cuts consume 20% less posture.',
  },
  redline: {
    name: 'Redline',
    price: 900,
    damage: 1.22,
    effort: 1.3,
    color: 0xe5a0a5,
    grip: 0x793143,
    description:
      'A heavy ceramic-spine katana. 22% more damage; cuts consume 30% more posture.',
  },
  ghost: {
    name: 'Ghostwire',
    price: 880,
    damage: 1.05,
    effort: 0.7,
    color: 0xa3e7d9,
    grip: 0x315965,
    trust: 2,
    description:
      'A counterbalanced courier blade. 5% more damage; cuts consume 30% less posture. Requires 2 trust with either underground faction.',
  },
});
export const UNDERWORLD_JOBS = Object.freeze({
  ledger: {
    title: 'A DEBT IN AMBER',
    client: 'rook',
    pickup: 'ledger',
    recipient: 'rook',
    reward: 480,
    description:
      'Vesper Rook wants the paper debt register held at Deadbolt Exchange. Nix says the names belong to families in Drainage Six. Collect it, then decide who gets the original.',
  },
  filters: {
    title: 'FILTERS FOR THE NIGHT SHIFT',
    client: 'vale',
    pickup: 'filters',
    recipient: 'vale',
    reward: 160,
    description:
      'Iona Vale’s clinic has clean water and dirty filters. Nix has set aside a sealed replacement box at Deadbolt. Bring it back to Drainage Six.',
  },
  coils: {
    title: 'NO QUESTIONS AFTER MIDNIGHT',
    client: 'rook',
    pickup: 'coils',
    recipient: 'rook',
    reward: 220,
    description:
      'A runner left three signal coils in the Drainage Six courier locker. Rook needs them delivered to his Low Signal office. The package is sealed; the neighbors are watching.',
  },
});
const integer = (value, max, fallback = 0) =>
  Number.isFinite(value)
    ? Math.max(0, Math.min(max, Math.floor(value)))
    : fallback;
export function normalizeUnderworld(raw = {}, legacyBlade = false) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) raw = {};
  const owned = Object.keys(BLADES).filter(
    (id) => Array.isArray(raw.owned) && raw.owned.includes(id)
  );
  if (legacyBlade && !owned.length) owned.push('mono');
  const choice = ['rook', 'vale'].includes(raw.ledgerChoice)
    ? raw.ledgerChoice
    : '';
  const candidate =
    raw.job &&
    Object.hasOwn(UNDERWORLD_JOBS, raw.job.id) &&
    !(raw.job.id === 'ledger' && choice)
      ? raw.job
      : null;
  return {
    owned,
    equipped: owned.includes(raw.equipped) ? raw.equipped : owned[0] || 'mono',
    syndicate: integer(raw.syndicate, 100),
    shelter: integer(raw.shelter, 100),
    ledgerChoice: choice,
    completed: integer(raw.completed, 999999),
    cacheTaken: raw.cacheTaken === true,
    armourOwned: raw.armourOwned === true,
    armour: raw.armourOwned === true ? integer(raw.armour, 60) : 0,
    job: candidate
      ? {
          id: candidate.id,
          stage: candidate.stage === 'deliver' ? 'deliver' : 'collect',
          recipient:
            candidate.id === 'ledger' && candidate.recipient === 'vale'
              ? 'vale'
              : UNDERWORLD_JOBS[candidate.id].recipient,
        }
      : null,
    rest: {
      signal: integer(raw.rest?.signal, 90),
      drainage: integer(raw.rest?.drainage, 90),
    },
    cooldown: {
      rook: integer(raw.cooldown?.rook, 90),
      vale: integer(raw.cooldown?.vale, 90),
    },
  };
}
export const equippedBlade = (state) => BLADES[state.equipped] || BLADES.mono;
export const bladeUnlocked = (state, id) =>
  !!BLADES[id] &&
  Math.max(state.syndicate, state.shelter) >= (BLADES[id].trust || 0);
export function bladePrice(state, id) {
  if (!BLADES[id]) return Infinity;
  return Math.round(BLADES[id].price * (state.syndicate >= 2 ? 0.9 : 1));
}
export function buyBlade(state, id, credits) {
  if (!BLADES[id])
    return { ok: false, credits, message: 'That blade is not stocked.' };
  if (state.owned.includes(id))
    return {
      ok: false,
      credits,
      message: 'Already owned. Choose it from your weapon locker.',
    };
  if (!bladeUnlocked(state, id))
    return {
      ok: false,
      credits,
      message: 'Earn 2 trust with Low Signal or Drainage Six first.',
    };
  const price = bladePrice(state, id);
  if (!Number.isFinite(credits) || credits < price)
    return {
      ok: false,
      credits,
      message: `INSUFFICIENT CREDITS / ${price}₡ REQUIRED`,
    };
  state.owned.push(id);
  state.equipped = id;
  return {
    ok: true,
    credits: credits - price,
    message: `${BLADES[id].name.toUpperCase()} ACQUIRED · SLOT 3 · -${price}₡`,
  };
}
export function equipBlade(state, id) {
  if (!state.owned.includes(id) || !BLADES[id]) return false;
  state.equipped = id;
  return true;
}
export function buyUnderworldService(state, service, credits, health = 100) {
  let price, message;
  if (service === 'armour') {
    if (state.armour >= 60)
      return {
        ok: false,
        credits,
        health,
        message: 'Your armour is already intact.',
      };
    price = state.armourOwned ? 60 : 260;
    if (state.shelter >= 2) price = Math.round(price * 0.75);
    message = 'LINED COURIER VEST / 60 ARMOUR';
  } else if (service === 'clinic' || service === 'drink') {
    if (health >= 100)
      return {
        ok: false,
        credits,
        health,
        message: 'You are already healthy. Keep your credits.',
      };
    price = service === 'clinic' ? 35 : 18;
    message =
      service === 'clinic' ? 'MOSS PATCHES YOU UP' : 'TALA / HOT BROTH, NO TAB';
  } else return { ok: false, credits, health, message: 'Service unavailable.' };
  if (!Number.isFinite(credits) || credits < price)
    return {
      ok: false,
      credits,
      health,
      message: `INSUFFICIENT CREDITS / ${price}₡ REQUIRED`,
    };
  if (service === 'armour') {
    state.armourOwned = true;
    state.armour = 60;
  } else health = Math.min(100, health + (service === 'clinic' ? 100 : 25));
  return {
    ok: true,
    credits: credits - price,
    health,
    message: `${message} · -${price}₡`,
  };
}
export function absorbUnderworldDamage(state, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const absorbed = Math.min(state.armour, amount * 0.25);
  state.armour -= absorbed;
  return amount - absorbed;
}
export function beginUnderworldJob(state, id) {
  const job = UNDERWORLD_JOBS[id];
  if (
    !job ||
    state.job ||
    state.cooldown[job.client] > 0 ||
    (id === 'ledger' && state.ledgerChoice)
  )
    return false;
  state.job = { id, stage: 'collect', recipient: job.recipient };
  return true;
}
export function collectUnderworldJob(state, pickup) {
  if (
    !state.job ||
    state.job.stage !== 'collect' ||
    UNDERWORLD_JOBS[state.job.id].pickup !== pickup
  )
    return false;
  state.job.stage = 'deliver';
  return true;
}
export function chooseLedgerRecipient(state, recipient) {
  if (
    state.job?.id !== 'ledger' ||
    state.job.stage !== 'deliver' ||
    !['rook', 'vale'].includes(recipient)
  )
    return false;
  state.job.recipient = recipient;
  return true;
}
export function finishUnderworldJob(state, contact) {
  const active = state.job;
  if (!active || active.stage !== 'deliver' || active.recipient !== contact)
    return null;
  const job = UNDERWORLD_JOBS[active.id],
    ledger = active.id === 'ledger';
  const credits = ledger && contact === 'vale' ? 320 : job.reward;
  const faction = contact === 'rook' ? 'syndicate' : 'shelter';
  state[faction] = Math.min(100, state[faction] + (ledger ? 2 : 1));
  if (ledger) state.ledgerChoice = contact;
  state.completed = Math.min(999999, state.completed + 1);
  state.cooldown[job.client] = 60;
  state.job = null;
  return { credits, faction, title: job.title, ledger, contact };
}
export function claimUnderworldCache(state) {
  if (state.cacheTaken) return 0;
  state.cacheTaken = true;
  return 85;
}
export function restUnderworld(state, room, health) {
  if (!Object.hasOwn(state.rest, room) || state.rest[room] > 0 || health >= 100)
    return { health, recovered: 0 };
  const restored = Math.min(100, health + 18);
  state.rest[room] = 90;
  return { health: restored, recovered: restored - health };
}
export function tickUnderworld(state, dt) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  for (const group of [state.rest, state.cooldown])
    for (const key of Object.keys(group))
      group[key] = Math.max(0, group[key] - dt);
}
