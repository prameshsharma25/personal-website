import * as THREE from 'three/webgpu';
import { createKabukiSceneKit } from './kabuki-scene-kit.js';
import {
  NIGHT_MARKETS,
  NIGHT_VENUES,
  NIGHT_ROUTES,
  NIGHT_WALKS,
  COURT_PASSAGES,
} from './kabuki-nightlife-plan.mjs';
import { createCharacterBatch } from './npc-characters.js';
import { characterDesign } from './npc-design.mjs';

export function createKabukiNightlife({ world, collisionBoxes, getChunkRoot }) {
  const root = new THREE.Group();
  root.name = 'kabuki-night-markets';
  root.userData.hookableBuilding = true;
  (getChunkRoot?.(-264, -264) || world).add(root);
  const detail = new THREE.Group();
  detail.name = 'kabuki-market-near-detail';
  root.add(detail);
  const kit = createKabukiSceneKit(root),
    { materials: m, box, drum, roof, sign } = kit;
  const colliders = [];
  function solid(x, z, w, d, h, label, minY = 0) {
    const b = {
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      minY,
      maxY: h,
      label,
      isKabukiNightlife: true,
    };
    collisionBoxes.push(b);
    colliders.push(b);
  }
  const vendors = NIGHT_MARKETS.map((s, i) => ({
    design: characterDesign({
      id: `kabuki-vendor-${s.id}`,
      seed: 72,
      district: 'kabuki',
      uniform: i % 3 ? 'apron' : 'haori',
    }),
    pose: {
      x: s.x + s.face * 3.6,
      y: 0.08,
      z: s.z,
      yaw: (s.face * Math.PI) / 2,
    },
  }));
  const vendorBatch = createCharacterBatch(detail, {
    capacity: vendors.length,
    name: 'kabuki-market-vendors',
    outfits: [...new Set(vendors.map((v) => v.design.outfit))],
    hairStyles: [...new Set(vendors.map((v) => v.design.hair))],
  });

  function tattooBuilding(s) {
    const front=s.x+s.face*s.w/2,yaw=s.face*Math.PI/2;
    const face=(material,u,y,out,w,h,d)=>box(detail,material,front+s.face*out,y,s.z+u,d,h,w);
    solid(s.x,s.z,s.w,s.d,s.h+1.4,s.name);
    box(root,m.ink,s.x,s.h/2,s.z,s.w,s.h,s.d);
    roof(root,s.x,s.h,s.z,s.d+1,2,s.w+1,Math.PI/2);
    for(const u of [-2.85,-1.05,1.05,2.85])face(m.wood,u,2,0.15,.14,4,.2);
    face(m.wood,0,3.95,.25,6,.24,.45);
    face(m.red,0,3.55,.65,2.4,.6,.08);
    // Recessed sliding door, brass pull, lit windows and a worn stone threshold.
    face(m.wood,0,1.6,.18,1.9,3.2,.12);
    face(m.ink,0,1.75,.25,1.62,2.6,.06);
    face(m.cream,.65,1.3,.32,.07,.5,.09);
    face(m.stone,0,.07,.7,2.2,.14,1.1);
    for(const u of [-1.95,1.95]){
      face(m.paper,u,2,.2,1.55,2.35,.07);
      for(const d of [-.45,0,.45])face(m.wood,u+d,2,.28,.045,2.4,.05);
      face(m.wood,u,2,.29,1.55,.06,.05);
    }
    sign(detail,'KAGE IREZUMI','REN · TATTOO STUDIO','影','#e5bd89',front+s.face*.3,5.05,s.z,4.8,1.55,yaw);
    sign(detail,'IREZUMI','WALK IN','影','#e5bd89',front+s.face*.8,5.7,s.z+2.75,1,2.5,0);
    drum(detail,m.paper,front+s.face*.8,2.65,s.z-2.6,.4,.75);
  }
  function marketBuilding(s, i, isBar = false) {
    if(s.id==='kage-irezumi'){tattooBuilding(s);return;}
    const front = s.x + (s.face * s.w) / 2,
      yaw = (s.face * Math.PI) / 2;
    const facade = (material, u, y, out, w, h, d, parent = detail) =>
      box(parent, material, front + s.face * out, y, s.z + u, d, h, w);
    solid(s.x, s.z, s.w, s.d, s.h + 1.4, s.name);
    // Open serving hatch below occupied apartments; the counter is the solid edge.
    box(root, m.wood, s.x, 0.55, s.z, s.w, 1.1, s.d);
    box(
      root,
      i % 3 === 0 ? m.plaster : m.ink,
      s.x,
      (s.h + 3.7) / 2,
      s.z,
      s.w,
      s.h - 3.7,
      s.d
    );
    box(root, m.wood, s.x - s.face * 3.8, 2.4, s.z, 1.4, 3.1, s.d);
    for (const u of [-s.d / 2 + 0.18, s.d / 2 - 0.18])
      facade(m.wood, u, 2.4, 0, 0.32, 3.8, 0.38, root);
    facade(m.wood, 0, 1.05, 0.36, s.d - 0.55, 0.2, 0.9);
    solid(
      front + s.face * 0.36,
      s.z,
      0.9,
      s.d - 0.55,
      1.15,
      `${s.name} counter`
    );
    facade(m.paper, 0, 3.35, -1, s.d - 0.7, 0.12, 0.6);
    roof(root, s.x, s.h, s.z, s.d + 1, 2.5, s.w + 1, Math.PI / 2);
    // Deep eaves, short cloth curtains, and projecting blade signs crowd the lane overhead.
    facade(i % 2 ? m.red : m.cloth, 0, 3.75, 0.7, s.d + 0.3, 0.18, 1.8);
    for (let j = 0; j < 5; j++)
      facade(
        i % 2 ? m.red : m.cloth,
        -s.d * 0.4 + j * s.d * 0.2,
        3.34,
        1.38,
        s.d * 0.18,
        0.72,
        0.05
      );
    // Signs mount ahead of the canopy and balcony slab, on two steel arms.
    for(const u of [-s.d*.3,s.d*.3])facade(m.metal,u,4.85,.85,.1,.12,1.7);
    sign(
      detail,
      s.name,
      isBar
        ? 'E / ENTER · OPEN LATE'
        : s.price
          ? `${s.offer.toUpperCase()} / ${s.price} CR`
          : 'REPAIRS · STORIES · LOCAL TRADE',
      s.glyph,
      s.color,
      front + s.face * 1.75,
      4.85,
      s.z,
      s.d - 0.45,
      2.25,
      yaw
    );
    sign(
      detail,
      s.glyph,
      s.id === 'kage-irezumi' ? 'INK' : isBar ? 'BAR' : 'OPEN',
      s.glyph,
      s.color,
      front + s.face * 2.35,
      6.9,
      s.z - s.d * 0.38,
      1.25,
      3.1,
      0
    );
    for (let level = 6; level < s.h - 1; level += 3) {
      facade(m.wood, 0, level, 0.12, s.d - 0.5, 1.9, 0.16);
      for (const u of [-s.d * 0.23, s.d * 0.23])
        facade(
          i % 3 ? m.paper : m.cyan,
          u,
          level,
          0.23,
          s.d * 0.35,
          1.45,
          0.08
        );
      for (let u = -s.d * 0.4; u < s.d * 0.4; u += 0.46)
        facade(m.wood, u, level, 0.3, 0.05, 1.6, 0.12);
      facade(m.metal, 0, level - 0.95, 0.55, s.d - 0.2, 0.12, 1.2);
      facade(m.metal, 0, level - 0.25, 1.1, s.d - 0.2, 0.07, 0.07);
      for (const u of [-s.d * 0.42, 0, s.d * 0.42])
        facade(m.metal, u, level - 0.6, 1.1, 0.06, 0.8, 0.07);
    }
    // Goods vary by business: dishes, book stacks, plant pots and service bins.
    for (let j = 0; j < 4; j++) {
      const z = s.z - 1.65 + j * 1.1,
        x = front + s.face * 0.3;
      if (s.price) {
        drum(detail, m.cream, x, 1.28, z, 0.38, 0.2);
        drum(detail, m.red, x, 1.4, z, 0.3, 0.05);
      } else if (i % 3 === 0) {
        drum(detail, m.red, x, 1.35, z, 0.4, 0.4);
        box(detail, m.green, x, 1.7, z, 0.5, 0.5, 0.5);
      } else {
        box(detail, i % 2 ? m.cream : m.cyan, x, 1.3, z, 0.45, 0.3, 0.6);
        box(detail, m.wood, x, 1.5, z, 0.46, 0.06, 0.6);
      }
    }
    facade(m.metal, -s.d * 0.35, s.h - 1, 0.65, 1.3, 0.8, 1);
    for (let j = 0; j < 5; j++)
      facade(m.ink, -s.d * 0.35, s.h - 1.3 + j * 0.12, 1.18, 1.15, 0.035, 0.04);
    for (const z of [s.z - s.d * 0.36, s.z + s.d * 0.36]) {
      drum(
        detail,
        i % 2 ? m.paper : m.pink,
        front + s.face * 1,
        2.8,
        z,
        0.52,
        0.85
      );
      drum(detail, m.wood, front + s.face * 1, 3.27, z, 0.55, 0.09);
    }
    if (isBar) {
      // A dark door and lit threshold distinguish enterable bars from market hatches.
      facade(m.ink, 0, 1.45, 0.85, 1.9, 2.9, 0.1);
      facade(m.paper, 0, 0.15, 0.95, 1.9, 0.08, 0.3);
      facade(m.cream, -0.65, 1.25, 0.94, 0.08, 0.5, 0.08);
      sign(
        detail,
        'E / ENTER',
        s.id === 'kage-irezumi' ? 'REN · IREZUMI STUDIO' : 'WALK IN · LATE SUPPER',
        '入口',
        s.color,
        front + s.face * 0.97,
        2.1,
        s.z,
        1.75,
        0.8,
        yaw
      );
    }
  }
  NIGHT_MARKETS.forEach((s, i) => marketBuilding(s, i, s.id === 'kage-irezumi'));
  NIGHT_VENUES.filter((v) => v.type !== 'bathhouse').forEach((s, i) =>
    marketBuilding(s, i + 18, true)
  );
  const bath = NIGHT_VENUES[0];
  solid(bath.x, bath.z, bath.w, bath.d, 12.4, bath.name);
  box(root, m.plaster, -229, 3.5, -280, 24, 7, 28);
  box(root, m.wood, -229, 0.5, -280, 24.2, 1, 28.2);
  box(root, m.wood, -229, 7, -280, 24.5, 0.5, 28.5);
  roof(root, -229, 7.3, -280, 26, 6, 30);
  box(root, m.plaster, -229, 10, -279, 11, 3, 17);
  roof(root, -229, 11.6, -279, 13, 3.5, 19);
  // Timber lattice, an indigo noren, shoe lockers and a warm recessed entrance.
  box(detail, m.ink, -229, 2.2, -265.87, 4.8, 4.4, 0.16);
  for (const x of [-238, -234, -224, -220]) {
    box(detail, m.wood, x, 2.8, -265.75, 2.9, 3.5, 0.2);
    box(detail, m.paper, x, 2.8, -265.6, 2.55, 3.1, 0.08);
    for (let j = 0; j < 6; j++)
      box(detail, m.wood, x - 1.12 + j * 0.44, 2.8, -265.5, 0.07, 3.15, 0.1);
    for (const y of [1.8, 2.8, 3.8])
      box(detail, m.wood, x, y, -265.48, 2.6, 0.08, 0.12);
  }
  for (const x of [-241, -232, -226, -217])
    box(detail, m.red, x, 3.2, -265.6, 0.3, 6.4, 0.45);
  roof(detail, -229, 4.6, -264.9, 8, 1.8, 3.5);
  for (let j = 0; j < 5; j++)
    box(detail, m.cloth, -230.7 + j * 0.85, 3.35, -264.25, 0.8, 1.2, 0.07);
  for(const x of [-231.7,-226.3])box(detail,m.metal,x,6,-264,.12,.12,2.3);
  sign(
    detail,
    'AMEYU / RAIN BATHS',
    'E / ENTER · BATH & TOWEL 30 CR',
    '湯',
    '#c3e6de',
    -229,
    5.9,
    -262.9,
    7.3,
    2.3
  );
  sign(
    detail,
    'SHOES OFF INSIDE',
    'WASH BEFORE BATHING',
    'ゆ',
    '#efd3a4',
    -233,
    1.7,
    -265.35,
    1.55,
    1.7
  );
  for (const x of [-233.4, -224.6]) {
    drum(detail, m.paper, x, 3, -264.3, 0.9, 1.5);
    drum(detail, m.wood, x, 3.8, -264.3, 0.94, 0.12);
  }
  for (const x of [-238, -220]) {
    box(detail, m.metal, x, 7, -278, 0.45, 9, 0.45);
    box(detail, m.metal, x, 11.6, -278, 2, 0.35, 2);
  }

  // Pavers, overhead cables and hanging lantern strings. No collision in the
  // walking envelope; the two cross passages stay open even at ground level.
  for (const [x, endZ] of [
    [-229, -263],
    [-298, -289],
  ]) {
    box(
      root,
      m.stone,
      x,
      0.12,
      (-210 + endZ) / 2,
      10,
      0.035,
      Math.abs(endZ + 210)
    );
    for (const dx of [-4.5, 4.5])
      box(
        detail,
        m.metal,
        x + dx,
        0.15,
        (-210 + endZ) / 2,
        0.18,
        0.025,
        Math.abs(endZ + 210)
      );
    for (const z of [-214, -232, -248, -258]) {
      const points = [
        new THREE.Vector3(x - 5, 6.3, z),
        new THREE.Vector3(x, 5.5, z + 0.3),
        new THREE.Vector3(x + 5, 6.3, z),
      ];
      const curve = new THREE.CatmullRomCurve3(points);
      detail.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 10, 0.035, 4, false),
          m.metal
        )
      );
      for (const dx of [-3, 0, 3]) {
        drum(detail, m.paper, x + dx, 5.2 + Math.abs(dx) * 0.1, z, 0.5, 0.7);
        drum(detail, m.wood, x + dx, 5.6 + Math.abs(dx) * 0.1, z, 0.52, 0.07);
      }
    }
    sign(
      detail,
      x === -229 ? 'RAIN ALLEY' : 'CINDER LANE',
      x === -229
        ? 'AMEYU BATHS · STRAIGHT AHEAD'
        : 'NIGHT MARKET · BARS AT THE END',
      '路',
      '#e4c499',
      x,
      4.5,
      -212.68,
      6.4,
      2
    );
    for (const side of [-1, 1]) {
      box(root, m.wood, x + side * 4.7, 2.6, -213, 0.24, 5.2, 0.24);
      solid(x + side * 4.7, -213, 0.24, 0.24, 5.2, 'Market gateway');
    }
    box(root, m.wood, x, 5.2, -213, 9.8, 0.3, 0.4);
  }
  for (const z of COURT_PASSAGES) {
    box(detail, m.stone, -264, 0.14, z, 69, 0.03, 2.5);
    for (const x of [-282, -246])
      sign(
        detail,
        'MARKETS / BATHS →',
        '← CINDER LANE · RAIN ALLEY →',
        '通',
        '#b6dbd0',
        x,
        2.65,
        z + 1.96,
        3.1,
        0.6
      );
  }
  const renderStats = kit.finish();
  const lights = [
    [-229, 5, -241],
    [-298, 5, -250],
  ].map(([x, y, z]) => {
    const light = new THREE.PointLight(0xffb984, 45, 34, 2);
    light.position.set(x, y, z);
    root.add(light);
    return light;
  });
  let visibleVendors = -1;
  return {
    root,
    entries: NIGHT_VENUES,
    footprints: [...NIGHT_MARKETS, ...NIGHT_VENUES],
    pedestrianRoutes: NIGHT_ROUTES,
    targets: NIGHT_MARKETS.filter(s => s.id !== 'kage-irezumi').map((service) => ({
      kind: 'night-service',
      service,
      label: `${service.name} · ${service.price ? `${service.price}₡` : 'BROWSE'}`,
      position: { x: service.frontX, z: service.frontZ },
      radius: 2.3,
    })),
    update(player, quality = 'BALANCED') {
      const distance = Math.hypot(player.x + 264, player.z + 250),
        near = distance < (quality === 'PERFORMANCE' ? 95 : 165);
      detail.visible = near;
      for (const light of lights)
        light.visible = near && quality !== 'PERFORMANCE';
      const count = near
        ? quality === 'PERFORMANCE'
          ? 8
          : quality === 'BALANCED'
            ? 12
            : 18
        : 0;
      if (count !== visibleVendors) {
        visibleVendors = count;
        vendorBatch.begin();
        for (let i = 0; i < count; i++) {
          const vendor = vendors[Math.floor((i * vendors.length) / count)];
          vendorBatch.write(vendor.design, vendor.pose);
        }
        vendorBatch.end();
      }
    },
    diagnostics: () => ({
      ...renderStats,
      markets: NIGHT_MARKETS.length,
      venues: NIGHT_VENUES.length,
      visibleVendors,
      detailVisible: detail.visible,
      localLights: lights.filter((l) => l.visible).length,
      colliders: colliders.length,
    }),
    fixtures: () => ({
      entries: NIGHT_VENUES,
      markets: NIGHT_MARKETS,
      walks: NIGHT_WALKS,
      pedestrianRoutes: NIGHT_ROUTES,
    }),
  };
}
