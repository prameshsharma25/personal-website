// Metre dimensions match the original Blender pagoda-tier / pagoda-spire kit.
// Render instances, collision proxies, stairs and acceptance routes share this plan.
export const PAGODA_KIT = Object.freeze({
  width: 32,
  depth: 30,
  rise: 14.8,
  taper: 0.88,
  roofTop: 17.6,
  spireHeight: 16,
  roofRings: [
    [0.1, 17.6],
    [0.32, 15.4],
    [0.63, 12.7],
    [0.88, 11.6],
    [1, 12.05],
  ],
});
export const TEMPLE_PRECINCTS = Object.freeze([
  {
    id: 'thousand-eaves',
    name: 'THOUSAND EAVES',
    glyph: '千',
    x: -396,
    z: -396,
    width: 82,
    depth: 72,
    height: 4.8,
    steps: 30,
    stairX: -396,
    shopZ: -350,
  },
  {
    id: 'amber-bell',
    name: 'AMBER BELL COURT',
    glyph: '鐘',
    x: -396,
    z: -264,
    width: 64,
    depth: 52,
    height: 3.2,
    steps: 20,
    stairX: -396,
    shopZ: -220,
  },
  {
    id: 'sky-mirror',
    name: 'SKY MIRROR TERRACE',
    glyph: '空',
    x: -264,
    z: -396,
    width: 70,
    depth: 58,
    height: 4,
    steps: 25,
    stairX: -277,
    shopZ: -350,
    forecourtZ: -340.5,
  },
]);
export const SKY_PAGODAS = Object.freeze([
  {
    id: 'thousand-eaves',
    name: 'Thousand Eaves',
    x: -396,
    z: -396,
    y: 4.8,
    scale: 2.7,
    tiers: 7,
  },
  {
    id: 'amber-bell',
    name: 'Amber Bell',
    x: -396,
    z: -264,
    y: 3.2,
    scale: 2,
    tiers: 5,
  },
  {
    id: 'sky-mirror',
    name: 'Sky Mirror',
    x: -264,
    z: -396,
    y: 4,
    scale: 2.15,
    tiers: 5,
  },
  {
    id: 'lantern-crown',
    name: 'Lantern Crown',
    x: -264,
    z: -302,
    y: 0.16,
    scale: 0.95,
    tiers: 5,
  },
  {
    id: 'west-votive',
    name: 'West Votive',
    x: -435,
    z: -222,
    y: 0.16,
    scale: 0.55,
    tiers: 3,
  },
  {
    id: 'moon-votive',
    name: 'Moon Votive',
    x: -223,
    z: -438,
    y: 0.16,
    scale: 0.55,
    tiers: 3,
  },
]);
export function reservedTempleBlock(x, z) {
  return (
    (x === -264 && z === -264) ||
    TEMPLE_PRECINCTS.some((p) => p.x === x && p.z === z)
  );
}
export function pagodaAssembly(tower) {
  const tiers = [];
  let y = tower.y;
  for (let level = 0; level < tower.tiers; level++) {
    const scale = tower.scale * PAGODA_KIT.taper ** level;
    tiers.push({ x: tower.x, y, z: tower.z, scale, level });
    y += PAGODA_KIT.rise * scale;
  }
  const top = tiers.at(-1),
    crown = {
      x: tower.x,
      y: top.y + PAGODA_KIT.roofTop * top.scale,
      z: tower.z,
      scale: top.scale,
    };
  return {
    tiers,
    crown,
    height: crown.y + PAGODA_KIT.spireHeight * crown.scale,
  };
}
export function templeApproach(p) {
  const front = p.z + p.depth / 2,
    run = 0.4;
  return {
    x: p.stairX,
    front,
    startZ: front + p.steps * run + 0.2,
    endZ: front - 0.8,
    gateZ: Math.min(p.z + 50, front + p.steps * run + 4),
    height: p.height,
  };
}
export function createTempleCollisionPlan() {
  const boxes = [];
  const box = (
    x,
    z,
    w,
    d,
    minY,
    maxY,
    label,
    walkableTop = false,
    extra = {}
  ) => {
    const result = {
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      minY,
      maxY,
      label,
      walkableTop,
      isKabukiSkyline: true,
      ...extra,
    };
    if (walkableTop) result.roofY = maxY;
    boxes.push(result);
    return result;
  };
  // Existing monumental gate beside Sky Mirror: its scaled bases and columns
  // are physical obstacles for the newly inhabited forecourt.
  for (const side of [-1, 1]) {
    const z = -330 + side * 17.2 * 0.86;
    box(-264, z, 3.87, 3.87, 0, 1.38, 'Sky Mirror torii plinth');
    box(-264, z, 2.6, 2.6, 1.38, 19.1, 'Sky Mirror torii pillar');
  }
  for (const p of TEMPLE_PRECINCTS) {
    box(p.x, p.z, p.width, p.depth, 0, p.height, p.name + ' terrace', true);
    const approach = templeApproach(p);
    // The last tread projects slightly so the capsule can rise before touching the broad terrace wall.
    for (let step = 0; step < p.steps; step++)
      box(
        p.stairX,
        approach.front + (p.steps - step - 0.5) * 0.4,
        9,
        step === p.steps - 1 ? 0.85 : 0.405,
        0,
        ((step + 1) * p.height) / p.steps,
        p.name + ' stair',
        true,
        { step: true }
      );
    // Terrace parapets leave the staircase and the inhabited front gallery open.
    for (const side of [-1, 1])
      box(
        p.x + side * (p.width / 2 - 0.25),
        p.z,
        0.5,
        p.depth,
        p.height,
        p.height + 1.12,
        p.name + ' parapet'
      );
    box(
      p.x,
      p.z - p.depth / 2 + 0.25,
      p.width,
      0.5,
      p.height,
      p.height + 1.12,
      p.name + ' rear parapet'
    );
    for (const side of [-1, 1]) {
      const x = p.x + side * 23;
      box(x, p.shopZ, 7.7, 6.8, 0, 5.2, p.name + ' tea / craft house');
      box(x, p.shopZ, 9.5, 8, 5.2, 7.22, p.name + ' shop eaves');
    }
    for (const side of [-1, 1])
      box(
        p.stairX + side * 4.1,
        approach.gateZ,
        0.42,
        0.5,
        0,
        4.7,
        p.name + ' gate post'
      );
    box(p.stairX, approach.gateZ, 10.4, 3.2, 4.34, 5.87, p.name + ' gate roof');
    box(p.stairX, approach.gateZ, 8.8, 0.24, 3.7, 3.9, p.name + ' gate beam');
  }
  for (const tower of SKY_PAGODAS) {
    const { tiers, crown } = pagodaAssembly(tower);
    for (const t of tiers) {
      const s = t.scale,
        label = `${tower.name} / tier ${t.level + 1}`;
      box(
        t.x,
        t.z,
        26 * s,
        24 * s,
        t.y - 0.3 * s,
        t.y,
        label + ' gallery',
        true
      );
      box(t.x, t.z, 19 * s, 17 * s, t.y, t.y + 10.9 * s, label + ' inner hall');
      for (const side of [-1, 1]) {
        box(
          t.x + side * 12.85 * s,
          t.z,
          0.16 * s,
          23.8 * s,
          t.y,
          t.y + 1.12 * s,
          label + ' gallery rail'
        );
        for (const edge of [-1, 1])
          box(
            t.x + edge * 8 * s,
            t.z + side * 11.85 * s,
            9.7 * s,
            0.16 * s,
            t.y,
            t.y + 1.12 * s,
            label + ' entrance rail'
          );
      }
      for (const x of [-11.5, 11.5])
        for (const z of [-10.5, 0, 10.5])
          box(
            t.x + x * s,
            t.z + z * s,
            0.42 * s,
            0.42 * s,
            t.y,
            t.y + 11.5 * s,
            label + ' timber column'
          );
      // Conservative roof bands follow the hipped profile. They never invent a
      // flat landing across a sloped roof, or fill the whole upper gallery.
      for (let i = 1; i < PAGODA_KIT.roofRings.length; i++) {
        const [inner, innerY] = PAGODA_KIT.roofRings[i - 1],
          [outer, outerY] = PAGODA_KIT.roofRings[i];
        const lo = t.y + (Math.min(innerY, outerY) - 0.3) * s,
          hi = t.y + (Math.max(innerY, outerY) + 0.75) * s;
        for (const side of [-1, 1]) {
          box(
            t.x + side * (inner + outer) * 8 * s,
            t.z,
            (outer - inner) * 16 * s,
            outer * 30 * s,
            lo,
            hi,
            label + ' sloped roof'
          );
          box(
            t.x,
            t.z + side * (inner + outer) * 7.5 * s,
            inner * 32 * s,
            (outer - inner) * 15 * s,
            lo,
            hi,
            label + ' sloped roof'
          );
        }
      }
      box(
        t.x,
        t.z,
        3.2 * s,
        3 * s,
        t.y + 17.3 * s,
        t.y + 17.82 * s,
        label + ' ridge cap'
      );
    }
    box(
      crown.x,
      crown.z,
      2.4 * crown.scale,
      2.4 * crown.scale,
      crown.y,
      crown.y + 16 * crown.scale,
      tower.name + ' spire'
    );
  }
  return boxes.filter((b) => b.enabled !== false);
}
