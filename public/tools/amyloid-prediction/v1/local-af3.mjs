import { validateWeightFiles } from './protocol.mjs';

export async function sha256(value) {
  const bytes =
    typeof value === 'string' ? new TextEncoder().encode(value) : value;
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    (byte) => byte.toString(16).padStart(2, '0')
  ).join('');
}

/** Require the complete, correctly shaped AF3 graph before decoding any shard.
 * Files are selected by the user. Manifest URLs and filesystem paths are never fetched. */
export function validateAf3Manifest(
  manifest,
  files,
  expected,
  tensorByteLength
) {
  if (
    manifest?.formatVersion !== 1 ||
    manifest.model?.name !== 'alphafold3' ||
    !manifest.tensors ||
    Array.isArray(manifest.tensors)
  )
    throw new Error(
      'This is not a complete AlphaFold 3 LocalFold weight bundle.'
    );
  const tensors = Object.entries(manifest.tensors);
  const required = Object.entries(expected.tensors);
  if (tensors.length !== required.length)
    throw new Error(
      'The AF3 bundle must include the trunk, diffusion and confidence heads.'
    );
  const byName = new Map(files.map((file) => [file.name, file]));
  const used = new Set();
  for (const [name, reference] of required) {
    const record = manifest.tensors[name];
    if (
      !record ||
      JSON.stringify(record.shape) !== JSON.stringify(reference.shape)
    )
      throw new Error(`AF3 tensor missing or incompatible: ${name}`);
    if (
      typeof record.file !== 'string' ||
      !/^[\w.-]+\.bin$/.test(record.file) ||
      !byName.has(record.file)
    )
      throw new Error(`Select the AF3 weight shard: ${record.file ?? name}`);
    const offset = record.byteOffset ?? 0;
    const size = tensorByteLength(record);
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isSafeInteger(size) ||
      size < 1 ||
      offset + size > byName.get(record.file).size
    )
      throw new Error(
        `AF3 weight shard is truncated or has invalid offsets: ${record.file}`
      );
    // Only the exporter formats documented for this loader are accepted.
    if (!['float32', 'float16', 'int5'].includes(record.dtype))
      throw new Error(`Unsupported AF3 encoding: ${record.dtype}`);
    if (
      record.dtype === 'int5' &&
      (record.block !== 32 ||
        record.scaleOffset <
          offset +
            Math.ceil(record.shape.reduce((a, b) => a * b, 1) / 32) * 20 ||
        record.zeroOffset !==
          record.scaleOffset +
            Math.ceil(record.shape.reduce((a, b) => a * b, 1) / 32) * 2)
    )
      throw new Error(`Invalid AF3 quantization metadata: ${name}`);
    used.add(record.file);
  }
  if (
    files.some((file) => file.name !== 'manifest.json' && !used.has(file.name))
  )
    throw new Error(
      'Select only manifest.json and the weight shards it references.'
    );
}

export async function loadLocalAf3Weights(runtime, files, onProgress) {
  validateWeightFiles(files);
  const manifestText = await files
    .find((file) => file.name === 'manifest.json')
    .text();
  let manifest;
  try {
    manifest = JSON.parse(manifestText);
  } catch {
    throw new Error('The AF3 manifest.json is not valid JSON.');
  }
  const api = runtime.localAf3;
  validateAf3Manifest(
    manifest,
    files,
    await api.expectedManifest(),
    api.tensorByteLength
  );
  const hashes = { 'manifest.json': await sha256(manifestText) };
  const urls = new Map();
  try {
    // Hash one shard at a time. Weight bytes never enter the run manifest or ZIP.
    for (const file of files.filter((file) => file.name !== 'manifest.json')) {
      hashes[file.name] = await sha256(await file.arrayBuffer());
      urls.set(file.name, URL.createObjectURL(file));
    }
    const local = {
      ...manifest,
      tensors: Object.fromEntries(
        Object.entries(manifest.tensors).map(([name, tensor]) => [
          name,
          { ...tensor, file: urls.get(tensor.file) },
        ])
      ),
    };
    // Direct construction deliberately avoids Cache Storage and remote shard resolution.
    const store = new api.HttpTensorStore(
      new URL('https://local.invalid/manifest.json'),
      local,
      onProgress,
      undefined,
      ''
    );
    store.prefetch();
    const weights = {
      trunk: await api.trunkWeights(store),
      diffusion: await api.diffusionWeights(store),
      confidence: await api.confidenceWeights(store),
      atomReference: await api.atomReference(store),
      targetFeat: await api.targetFeatureWeights(store),
    };
    return {
      weights,
      provenance: {
        model: 'alphafold3',
        source: 'user imported local bundle',
        encodings: [
          ...new Set(
            Object.values(manifest.tensors).map((tensor) => tensor.dtype)
          ),
        ],
        sha256: hashes,
      },
      dispose: () => {
        for (const url of urls.values()) URL.revokeObjectURL(url);
      },
    };
  } catch (error) {
    for (const url of urls.values()) URL.revokeObjectURL(url);
    throw error;
  }
}
