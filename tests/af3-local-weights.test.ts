import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAlignment,
  validateWeightFiles,
} from '../public/tools/amyloid-prediction/v1/protocol.mjs';
import {
  loadLocalAf3Weights,
  validateAf3Manifest,
  sha256,
} from '../public/tools/amyloid-prediction/v1/local-af3.mjs';

const expected = {
  tensors: {
    trunk: { shape: [2] },
    diffusion: { shape: [1] },
    confidence: { shape: [1] },
  },
};
function fixture() {
  const manifest = {
    formatVersion: 1,
    model: { name: 'alphafold3' },
    tensors: Object.fromEntries(
      Object.entries(expected.tensors).map(([name, value], i) => [
        name,
        {
          ...value,
          dtype: 'float32',
          byteOffset: i === 0 ? 0 : (i + 1) * 4,
          file: 'weights.bin',
        },
      ])
    ),
  };
  const files = [
    new File([JSON.stringify(manifest)], 'manifest.json'),
    new File([new Float32Array([1, 2, 3, 4])], 'weights.bin'),
  ];
  return { manifest, files };
}
const byteLength = (record: any) =>
  record.shape.reduce((a: number, b: number) => a * b, 1) * 4;

test('MSA normalizer expands unpaired homomer rows and is idempotent for assembly alignments', () => {
  const output = normalizeAlignment(
    '#3\t2\n>query\nACD\n>homolog\nAc-D\n',
    'ACD',
    2
  );
  assert.equal(output, '>row_0\nACDACD\n>row_1\nAc-D---\n>row_2\n---Ac-D\n');
  assert.equal(normalizeAlignment(output, 'ACD', 2), output);
  for (const alignment of [
    'ACD',
    '>q\nAAA',
    '>q\nACD\n>bad\nAC',
    '>q\nACD\n>bad\nA?D',
    '>q\nACD\n>empty',
  ])
    assert.throws(() => normalizeAlignment(alignment, 'ACD', 2));
});

test('AF3 bundle validation rejects another engine, missing tensors, unsafe paths and truncated shards', () => {
  const { manifest, files } = fixture();
  validateWeightFiles(files);
  validateAf3Manifest(manifest, files, expected, byteLength);
  const bad = (patch: any) => ({ ...manifest, ...patch });
  assert.throws(
    () =>
      validateAf3Manifest(
        bad({ model: { name: 'boltz2' } }),
        files,
        expected,
        byteLength
      ),
    /AlphaFold 3/
  );
  assert.throws(
    () =>
      validateAf3Manifest(
        bad({ tensors: { trunk: manifest.tensors.trunk } }),
        files,
        expected,
        byteLength
      ),
    /heads/
  );
  for (const patch of [
    { shape: [3] },
    { file: 'https://example.com/weights.bin' },
    { file: '../weights.bin' },
    { byteOffset: 100 },
    { dtype: 'int8' },
  ])
    assert.throws(() =>
      validateAf3Manifest(
        bad({
          tensors: {
            ...manifest.tensors,
            trunk: { ...manifest.tensors.trunk, ...patch },
          },
        }),
        files,
        expected,
        byteLength
      )
    );
  assert.throws(() => validateWeightFiles([...files, files[1]]), /unique/);
  assert.throws(
    () =>
      validateAf3Manifest(
        manifest,
        [...files, new File(['x'], 'extra.bin')],
        expected,
        byteLength
      ),
    /only/
  );
});

test('local AF3 loader uses only selected blob URLs and records hashes without caching weights', async () => {
  const { manifest, files } = fixture();
  const urls: string[] = [];
  class Store {
    manifest: any;
    constructor(
      _url: URL,
      local: any,
      _progress: any,
      cache: any,
      query: string
    ) {
      assert.equal(cache, undefined);
      assert.equal(query, '');
      this.manifest = local;
    }
    prefetch() {}
  }
  async function decode(store: Store) {
    const url = store.manifest.tensors.trunk.file;
    assert.match(url, /^blob:/);
    urls.push(url);
    const bytes = await (await fetch(url)).arrayBuffer();
    assert.deepEqual([...new Float32Array(bytes)], [1, 2, 3, 4]);
    return {};
  }
  const result = await loadLocalAf3Weights(
    {
      localAf3: {
        HttpTensorStore: Store,
        expectedManifest: () => expected,
        tensorByteLength: byteLength,
        trunkWeights: decode,
        diffusionWeights: decode,
        confidenceWeights: decode,
        atomReference: decode,
        targetFeatureWeights: decode,
      },
    },
    files,
    () => {}
  );
  assert.equal(result.provenance.model, 'alphafold3');
  assert.equal(
    result.provenance.sha256['manifest.json'],
    await sha256(JSON.stringify(manifest))
  );
  assert.equal(result.provenance.sha256['weights.bin'].length, 64);
  assert.equal(urls.length, 5);
  result.dispose();
  await assert.rejects(fetch(urls[0]));
});

test('bundled runtime accepts its complete AF3 manifest and reads selected local shards', async () => {
  const { localAf3, buildTemplate } =
    await import('../public/tools/amyloid-prediction/v1/localfold.mjs');
  const { readFileSync } = await import('node:fs');
  const compiled = await localAf3.expectedManifest();
  const sizes = new Map<string, number>();
  for (const value of Object.values(compiled.tensors) as any[])
    sizes.set(
      value.file,
      Math.max(
        sizes.get(value.file) ?? 0,
        (value.byteOffset ?? 0) + localAf3.tensorByteLength(value)
      )
    );
  validateAf3Manifest(
    compiled,
    [...sizes].map(([name, size]) => ({ name, size })),
    compiled,
    localAf3.tensorByteLength
  );
  const { manifest, files } = fixture();
  const url = URL.createObjectURL(files[1]);
  try {
    const local = {
      ...manifest,
      tensors: Object.fromEntries(
        Object.entries(manifest.tensors).map(([key, value]) => [
          key,
          { ...value, file: url },
        ])
      ),
    };
    const store = new localAf3.HttpTensorStore(
      new URL('https://local.invalid/manifest.json'),
      local
    );
    store.prefetch();
    assert.deepEqual([...(await store.tensor('trunk'))], [1, 2]);
    assert.deepEqual([...(await store.tensor('confidence'))], [4]);
  } finally {
    URL.revokeObjectURL(url);
  }
  const text = readFileSync('public/tools/amyloid-example/2beg.pdb', 'utf8');
  const template = buildTemplate({
    text,
    chain: 'A',
    query: 'LVFFAEDVGSNKGAIIGLMVGGVVIA',
    tokens: 130,
  });
  assert.equal(template.coverage.residues, 26);
  assert.throws(
    () =>
      buildTemplate({
        text,
        chain: 'Z',
        query: 'LVFFAEDVGSNKGAIIGLMVGGVVIA',
        tokens: 130,
      }),
    /no chain Z/
  );
});
