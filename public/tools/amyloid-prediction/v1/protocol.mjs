export const EXAMPLE = Object.freeze({
  name: 'Aβ42 Fragment · 2BEG Example',
  sequence: 'LVFFAEDVGSNKGAIIGLMVGGVVIA',
  copies: 5,
  source: '/tools/amyloid-example/2beg.pdb',
  description:
    'The sequence and five chains from the existing 2BEG prediction example. No coordinates are used as a template.',
});
export const ENGINE_NAMES = Object.freeze({
  colabfold: 'ColabFold Multimer',
  boltz2: 'Boltz 2',
  'af3-no-templates': 'AF3 Without Templates',
  'af3-templates': 'AF3 With Templates',
  esmfold2: 'ESMFold2 Experimental 600M',
});
// Initial browser release bounds, not biological or universal GPU limits.
export const LIMITS = Object.freeze({
  residues: 256,
  copies: 8,
  samples: 25,
  seed: 2147483647,
});
export const SETTINGS = Object.freeze({
  recycles: 3,
  boltzSteps: 200,
  af3Steps: 200,
  esmfold2Sampler: 'diffusion-15',
  esmfold2TrunkPasses: 4,
  precision: 'int5',
});

export function validateConfig(input) {
  if (!input || typeof input.sequence !== 'string')
    throw new Error('Enter a protein sequence.');
  const lines = input.sequence.trim().split(/\r?\n/);
  const headers = lines.filter((line) => line.trim().startsWith('>'));
  if (headers.length > 1 || (headers.length && !lines[0].startsWith('>')))
    throw new Error('Use one sequence. Set Chain Copies for the assembly.');
  const sequence = lines
    .filter((line) => !line.startsWith('>'))
    .join('')
    .replace(/\s/g, '')
    .toUpperCase();
  if (!/^[ACDEFGHIKLMNPQRSTVWY]{3,}$/.test(sequence))
    throw new Error(
      'Use at least three residues and the 20 standard amino acid letters.'
    );
  for (const [key, min, max] of [
    ['copies', 2, LIMITS.copies],
    ['samples', 1, LIMITS.samples],
    ['seed', 0, LIMITS.seed],
  ]) {
    if (
      !Number.isSafeInteger(input[key]) ||
      input[key] < min ||
      input[key] > max
    )
      throw new Error(
        `${key === 'copies' ? 'Chain Copies' : key === 'samples' ? 'Samples Per Model' : 'Starting Seed'} must be an integer from ${min} to ${max}.`
      );
  }
  if (sequence.length * input.copies > LIMITS.residues)
    throw new Error(
      `This experimental release supports up to ${LIMITS.residues} total residues, including all chain copies.`
    );
  if (input.seed + input.samples - 1 > LIMITS.seed)
    throw new Error('The sample seeds exceed the supported range.');
  if (
    !Array.isArray(input.engines) ||
    !input.engines.length ||
    input.engines.length > Object.keys(ENGINE_NAMES).length ||
    new Set(input.engines).size !== input.engines.length ||
    input.engines.some((engine) => !Object.hasOwn(ENGINE_NAMES, engine))
  )
    throw new Error('Choose a supported prediction model.');
  const colabfoldModels = input.colabfoldModels ?? [1, 2, 3, 4, 5];
  if (
    !Array.isArray(colabfoldModels) ||
    !colabfoldModels.length ||
    new Set(colabfoldModels).size !== colabfoldModels.length ||
    colabfoldModels.some(
      (model) => !Number.isInteger(model) || model < 1 || model > 5
    )
  )
    throw new Error('Choose Multimer v3 checkpoints 1 through 5.');
  const alignment = normalizeAlignment(
    input.alignment ?? '',
    sequence,
    input.copies
  );
  let alignmentSource;
  if (input.alignmentSource !== undefined) {
    const source = input.alignmentSource;
    const rowCount = alignment
      .split('\n')
      .filter((line) => line.startsWith('>')).length;
    if (
      !alignment ||
      !source ||
      source.kind !== 'colabfold-search' ||
      source.service !== 'https://api.colabfold.com' ||
      source.mode !== 'env' ||
      typeof source.searchedAt !== 'string' ||
      !Number.isFinite(Date.parse(source.searchedAt)) ||
      !Number.isInteger(source.uniqueRows) ||
      source.uniqueRows < 1 ||
      source.uniqueRows > 100000 ||
      !Number.isInteger(source.retainedRows) ||
      source.retainedRows < 1 ||
      source.retainedRows > source.uniqueRows ||
      1 + (source.retainedRows - 1) * input.copies !== rowCount
    )
      throw new Error(
        'Generated MSA provenance does not match the alignment. Generate the MSA again.'
      );
    alignmentSource = {
      kind: source.kind,
      service: source.service,
      mode: source.mode,
      searchedAt: source.searchedAt,
      uniqueRows: source.uniqueRows,
      retainedRows: source.retainedRows,
    };
  }
  let template;
  if (input.engines.includes('af3-templates')) {
    template = input.template;
    if (
      !template ||
      typeof template.text !== 'string' ||
      !template.text.trim() ||
      template.text.length > 5 * 1024 * 1024 ||
      typeof template.name !== 'string' ||
      !/^[A-Za-z0-9]{1,8}$/.test(template.chainId ?? '')
    )
      throw new Error(
        'AF3 With Templates requires a PDB or mmCIF template and its chain ID.'
      );
    template = {
      name: template.name.slice(0, 200),
      text: template.text,
      chainId: template.chainId,
    };
  }
  return {
    sequence,
    copies: input.copies,
    samples: input.samples,
    seed: input.seed,
    engines: [...input.engines],
    colabfoldModels: [...colabfoldModels].sort((a, b) => a - b),
    alignment,
    ...(alignmentSource ? { alignmentSource } : {}),
    ...(template ? { template } : {}),
  };
}

/** One total sample budget per engine. ColabFold distributes it over its checkpoints.
 * 25 samples / five checkpoints = five shared seeds per checkpoint. Group by
 * checkpoint so a batch never keeps five decoded models resident at once. */
export function plannedJobs(config) {
  const valid = validateConfig(config);
  return valid.engines.flatMap((engine) => {
    const models = valid.colabfoldModels;
    return Array.from({ length: valid.samples }, (_, index) => {
      const checkpoint =
        engine === 'colabfold' ? models[index % models.length] : null;
      const seed =
        valid.seed + (checkpoint ? Math.floor(index / models.length) : index);
      return {
        engine,
        seed,
        checkpoint,
        id: `${engine}${checkpoint ? `-model-${checkpoint}` : ''}-seed-${String(seed).padStart(4, '0')}`,
      };
    }).sort(
      (a, b) => (a.checkpoint ?? 0) - (b.checkpoint ?? 0) || a.seed - b.seed
    );
  });
}

/** Accept a monomer A3M (including ColabFold's compact homomer format) or an
 * already expanded assembly A3M. Monomer homologs become unpaired chain rows. */
export function normalizeAlignment(text, sequence, copies) {
  if (typeof text !== 'string' || text.length > 5 * 1024 * 1024)
    throw new Error('The A3M alignment must be under 5 MB.');
  if (!text.trim()) return '';
  const rows = [];
  for (const line of text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())) {
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('>')) {
      if (!line.slice(1).trim())
        throw new Error('The A3M has an empty header.');
      rows.push('');
    } else {
      if (!rows.length || !/^[A-Za-z.-]+$/.test(line))
        throw new Error('Invalid A3M sequence row.');
      rows[rows.length - 1] += line.replace(/\./g, '');
    }
  }
  if (!rows.length || rows.length > 4096 || rows.some((row) => !row))
    throw new Error('Use an A3M with 1 to 4,096 nonempty rows.');
  const aligned = (row) => row.replace(/[a-z]/g, '');
  const query = aligned(rows[0]);
  if (query !== sequence && query !== sequence.repeat(copies))
    throw new Error(
      'The first A3M row must match your sequence or the complete assembly.'
    );
  if (
    rows.some(
      (row) =>
        aligned(row).length !== query.length ||
        !/^[ACDEFGHIKLMNPQRSTVWYXBZJUO-]+$/.test(aligned(row))
    )
  )
    throw new Error(
      'A3M rows must have the same aligned length and valid amino acid letters.'
    );
  if (query.length === sequence.length) {
    const expanded = [sequence.repeat(copies)];
    for (const row of rows.slice(1))
      for (let chain = 0; chain < copies; chain++)
        expanded.push(
          '-'.repeat(chain * sequence.length) +
            row +
            '-'.repeat((copies - chain - 1) * sequence.length)
        );
    if (expanded.length > 4096)
      throw new Error('The expanded assembly alignment exceeds 4,096 rows.');
    return expanded.map((row, i) => `>row_${i}\n${row}`).join('\n') + '\n';
  }
  return rows.map((row, i) => `>row_${i}\n${row}`).join('\n') + '\n';
}

export function needsAf3Weights(engines) {
  return engines.some(
    (engine) => engine === 'af3-templates' || engine === 'af3-no-templates'
  );
}

export function validateWeightFiles(files) {
  if (!Array.isArray(files) || !files.length || files.length > 256)
    throw new Error(
      'Select the local AF3 manifest.json and all of its weight shards.'
    );
  const names = new Set();
  let bytes = 0;
  for (const file of files) {
    if (
      !file ||
      typeof file.name !== 'string' ||
      !/^[\w.-]+$/.test(file.name) ||
      file.name === '.' ||
      file.name === '..' ||
      names.has(file.name) ||
      !Number.isSafeInteger(file.size) ||
      file.size < 1 ||
      file.size > 256 * 1024 * 1024
    )
      throw new Error(
        'AF3 weight files must have unique filenames and be no larger than 256 MB each.'
      );
    names.add(file.name);
    bytes += file.size;
  }
  const manifest = files.find((file) => file.name === 'manifest.json');
  if (
    !manifest ||
    manifest.size > 8 * 1024 * 1024 ||
    files.length < 2 ||
    bytes > 2 * 1024 ** 3
  )
    throw new Error(
      'Select manifest.json (under 8 MB) and its shards, up to 2 GB total.'
    );
}

export function adapterProblem(adapter) {
  if (!adapter)
    return 'No compatible WebGPU hardware was found. You can still analyze existing structures.';
  const info = adapter.info ?? {};
  if (
    adapter.isFallbackAdapter ||
    info.isFallbackAdapter ||
    /swiftshader|llvmpipe|software|lavapipe|basic render/i.test(
      `${info.vendor || ''} ${info.architecture || ''} ${info.device || ''} ${info.description || ''}`
    )
  )
    return 'A software GPU was detected. Prediction requires a hardware GPU.';
  if (
    adapter.limits.maxStorageBufferBindingSize < 268435456 ||
    adapter.limits.maxBufferSize < 268435456 ||
    adapter.limits.maxComputeInvocationsPerWorkgroup < 512 ||
    adapter.limits.maxComputeWorkgroupSizeX < 512
  )
    return 'This GPU does not expose the buffer or workgroup limits required by these models.';
  return null;
}

export async function hardwareAdapter(gpu = globalThis.navigator?.gpu) {
  if (!gpu)
    throw new Error(
      'WebGPU is unavailable in this browser. GPU prediction is disabled; structure analysis still works.'
    );
  const adapter = await gpu.requestAdapter({
    powerPreference: 'high-performance',
  });
  const problem = adapterProblem(adapter);
  if (problem) throw new Error(problem);
  return adapter;
}

const residues = Object.fromEntries(
  'ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER THR TRP TYR VAL'
    .split(' ')
    .map((name, index) => [name, 'ARNDCQEGHILKMFPSTWYV'[index]])
);
export function validatePdb(pdb, config) {
  if (typeof pdb !== 'string' || pdb.length > 10 * 1024 * 1024)
    throw new Error('The model returned an invalid PDB.');
  const chains = new Map();
  for (const line of pdb.split('\n')) {
    if (!line.startsWith('ATOM  ')) continue;
    if (
      ![line.slice(30, 38), line.slice(38, 46), line.slice(46, 54)].every(
        (value) => value.trim() && Number.isFinite(Number(value))
      )
    )
      throw new Error('The model returned nonfinite atom coordinates.');
    const chain = line[21],
      key = line.slice(22, 27),
      atom = line.slice(12, 16).trim();
    if (!chains.has(chain)) chains.set(chain, new Map());
    const records = chains.get(chain);
    if (!records.has(key))
      records.set(key, {
        letter: residues[line.slice(17, 20)],
        atoms: new Set(),
      });
    records.get(key).atoms.add(atom);
  }
  if (chains.size !== config.copies)
    throw new Error('The predicted chain count does not match the request.');
  for (const records of chains.values()) {
    if (
      [...records.values()].map((r) => r.letter ?? '?').join('') !==
      config.sequence
    )
      throw new Error('The predicted sequence does not match the request.');
    if (
      [...records.values()].some((r) =>
        ['N', 'CA', 'C', 'O'].some((atom) => !r.atoms.has(atom))
      )
    )
      throw new Error('The model returned an incomplete protein backbone.');
  }
}
