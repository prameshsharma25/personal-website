import { districtAt } from './districts.mjs';
import { FIRST_SHIFT } from './first-shift.mjs';
import { DISPATCH, FIRST_HANDOVER } from './missions.mjs';
import { TEMPLE_PRECINCTS, templeApproach } from './kabuki-skyline-plan.mjs';

// Destinations use actual doors and public approaches, never building centres.
export function buildCityDirectory({
  entries = [],
  stations = [],
  hatches = [],
  fuel = [],
} = {}) {
  const places = [];
  const add = (id, name, category, point, extra = {}) => {
    const x = point.frontX ?? point.x,
      z = point.frontZ ?? point.z;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    // Two corporate towers share an interior type but have different doors.
    const uniqueId = places.some((place) => place.id === id)
      ? `${id}-${x}-${z}`
      : id;
    places.push({
      id: uniqueId,
      name,
      category,
      x,
      z,
      y: point.y || 0,
      district: districtAt(x, z).name,
      arrival: 'ARRIVED / EXPLORE THE AREA',
      ...extra,
    });
  };
  for (const e of entries)
    add(`door-${e.type}`, e.name, 'Shops & buildings', e, {
      entryType: e.type,
      arrival: 'E / ENTER AT THE MARKED DOOR',
    });
  for (const s of stations)
    add(`metro-${s.id}`, s.name, 'Metro', s, {
      arrival: 'E / ENTER STATION · FOLLOW STAIRS TO PLATFORM',
    });
  for (const h of hatches)
    add(`hideout-${h.id}`, h.name, 'Underground', h, {
      arrival: 'E / CLIMB DOWN TO THE SAFEHOUSES',
    });
  for (const [i, f] of fuel.entries())
    add(`fuel-${i}`, `SYNFUEL / ${f.districtName}`, 'Services', f, {
      arrival: 'E / SERVICE YOUR VEHICLE',
    });
  for (const p of TEMPLE_PRECINCTS)
    add(
      `temple-${p.id}`,
      p.name,
      'Landmarks',
      { x: p.stairX, z: templeApproach(p).gateZ + 2 },
      { arrival: 'ARRIVED / FOLLOW THE SHRINE STAIRS' }
    );
  add('lantern-court', 'LANTERN COURT', 'Landmarks', { x: -264, z: -211 });
  add('media-row', 'MEDIA ROW / CITYWIRE', 'Landmarks', { x: 66, z: 0 });
  add('dispatch', 'COURIER GUILD DISPATCH', 'Services', DISPATCH, {
    arrival: 'E / DISPATCH AND PARCEL PICKUP',
  });
  add('public-clinic', 'PUBLIC CLINIC / MEDIA ROW', 'Services', FIRST_HANDOVER);
  add(
    'night-dispatch',
    'NIGHT DISPATCH / MARA’S ROUTE',
    'Services',
    FIRST_SHIFT.dispatch,
    { arrival: 'E / OPEN THE STORY CONTRACT' }
  );
  add('water-coop', 'MARA / WATER CO-OP', 'Landmarks', FIRST_SHIFT.pickup);
  add(
    'federal-roof',
    'FEDERAL ANNEX / ROOF REGISTRY',
    'Landmarks',
    FIRST_SHIFT.roof,
    { arrival: 'ARRIVED / INEZ’S ROOF REGISTRY' }
  );
  return places.sort((a, b) => a.name.localeCompare(b.name));
}

export function filterDirectory(items, query = '') {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const text = [item.name, item.district, item.category, item.description]
      .join(' ')
      .toLowerCase();
    return terms.every((term) => text.includes(term));
  });
}

export function courierDirectory(contracts, index, status) {
  return contracts
    .map((job, i) => ({
      id: job.id,
      name: job.title,
      category: 'Courier job',
      district: job.destinationName,
      description: job.brief,
      payout: job.payout,
      seconds: job.seconds,
      active: status !== 'idle' && i === index,
      disabled: status !== 'idle' && i !== index,
      action:
        status === 'idle'
          ? 'ACCEPT & ROUTE TO PICKUP'
          : i !== index
            ? 'FINISH YOUR ACTIVE DELIVERY FIRST'
            : status === 'pickup'
              ? 'TRACK PICKUP'
              : 'TRACK DROP-OFF',
    }))
    .sort((a, b) => Number(b.active) - Number(a.active));
}

// Selection must not overwrite a parcel, even if a stale UI event arrives.
export function courierSelection(contracts, id, index, status) {
  const selected = contracts.findIndex((job) => job.id === id);
  if (selected < 0 || (status !== 'idle' && selected !== index)) return null;
  return { index: selected, accept: status === 'idle' };
}
