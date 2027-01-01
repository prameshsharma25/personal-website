import assert from 'node:assert/strict';
import test from 'node:test';
import {
  characterDesign,
  outfitFor,
  PORTRAITS,
  OUTFITS,
  HAIR_STYLES,
} from '../neon-district-app/src/npc-design.mjs';

test('character identity survives render selection and does not consume world randomness', () => {
  const options = { id: 'resident-402', seed: 1024, district: 'kabuki' };
  const expected = characterDesign(options),
    random = Math.random;
  Math.random = () => {
    throw new Error('Appearance must not consume simulation RNG');
  };
  try {
    for (let i = 0; i < 100; i++)
      characterDesign({ id: `resident-${i}`, seed: 1024 });
    assert.deepEqual(characterDesign(options), expected);
    assert.notDeepEqual(characterDesign({ ...options, seed: 2048 }), expected);
  } finally {
    Math.random = random;
  }
});

test('occupations have uniforms and Kabuki residents have a mixture of formal and everyday dress', () => {
  for (const [role, outfit] of [
    ['CITY POLICE / PATROL', 'police'],
    ['FEDERAL SECURITY', 'federal'],
    ['CORPORATE BODYGUARD', 'security'],
    ['MED TECH', 'medic'],
    ['COURIER GUILD', 'courier'],
    ['KATANA SMITH', 'apron'],
  ]) {
    for (const district of ['kabuki', 'lower', 'federal', 'central'])
      assert.equal(outfitFor({ role, district }), outfit);
  }
  const dresses = Array.from({ length: 100 }, (_, i) =>
    outfitFor({ id: `resident-${i}`, district: 'kabuki' })
  );
  assert.ok(
    dresses.includes('kimono') &&
      dresses.includes('haori') &&
      dresses.includes('techwear') &&
      dresses.includes('suit')
  );
  assert.ok(
    dresses.filter((d) => d === 'kimono' || d === 'haori').length >= 50
  );
});

test('cast appearance is varied, bounded and independent of occupation', () => {
  assert.equal(PORTRAITS.length, 16);
  assert.equal(HAIR_STYLES.length, 9);
  const clothes = new Set(),
    faces = new Set(),
    skin = new Set();
  for (let i = 0; i < 512; i++) {
    const person = characterDesign({
      id: `resident-${i}`,
      seed: 12,
      district: i % 2 ? 'kabuki' : 'lower',
    });
    assert.ok(
      OUTFITS.includes(person.outfit) && HAIR_STYLES.includes(person.hair)
    );
    assert.ok(
      person.build >= 0.92 &&
        person.build <= 1.04 &&
        person.height >= 0.96 &&
        person.height <= 1.04
    );
    assert.ok(
      person.face.every(
        (n: number) => Number.isFinite(n) && n >= 0.9 && n <= 1.1
      )
    );
    for (const color of [
      person.coat,
      person.skin,
      person.hairColor,
      person.accent,
    ])
      assert.ok(Number.isInteger(color) && color >= 0 && color <= 0xffffff);
    const officer = characterDesign({
      id: person.id,
      seed: 12,
      role: 'CITY POLICE',
    });
    assert.equal(officer.portrait, person.portrait);
    assert.equal(officer.skin, person.skin);
    assert.equal(officer.heritage, person.heritage);
    clothes.add(person.outfit);
    faces.add(person.portrait);
    skin.add(person.skin);
  }
  assert.ok(clothes.size >= 7);
  assert.equal(faces.size, 16);
  assert.equal(skin.size, 16);
  const clients = [
    'Kira',
    'Dr. Imani',
    'Jun',
    'Mara',
    'Rook',
    'Marshal Voss',
    'Aya Kurogane',
  ].map((id) => characterDesign({ id }));
  assert.equal(new Set(clients.map((c) => c.portrait)).size, clients.length);
});
