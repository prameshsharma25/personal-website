const aminoAcids = 'ARNDCQEGHILKMFPSTWYV';
const rows = [
  [4, -1, -2, -2, 0, -1, -1, 0, -2, -1, -1, -1, -1, -2, -1, 1, 0, -3, -2, 0],
  [-1, 5, 0, -2, -3, 1, 0, -2, 0, -3, -2, 2, -1, -3, -2, -1, -1, -3, -2, -3],
  [-2, 0, 6, 1, -3, 0, 0, 0, 1, -3, -3, 0, -2, -3, -2, 1, 0, -4, -2, -3],
  [-2, -2, 1, 6, -3, 0, 2, -1, -1, -3, -4, -1, -3, -3, -1, 0, -1, -4, -3, -3],
  [
    0, -3, -3, -3, 9, -3, -4, -3, -3, -1, -1, -3, -1, -2, -3, -1, -1, -2, -2,
    -1,
  ],
  [-1, 1, 0, 0, -3, 5, 2, -2, 0, -3, -2, 1, 0, -3, -1, 0, -1, -2, -1, -2],
  [-1, 0, 0, 2, -4, 2, 5, -2, 0, -3, -3, 1, -2, -3, -1, 0, -1, -3, -2, -2],
  [0, -2, 0, -1, -3, -2, -2, 6, -2, -4, -4, -2, -3, -3, -2, 0, -2, -2, -3, -3],
  [-2, 0, 1, -1, -3, 0, 0, -2, 8, -3, -3, -1, -2, -1, -2, -1, -2, -2, 2, -3],
  [-1, -3, -3, -3, -1, -3, -3, -4, -3, 4, 2, -3, 1, 0, -3, -2, -1, -3, -1, 3],
  [-1, -2, -3, -4, -1, -2, -3, -4, -3, 2, 4, -2, 2, 0, -3, -2, -1, -2, -1, 1],
  [-1, 2, 0, -1, -3, 1, 1, -2, -1, -3, -2, 5, -1, -3, -1, 0, -1, -3, -2, -2],
  [-1, -1, -2, -3, -1, 0, -2, -3, -2, 1, 2, -1, 5, 0, -2, -1, -1, -1, -1, 1],
  [-2, -3, -3, -3, -2, -3, -3, -3, -1, 0, 0, -3, 0, 6, -4, -2, -2, 1, 3, -1],
  [
    -1, -2, -2, -1, -3, -1, -1, -2, -2, -3, -3, -1, -2, -4, 7, -1, -1, -4, -3,
    -2,
  ],
  [1, -1, 1, 0, -1, 0, 0, 0, -1, -2, -2, 0, -1, -2, -1, 4, 1, -3, -2, -2],
  [0, -1, 0, -1, -1, -1, -1, -2, -2, -1, -1, -1, -1, -2, -1, 1, 5, -2, -2, 0],
  [
    -3, -3, -4, -4, -2, -2, -3, -2, -2, -3, -2, -3, -1, 1, -4, -3, -2, 11, 2,
    -3,
  ],
  [-2, -2, -2, -3, -2, -1, -2, -3, 2, -1, -1, -2, -1, 3, -3, -2, -2, 2, 7, -1],
  [0, -3, -3, -3, -1, -2, -2, -3, -3, 3, 1, -2, 1, -1, -2, -2, 0, -3, -1, 4],
] as const;

const residueIndex = new Map(
  [...aminoAcids].map((residue, index) => [residue, index])
);
const score = (a: string, b: string) => {
  if (a === 'X' || b === 'X') return a === b ? 1 : 0;
  const row = residueIndex.get(a);
  const column = residueIndex.get(b);
  return row === undefined || column === undefined ? 0 : rows[row][column];
};

export function proteinSubstitutionScore(a: string, b: string) {
  return score(a, b);
}

const maxSequenceLength = 1200;
const gapOpen = -10;
const gapExtend = -1;
const unreachable = -1e9;

export function normalizeProteinSequence(input: string, label: string) {
  if (typeof input !== 'string' || input.length > 20000)
    throw new Error(
      `${label} is too large to read. Paste one sequence up to ${maxSequenceLength} residues.`
    );
  const lines = input.trim().split(/\r?\n/);
  const headers = lines.filter((line) => line.trim().startsWith('>'));
  if (headers.length > 1)
    throw new Error(
      `${label} has more than one FASTA record. Paste one protein sequence in each box.`
    );
  const sequence = lines
    .filter((line) => !line.trim().startsWith('>'))
    .join('')
    .replace(/[\s\d.-]/g, '')
    .toUpperCase();
  if (!sequence) throw new Error(`Add a protein sequence for ${label}.`);
  if (!/^[ACDEFGHIKLMNPQRSTVWYX]+$/.test(sequence))
    throw new Error(
      `${label} contains a character outside the 20 standard amino acids or X.`
    );
  if (sequence.length < 2)
    throw new Error(`${label} needs at least 2 amino acids to compare.`);
  if (sequence.length > maxSequenceLength)
    throw new Error(
      `${label} is ${sequence.length} residues long. The current limit is ${maxSequenceLength}.`
    );
  return sequence;
}

export type ProteinAlignment = {
  first: string;
  second: string;
  score: number;
  identities: number;
  similar: number;
  gaps: number;
  gapRuns: number;
  columns: number;
  firstCoverage: number;
  secondCoverage: number;
};

export function alignProteinSequences(
  first: string,
  second: string
): ProteinAlignment {
  const n = first.length;
  const m = second.length;
  if (n > maxSequenceLength || m > maxSequenceLength)
    throw new Error(
      `Each sequence must be ${maxSequenceLength} residues or shorter.`
    );
  const width = m + 1;
  const cells = (n + 1) * width;
  const match = new Float32Array(cells).fill(unreachable);
  const gapSecond = new Float32Array(cells).fill(unreachable);
  const gapFirst = new Float32Array(cells).fill(unreachable);
  const traceMatch = new Uint8Array(cells);
  const traceGapSecond = new Uint8Array(cells);
  const traceGapFirst = new Uint8Array(cells);
  match[0] = 0;

  for (let i = 1; i <= n; i++) {
    const cell = i * width;
    gapSecond[cell] = gapOpen + (i - 1) * gapExtend;
    traceGapSecond[cell] = i === 1 ? 0 : 1;
  }
  for (let j = 1; j <= m; j++) {
    gapFirst[j] = gapOpen + (j - 1) * gapExtend;
    traceGapFirst[j] = j === 1 ? 0 : 2;
  }

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cell = i * width + j;
      const diagonal = cell - width - 1;
      const fromMatch = match[diagonal];
      const fromGapSecond = gapSecond[diagonal];
      const fromGapFirst = gapFirst[diagonal];
      let previous = fromMatch;
      let previousState = 0;
      if (fromGapSecond > previous) {
        previous = fromGapSecond;
        previousState = 1;
      }
      if (fromGapFirst > previous) {
        previous = fromGapFirst;
        previousState = 2;
      }
      match[cell] = previous + score(first[i - 1], second[j - 1]);
      traceMatch[cell] = previousState;

      const above = cell - width;
      const openSecond = match[above] + gapOpen;
      const extendSecond = gapSecond[above] + gapExtend;
      if (openSecond >= extendSecond) {
        gapSecond[cell] = openSecond;
        traceGapSecond[cell] = 0;
      } else {
        gapSecond[cell] = extendSecond;
        traceGapSecond[cell] = 1;
      }

      const left = cell - 1;
      const openFirst = match[left] + gapOpen;
      const extendFirst = gapFirst[left] + gapExtend;
      if (openFirst >= extendFirst) {
        gapFirst[cell] = openFirst;
        traceGapFirst[cell] = 0;
      } else {
        gapFirst[cell] = extendFirst;
        traceGapFirst[cell] = 2;
      }
    }
  }

  let i = n;
  let j = m;
  const last = i * width + j;
  let state = 0;
  let bestScore = match[last];
  if (gapSecond[last] > bestScore) {
    bestScore = gapSecond[last];
    state = 1;
  }
  if (gapFirst[last] > bestScore) {
    bestScore = gapFirst[last];
    state = 2;
  }

  const alignedFirst: string[] = [];
  const alignedSecond: string[] = [];
  while (i > 0 || j > 0) {
    const cell = i * width + j;
    if (state === 0 && i > 0 && j > 0) {
      const previous = traceMatch[cell];
      alignedFirst.push(first[--i]);
      alignedSecond.push(second[--j]);
      state = previous;
    } else if (state === 1 && i > 0) {
      const previous = traceGapSecond[cell];
      alignedFirst.push(first[--i]);
      alignedSecond.push('-');
      state = previous;
    } else if (j > 0) {
      const previous = traceGapFirst[cell];
      alignedFirst.push('-');
      alignedSecond.push(second[--j]);
      state = previous;
    } else {
      const previous = traceGapSecond[cell];
      alignedFirst.push(first[--i]);
      alignedSecond.push('-');
      state = previous;
    }
  }
  alignedFirst.reverse();
  alignedSecond.reverse();

  let identities = 0;
  let similar = 0;
  let gaps = 0;
  let gapRuns = 0;
  let inGap = false;
  let firstAligned = 0;
  let secondAligned = 0;
  for (let column = 0; column < alignedFirst.length; column++) {
    const a = alignedFirst[column];
    const b = alignedSecond[column];
    if (a !== '-') firstAligned++;
    if (b !== '-') secondAligned++;
    if (a === '-' || b === '-') {
      gaps++;
      if (!inGap) gapRuns++;
      inGap = true;
    } else {
      inGap = false;
      if (a === b) identities++;
      else if (score(a, b) > 0) similar++;
    }
  }
  return {
    first: alignedFirst.join(''),
    second: alignedSecond.join(''),
    score: bestScore,
    identities,
    similar,
    gaps,
    gapRuns,
    columns: alignedFirst.length,
    firstCoverage: Math.round((firstAligned / n) * 100),
    secondCoverage: Math.round((secondAligned / m) * 100),
  };
}

export const lysozymePrecursor =
  'MRSLLILVLCFLPLAALGKVFGRCELAAAMKRHGLDNYRGYSLGNWVCAAKFESNFNTQATNRNTDGSTDYGILQINSRWWCNDGRTPGSRNLCNIPCSALLSSDITASVNCAKKIVSDGNGMNAWVAWRNRCKGTDVQAWIRGCRL';
export const lysozymeMature =
  'KVFGRCELAAAMKRHGLDNYRGYSLGNWVCAAKFESNFNTQATNRNTDGSTDYGILQINSRWWCNDGRTPGSRNLCNIPCSALLSSDITASVNCAKKIVSDGNGMNAWVAWRNRCKGTDVQAWIRGCRL';
