import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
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
  assert.equal(data.toString('ascii', 16, 20), 'JSON');
  const json = JSON.parse(
    data.toString('utf8', 20, 20 + data.readUInt32LE(12))
  );
  return { data, json };
}

test('eight distinct district kits include decreasing geometry at three detail levels', () => {
  const districts = new Map<string, any[]>();
  for (const asset of manifest.assets) {
    const list = districts.get(asset.district) || [];
    list.push(asset);
    districts.set(asset.district, list);
  }
  assert.equal(districts.size, 8);
  assert.equal(manifest.assets.length, 24);
  const silhouettes = new Set<string>();
  for (const assets of districts.values()) {
    const counts = assets
      .map((asset) => {
        const { json } = glb(asset.file);
        let triangles = 0;
        for (const mesh of json.meshes) {
          for (const primitive of mesh.primitives) {
            assert.ok(primitive.mode === undefined || primitive.mode === 4);
            triangles +=
              json.accessors[primitive.indices ?? primitive.attributes.POSITION]
                .count / 3;
            const positions = json.accessors[primitive.attributes.POSITION];
            assert.ok(positions.min.every(Number.isFinite));
            assert.ok(positions.max.every(Number.isFinite));
          }
        }
        assert.ok(
          triangles > 0 && triangles <= 6000,
          `Mesh budget: ${asset.file}`
        );
        return { asset, triangles, json };
      })
      .sort((a, b) => b.triangles - a.triangles);
    assert.ok(counts[0].triangles > counts[1].triangles);
    assert.ok(counts[1].triangles > counts[2].triangles);
    silhouettes.add(JSON.stringify(counts[0].json.accessors));
  }
  assert.equal(silhouettes.size, 8);
});

test('browser architecture assets are self contained and fit the download budget', () => {
  let total = 0;
  for (const asset of manifest.assets) {
    assert.ok(asset.file.startsWith('models/') && !asset.file.includes('..'));
    const { data, json } = glb(asset.file);
    total += data.length;
    assert.equal(asset.bytes, data.length);
    assert.equal(json.asset.version, '2.0');
    assert.ok(
      (json.buffers || []).every((buffer: { uri?: string }) => !buffer.uri)
    );
    assert.ok(
      (json.images || []).every((image: { uri?: string }) => !image.uri)
    );
  }
  assert.ok(total < 8 * 1024 * 1024, `Architecture download is ${total} bytes`);
  assert.ok(
    statSync(resolve(root, 'source/veilrun-district-kit.blend')).size > 1000
  );
});
