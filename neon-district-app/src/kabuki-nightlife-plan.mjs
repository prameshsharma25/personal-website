// Authored in world metres. The two market alleys occupy the reserved Lantern
// Court block; cross passages also serve player collision and pedestrian routes.
export const COURT_PASSAGES = [-234.5, -248.5];
export const COURT_WALL_SEGMENTS = [
  [-268, -250.4],
  [-246.6, -236.4],
  [-232.6, -214],
];

/** @type {Array<[string, string, string, string, number, number, string]>} */
const catalog = [
  [
    'komorebi',
    'KOMOREBI / NIGHT TEA',
    '茶',
    'Roasted hojicha',
    12,
    18,
    '#b8dac4',
  ],
  ['coil', 'COIL / RADIO REPAIR', '修理', 'Receiver repairs', 0, 0, '#9edce4'],
  [
    'paper-moon',
    'PAPER MOON / BOOKS',
    '本',
    'Secondhand stories',
    0,
    0,
    '#dfc0e7',
  ],
  ['miso', 'MISO WINDOW', '味噌', 'Miso soup and rice', 24, 30, '#ffbe8c'],
  [
    'rain-thread',
    'RAIN THREAD / ALTERATIONS',
    '仕立',
    'Coat alterations',
    0,
    0,
    '#a6bacf',
  ],
  ['plum', 'PLUM / PICKLES & RICE', '梅', 'Ume rice parcel', 18, 24, '#efacb3'],
  [
    'tape',
    'AFTERIMAGE / VIDEO',
    '映像',
    'Street cinema archive',
    0,
    0,
    '#c1aff4',
  ],
  [
    'wire',
    'WIRE GARDEN / PARTS',
    '部品',
    'Salvaged components',
    0,
    0,
    '#a6d2c3',
  ],
  ['soba', 'NIGHT OWL / SOBA', '蕎麦', 'Hot mushroom soba', 28, 36, '#e9c990'],
  [
    'shoe',
    'LAST STEP / SHOE REPAIR',
    '靴',
    'Sole repair bench',
    0,
    0,
    '#d4ad93',
  ],
  [
    'flower',
    'MIDNIGHT FLORIST',
    '花',
    'Flowers for the morning',
    0,
    0,
    '#c4d6ae',
  ],
  [
    'rice',
    'ONIGIRI / WINDOW 06',
    '米',
    'Grilled rice balls',
    16,
    22,
    '#ffe2a3',
  ],
  ['lens', 'LENS / USED OPTICS', '光学', 'Used camera lenses', 0, 0, '#a1d5dd'],
  ['print', 'CARBON COPY / PRINT', '印刷', 'Printed letters', 0, 0, '#e6c2ad'],
  [
    'tofu',
    'TOFU / NIGHT KITCHEN',
    '豆腐',
    'Ginger tofu bowl',
    22,
    30,
    '#d5dbbe',
  ],
  [
    'ceramic',
    'CRACKED CUP / CERAMICS',
    '器',
    'Repaired pottery',
    0,
    0,
    '#a9c9d6',
  ],
  [
    'fruit',
    'LATE HARVEST / FRUIT',
    '果物',
    'Seasonal fruit cup',
    14,
    20,
    '#eccd95',
  ],
  [
    'umbrella',
    'LAST RAIN / UMBRELLAS',
    '傘',
    'Umbrellas and spare ribs',
    0,
    0,
    '#ccaecb',
  ],
];

export const NIGHT_MARKETS = catalog.map(
  ([id, name, glyph, offer, price, heal, color], i) => {
    const east = i < 8,
      row = east ? i % 4 : (i - 8) % 5;
    const left = east ? i < 4 : i < 13;
    const x = east ? (left ? -238.5 : -219.5) : left ? -307 : -289;
    const z = [-218, -226, -240, -254, -264][row];
    const face = left ? 1 : -1;
    return {
      id,
      name,
      glyph,
      offer,
      price,
      heal,
      color,
      x,
      z,
      face,
      w: 9,
      d: 6,
      h: 8 + (i % 4) * 2.4,
      frontX: x + face * 6.25,
      frontZ: z,
      lane: east ? 'Rain Alley' : 'Cinder Lane',
      note: price
        ? 'Prepared here, served through the hatch.'
        : [
            'The owner keeps a hand-written ledger. A courier left a radio here years ago; every night it still receives the weather.',
            'Tomorrow’s opening hours are crossed out. Someone has written: until the last train.',
            'A small notice asks you to keep the passage clear. The upstairs residents work the morning shift.',
          ][i % 3],
    };
  }
);

export const NIGHT_VENUES = [
  {
    id: 'ameyu',
    type: 'bathhouse',
    name: 'AMEYU / RAIN BATHS',
    glyph: '湯',
    x: -229,
    z: -280,
    w: 24,
    d: 28,
    h: 12,
    frontX: -229,
    frontZ: -263,
    yaw: Math.PI,
    face: 0,
    color: '#b9e2d9',
    interactionRadius: 2.5,
  },
  {
    id: 'cinder',
    type: 'izakaya',
    name: 'CINDER / IZAKAYA',
    glyph: '酒',
    x: -307,
    z: -280,
    w: 9,
    d: 12,
    h: 14,
    frontX: -300.5,
    frontZ: -280,
    yaw: -Math.PI / 2,
    face: 1,
    color: '#ffb58a',
    interactionRadius: 2.5,
  },
  {
    id: 'blue-hour',
    type: 'nightbar',
    name: 'BLUE HOUR / COUNTER BAR',
    glyph: '夜',
    x: -289,
    z: -280,
    w: 9,
    d: 12,
    h: 17,
    frontX: -295.5,
    frontZ: -280,
    yaw: Math.PI / 2,
    face: -1,
    color: '#9ac6f2',
    interactionRadius: 2.5,
  },
];

export const NIGHT_SERVICES = {
  bathhouse: {
    type: 'bath',
    name: 'AMEYU / RAIN BATHS',
    offer: 'Hot bath & clean towel',
    price: 30,
    heal: 100,
    note: 'Leave your boots by the lockers. Wash before bathing. The water is heated by the district’s recovered steam; upstairs, the night-shift workers are finally asleep.',
  },
  izakaya: {
    name: 'CINDER / IZAKAYA',
    offer: 'Grilled mushroom set',
    price: 32,
    heal: 42,
    note: 'Six stools, an old grill, and a window onto the rain. The cook sets down rice, mushrooms and pickles without asking how your shift went.',
  },
  nightbar: {
    name: 'BLUE HOUR',
    offer: 'Yuzu soda & late supper',
    price: 26,
    heal: 34,
    note: 'The room is barely wider than its counter. A handwritten sign above the bottles reads: the last train is not the end of the night.',
  },
};

export function purchaseNightService(service, { health, credits }) {
  if (!service.price || !service.heal)
    return { health, credits, status: 'browse' };
  if (health >= 100) return { health, credits, status: 'full' };
  if (credits < service.price)
    return { health, credits, status: 'insufficient' };
  return {
    health: Math.min(100, health + service.heal),
    credits: credits - service.price,
    status: 'purchased',
  };
}

const waypoint = (x, z, purpose = 'browse', dwell = 0) => ({
  x,
  z,
  purpose,
  dwell,
});
export const NIGHT_ROUTES = [
  {
    id: 'kabuki-rain-alley',
    name: 'Rain Alley bathhouse walk',
    loop: true,
    varied: true,
    captureRadius: 12,
    waypoints: [
      waypoint(-231, -210, 'arrive'),
      waypoint(-231, -226, 'tea', 7),
      waypoint(-231, -254, 'browse', 6),
      waypoint(-231, -263, 'bathhouse', 9),
      waypoint(-227, -263),
      waypoint(-227, -240, 'food', 8),
      waypoint(-227, -218, 'repair', 6),
      waypoint(-227, -210, 'depart'),
    ],
  },
  {
    id: 'kabuki-cinder-lane',
    name: 'Cinder Lane night market',
    loop: true,
    varied: true,
    captureRadius: 12,
    waypoints: [
      waypoint(-299.5, -210, 'arrive'),
      waypoint(-299.5, -240, 'browse', 8),
      waypoint(-299.5, -264, 'food', 8),
      waypoint(-299.5, -280, 'bar', 9),
      waypoint(-296.5, -280, 'meet', 7),
      waypoint(-296.5, -254, 'food', 6),
      waypoint(-296.5, -226, 'browse', 6),
      waypoint(-296.5, -210, 'depart'),
    ],
  },
];
export const NIGHT_WALKS = [
  ...NIGHT_ROUTES.map((r) => ({
    id: r.id,
    points: [...r.waypoints, r.waypoints[0]],
  })),
  ...COURT_PASSAGES.map((z) => ({
    id: `court-passage-${z}`,
    points: [
      { x: -298, z },
      { x: -229, z },
    ],
  })),
  {
    id: 'bathhouse-approach',
    points: [
      { x: -229, z: -210 },
      { x: -229, z: -263 },
    ],
  },
];

// Reassign 24 existing arterial pedestrians to these walkable alleys; the city
// population and active crowd budgets stay unchanged.
export const NIGHT_CROWD_LANES = [-231, -227, -299.5, -296.5].map((fixed) => ({
  axis: 'z',
  fixed,
  min: fixed > -260 ? -258 : -276,
  max: -218,
  count: 6,
  spread: 0.35,
  authoredMarket: true,
}));
