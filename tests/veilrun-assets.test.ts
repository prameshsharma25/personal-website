import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import test from 'node:test';
const root = resolve('neon-district-app/assets');
const manifest = JSON.parse(
  readFileSync(resolve(root, 'manifest.json'), 'utf8')
);
function glb(file: string) {
  const data = readFileSync(resolve(root, file));
  assert.equal(data.toString('ascii', 0, 4), 'glTF');
  assert.equal(data.readUInt32LE(4), 2);
  assert.equal(data.readUInt32LE(8), data.length);
  const length = data.readUInt32LE(12);
  assert.equal(data.toString('ascii', 16, 20), 'JSON');
  return {
    data,
    json: JSON.parse(data.toString('utf8', 20, 20 + length)),
    binary: 28 + length,
  };
}
function meshStats(asset: any) {
  const { data, json, binary } = glb(asset.file);
  let triangles = 0;
  const hash = createHash('sha256');
  for (const mesh of json.meshes)
    for (const primitive of mesh.primitives) {
      assert.ok(primitive.mode === undefined || primitive.mode === 4);
      const pos = json.accessors[primitive.attributes.POSITION];
      triangles +=
        json.accessors[primitive.indices ?? primitive.attributes.POSITION]
          .count / 3;
      assert.ok(
        pos.min.every(Number.isFinite) && pos.max.every(Number.isFinite)
      );
      const view = json.bufferViews[pos.bufferView],
        offset = binary + (view.byteOffset || 0) + (pos.byteOffset || 0),
        stride = view.byteStride || 12;
      assert.equal(pos.componentType, 5126);
      for (let i = 0; i < pos.count; i++)
        hash.update(
          data.subarray(offset + i * stride, offset + i * stride + 12)
        );
    }
  assert.ok(
    triangles > 0 &&
      triangles <=
        (asset.kind === 'landmark'
          ? 20000
          : asset.kind === 'tree'
            ? 1400
            : asset.lod === 0
              ? 7600
              : asset.lod === 1
                ? 2800
                : 600),
    `Mesh budget ${asset.file}: ${triangles}`
  );
  return { triangles, shape: hash.digest('hex') };
}
test('eight districts each have three geometric variants with decreasing LODs', () => {
  const groups = new Map<string, any[]>();
  const buildings = manifest.assets.filter((a: any) => a.kind === 'building');
  assert.equal(buildings.length, 72);
  const districts = new Map<string, Set<string>>();
  for (const asset of buildings) {
    const key = `${asset.district}:${asset.variant}`;
    groups.set(key, [...(groups.get(key) || []), asset]);
  }
  assert.equal(groups.size, 24);
  for (const assets of groups.values()) {
    const stats = assets
      .map((a) => ({ ...meshStats(a), asset: a }))
      .sort((a, b) => b.triangles - a.triangles);
    assert.equal(stats.length, 3);
    assert.ok(
      stats[0].triangles > stats[1].triangles &&
        stats[1].triangles > stats[2].triangles
    );
    const district = assets[0].district;
    const shapes = districts.get(district) || new Set();
    shapes.add(stats[0].shape);
    districts.set(district, shapes);
  }
  assert.equal(districts.size, 8);
  for (const shapes of districts.values()) assert.equal(shapes.size, 3);
  const landmarks = manifest.assets.filter((a: any) => a.kind === 'landmark');
  assert.ok(landmarks.length >= 3);
  landmarks.forEach(meshStats);
});
test('architecture assets are self-contained, checksum-valid and within the download budget', () => {
  let total = 0;
  for (const asset of manifest.assets) {
    assert.ok(asset.file.startsWith('models/') && !asset.file.includes('..'));
    const { data, json } = glb(asset.file);
    total += data.length;
    assert.equal(asset.bytes, data.length);
    assert.equal(createHash('sha256').update(data).digest('hex'), asset.sha256);
    assert.equal(json.asset.version, '2.0');
    assert.ok((json.buffers || []).every((b: any) => !b.uri));
    assert.ok((json.images || []).every((b: any) => !b.uri));
  }
  assert.ok(total < 16 * 1024 * 1024, `Architecture download ${total}bytes`);
  assert.ok(
    statSync(resolve(root, 'source/veilrun-district-kit.blend')).size > 1000
  );
});

test('nine botanical silhouettes have bounded geometry and decreasing detail levels', () => {
  const trees = manifest.assets.filter((a: any) => a.kind === 'tree');
  assert.equal(trees.length, 27);
  const kinds = [
    'locust',
    'fan-palm',
    'cloud-pine',
    'bonsai',
    'cypress',
    'birch',
    'ginkgo',
    'poplar',
    'cherry',
  ];
  const shapes = new Set<string>();
  for (const species of kinds) {
    const lods = trees
      .filter((a: any) => a.species === species)
      .sort((a: any, b: any) => a.lod - b.lod);
    assert.equal(lods.length, 3);
    const stats = lods.map(meshStats);
    shapes.add(stats[0].shape);
    assert.ok(
      stats[0].triangles > stats[1].triangles &&
        stats[1].triangles > stats[2].triangles,
      species
    );
    assert.ok(
      lods.every((a: any) => a.bounds.min[1] >= -0.08 && a.bounds.max[1] < 10)
    );
    assert.ok(
      Math.abs(lods[0].bounds.max[1] - lods[2].bounds.max[1]) < 0.25,
      species + ' LOD height'
    );
    if (species === 'bonsai') assert.ok(lods[0].bounds.max[1] < 2.5);
    else assert.ok(lods[0].bounds.max[1] > 5);
  }
  assert.equal(shapes.size, 9);
  assert.ok(
    trees.reduce((sum: number, a: any) => sum + a.bytes, 0) < 1.2 * 1024 * 1024
  );
});
