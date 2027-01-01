// Authored fictional people. Heritage describes this cast, not a rule assigning
// a face, occupation or behaviour to an ethnicity. Gameplay never reads it.
export const PORTRAITS = Object.freeze(
  [
    {
      id: 'ren',
      heritage: 'Japanese',
      skin: 0xc79775,
      hair: 'crop',
      hairColor: 0x17191e,
      face: [0.95, 1.02, 0.96],
    },
    {
      id: 'emi',
      heritage: 'Japanese',
      skin: 0xd9ae8e,
      hair: 'bob',
      hairColor: 0x24212b,
      face: [0.91, 1.02, 0.96],
    },
    {
      id: 'aiko',
      heritage: 'Japanese',
      skin: 0xb78462,
      hair: 'bun',
      hairColor: 0x151a20,
      face: [1, 0.97, 1],
    },
    {
      id: 'min',
      heritage: 'Korean',
      skin: 0xd0a286,
      hair: 'sidepart',
      hairColor: 0x231e25,
      face: [0.97, 1.04, 0.94],
    },
    {
      id: 'lin',
      heritage: 'Chinese',
      skin: 0xb58b6b,
      hair: 'ponytail',
      hairColor: 0x242026,
      face: [1.02, 0.98, 0.97],
    },
    {
      id: 'dev',
      heritage: 'South Asian',
      skin: 0x885b40,
      hair: 'waves',
      hairColor: 0x211a19,
      face: [0.98, 1.05, 1.04],
    },
    {
      id: 'sana',
      heritage: 'South Asian',
      skin: 0xad7955,
      hair: 'bun',
      hairColor: 0x2b2220,
      face: [0.92, 1.01, 1.01],
    },
    {
      id: 'ama',
      heritage: 'Ghanaian',
      skin: 0x65432f,
      hair: 'coils',
      hairColor: 0x201b19,
      face: [1.04, 0.99, 1.04],
    },
    {
      id: 'marlon',
      heritage: 'Afro-Caribbean',
      skin: 0x81573e,
      hair: 'locs',
      hairColor: 0x29221d,
      face: [0.99, 1.07, 1],
    },
    {
      id: 'luz',
      heritage: 'Afro-Latine',
      skin: 0xa16d4c,
      hair: 'coils',
      hairColor: 0x4b3023,
      face: [0.96, 1.02, 0.98],
    },
    {
      id: 'yara',
      heritage: 'Lebanese',
      skin: 0xbf9672,
      hair: 'waves',
      hairColor: 0x34251e,
      face: [0.94, 1.05, 1.03],
    },
    {
      id: 'leila',
      heritage: 'North African',
      skin: 0xb58a64,
      hair: 'wrap',
      hairColor: 0x637b86,
      face: [1.01, 1, 0.98],
    },
    {
      id: 'noa',
      heritage: 'Mixed heritage',
      skin: 0xc39278,
      hair: 'crop',
      hairColor: 0x754f37,
      face: [1.03, 0.97, 1.02],
    },
    {
      id: 'elena',
      heritage: 'Eastern European',
      skin: 0xe0b99c,
      hair: 'bun',
      hairColor: 0x989b99,
      face: [0.94, 1.06, 0.96],
    },
    {
      id: 'niko',
      heritage: 'Balkan',
      skin: 0xb68c6c,
      hair: 'sidepart',
      hairColor: 0x392b23,
      face: [1.05, 1.02, 1.04],
    },
    {
      id: 'ida',
      heritage: 'Northern European',
      skin: 0xe5bfaa,
      hair: 'bob',
      hairColor: 0xbfa779,
      face: [0.95, 1.01, 0.96],
    },
  ].map((p) => Object.freeze({ ...p, face: Object.freeze(p.face) }))
);

export const OUTFITS = Object.freeze([
  'techwear',
  'raincoat',
  'suit',
  'workwear',
  'courier',
  'medic',
  'apron',
  'kimono',
  'haori',
  'police',
  'federal',
  'security',
]);
export const HAIR_STYLES = Object.freeze([
  ...new Set(PORTRAITS.map((p) => p.hair)),
]);
const palettes = {
  techwear: [0x2d626a, 0x684663, 0x3d4d68, 0x697044, 0x89614a],
  raincoat: [0xa17438, 0x4c6e6f, 0x514953, 0x9d5658],
  suit: [0x303d50, 0x4b494b, 0x4d3b49, 0x48564e],
  workwear: [0x4e6976, 0x92734d, 0x57634c, 0x7b5145],
  courier: [0xc27542, 0x427b7a, 0x966340],
  medic: [0xc8d5ca, 0xafd0cd, 0xbfc7d2],
  apron: [0x88694b, 0x556a62, 0x6a5364],
  kimono: [0x784962, 0x285e69, 0x8d583f, 0x465b7d, 0x68754c, 0xa87e83],
  haori: [0x202c3d, 0x3b303d, 0x283c36, 0x4b4136],
  police: [0x243c59],
  federal: [0x4c565f],
  security: [0x292e37],
};
export function characterHash(value) {
  let h = 2166136261;
  for (const c of String(value)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function outfitFor({
  id = '',
  role = '',
  district = '',
  uniform = '',
  seed = 0,
} = {}) {
  if (OUTFITS.includes(uniform)) return uniform;
  const text = role.toUpperCase();
  if (text.includes('POLICE')) return 'police';
  if (text.includes('FEDERAL') || text.includes('MARSHAL')) return 'federal';
  if (text.includes('BODYGUARD') || text.includes('SECURITY'))
    return 'security';
  if (text.includes('MED') || text.includes('RESEARCHER')) return 'medic';
  if (text.includes('COURIER')) return 'courier';
  if (text.includes('SMITH') || text.includes('SHOPKEEPER')) return 'apron';
  const h = characterHash(`${id}:${seed}:wardrobe`);
  if (district === 'kabuki')
    return ['haori', 'kimono', 'kimono', 'haori', 'suit', 'techwear'][h % 6];
  if (district === 'federal')
    return ['suit', 'suit', 'raincoat', 'techwear'][h % 4];
  if (district === 'lower')
    return ['workwear', 'apron', 'courier', 'raincoat', 'techwear'][h % 5];
  return ['techwear', 'suit', 'raincoat', 'courier', 'workwear', 'techwear'][
    h % 6
  ];
}
const cast = {
  Kira: 'lin',
  'Dr. Imani': 'ama',
  Jun: 'ren',
  Mara: 'luz',
  'Marshal Voss': 'elena',
  Rook: 'dev',
  'Aya Kurogane': 'aiko',
  Aya: 'emi',
};
export function characterDesign(options = {}) {
  const { id = 'resident', seed = 0, portrait: portraitId } = options;
  const h = characterHash(`${id}:${seed}:portrait`);
  const portrait =
    PORTRAITS.find((p) => p.id === (portraitId || cast[id])) ||
    PORTRAITS[h % PORTRAITS.length];
  const outfit = outfitFor(options),
    palette = palettes[outfit];
  const colorIndex = characterHash(`${id}:${seed}:fabric`);
  const uniform = ['police', 'federal', 'security'].includes(outfit);
  return Object.freeze({
    id: String(id),
    portrait: portrait.id,
    heritage: portrait.heritage,
    outfit,
    skin: portrait.skin,
    hair: portrait.hair,
    hairColor: portrait.hairColor,
    coat: palette[colorIndex % palette.length],
    trousers:
      outfit === 'haori'
        ? 0x626872
        : outfit === 'police'
          ? 0x1c2d44
          : outfit === 'workwear'
            ? 0x3d4751
            : 0x30343f,
    accent: uniform
      ? outfit === 'police'
        ? 0xa9cadd
        : outfit === 'federal'
          ? 0xd4bd85
          : 0xc66c60
      : [0xd2aa67, 0x88b9aa, 0xc69aa3, 0xbab5d1][colorIndex % 4],
    face: portrait.face,
    build: 0.92 + ((h >>> 9) % 13) / 100,
    height: 0.96 + ((h >>> 17) % 9) / 100,
    glasses: (h >>> 7) % 7 === 0 && !uniform,
    beard: (h >>> 5) % 9 === 0,
    bag: outfit === 'courier' || (outfit === 'techwear' && (h >>> 4) % 3 === 0),
    gloves: uniform,
  });
}
export function characterDistrict(x, z) {
  return x < -170 && z < -170
    ? 'kabuki'
    : x > 170 && z < -170
      ? 'federal'
      : x < -170 && z > 170
        ? 'lower'
        : 'central';
}
