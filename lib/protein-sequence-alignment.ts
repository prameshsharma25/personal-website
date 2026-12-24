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

export type ProteinMatrix = 'BLOSUM45' | 'BLOSUM62' | 'BLOSUM80' | 'PAM250';
export type AlignmentMode = 'global' | 'local' | 'semiglobal';

const matrixRows: Record<Exclude<ProteinMatrix, 'BLOSUM62'>, string> = {
  BLOSUM45: `
5 -2 -1 -2 -1 -1 -1 0 -2 -1 -1 -1 -1 -2 -1 1 0 -2 -2 0
-2 7 0 -1 -3 1 0 -2 0 -3 -2 3 -1 -2 -2 -1 -1 -2 -1 -2
-1 0 6 2 -2 0 0 0 1 -2 -3 0 -2 -2 -2 1 0 -4 -2 -3
-2 -1 2 7 -3 0 2 -1 0 -4 -3 0 -3 -4 -1 0 -1 -4 -2 -3
-1 -3 -2 -3 12 -3 -3 -3 -3 -3 -2 -3 -2 -2 -4 -1 -1 -5 -3 -1
-1 1 0 0 -3 6 2 -2 1 -2 -2 1 0 -4 -1 0 -1 -2 -1 -3
-1 0 0 2 -3 2 6 -2 0 -3 -2 1 -2 -3 0 0 -1 -3 -2 -3
0 -2 0 -1 -3 -2 -2 7 -2 -4 -3 -2 -2 -3 -2 0 -2 -2 -3 -3
-2 0 1 0 -3 1 0 -2 10 -3 -2 -1 0 -2 -2 -1 -2 -3 2 -3
-1 -3 -2 -4 -3 -2 -3 -4 -3 5 2 -3 2 0 -2 -2 -1 -2 0 3
-1 -2 -3 -3 -2 -2 -2 -3 -2 2 5 -3 2 1 -3 -3 -1 -2 0 1
-1 3 0 0 -3 1 1 -2 -1 -3 -3 5 -1 -3 -1 -1 -1 -2 -1 -2
-1 -1 -2 -3 -2 0 -2 -2 0 2 2 -1 6 0 -2 -2 -1 -2 0 1
-2 -2 -2 -4 -2 -4 -3 -3 -2 0 1 -3 0 8 -3 -2 -1 1 3 0
-1 -2 -2 -1 -4 -1 0 -2 -2 -2 -3 -1 -2 -3 9 -1 -1 -3 -3 -3
1 -1 1 0 -1 0 0 0 -1 -2 -3 -1 -2 -2 -1 4 2 -4 -2 -1
0 -1 0 -1 -1 -1 -1 -2 -2 -1 -1 -1 -1 -1 -1 2 5 -3 -1 0
-2 -2 -4 -4 -5 -2 -3 -2 -3 -2 -2 -2 -2 1 -3 -4 -3 15 3 -3
-2 -1 -2 -2 -3 -1 -2 -3 2 0 0 -1 0 3 -3 -2 -1 3 8 -1
0 -2 -3 -3 -1 -3 -3 -3 -3 3 1 -2 1 0 -3 -1 0 -3 -1 5`,
  BLOSUM80: `
7 -3 -3 -3 -1 -2 -2 0 -3 -3 -3 -1 -2 -4 -1 2 0 -5 -4 -1
-3 9 -1 -3 -6 1 -1 -4 0 -5 -4 3 -3 -5 -3 -2 -2 -5 -4 -4
-3 -1 9 2 -5 0 -1 -1 1 -6 -6 0 -4 -6 -4 1 0 -7 -4 -5
-3 -3 2 10 -7 -1 2 -3 -2 -7 -7 -2 -6 -6 -3 -1 -2 -8 -6 -6
-1 -6 -5 -7 13 -5 -7 -6 -7 -2 -3 -6 -3 -4 -6 -2 -2 -5 -5 -2
-2 1 0 -1 -5 9 3 -4 1 -5 -4 2 -1 -5 -3 -1 -1 -4 -3 -4
-2 -1 -1 2 -7 3 8 -4 0 -6 -6 1 -4 -6 -2 -1 -2 -6 -5 -4
0 -4 -1 -3 -6 -4 -4 9 -4 -7 -7 -3 -5 -6 -5 -1 -3 -6 -6 -6
-3 0 1 -2 -7 1 0 -4 12 -6 -5 -1 -4 -2 -4 -2 -3 -4 3 -5
-3 -5 -6 -7 -2 -5 -6 -7 -6 7 2 -5 2 -1 -5 -4 -2 -5 -3 4
-3 -4 -6 -7 -3 -4 -6 -7 -5 2 6 -4 3 0 -5 -4 -3 -4 -2 1
-1 3 0 -2 -6 2 1 -3 -1 -5 -4 8 -3 -5 -2 -1 -1 -6 -4 -4
-2 -3 -4 -6 -3 -1 -4 -5 -4 2 3 -3 9 0 -4 -3 -1 -3 -3 1
-4 -5 -6 -6 -4 -5 -6 -6 -2 -1 0 -5 0 10 -6 -4 -4 0 4 -2
-1 -3 -4 -3 -6 -3 -2 -5 -4 -5 -5 -2 -4 -6 12 -2 -3 -7 -6 -4
2 -2 1 -1 -2 -1 -1 -1 -2 -4 -4 -1 -3 -4 -2 7 2 -6 -3 -3
0 -2 0 -2 -2 -1 -2 -3 -3 -2 -3 -1 -1 -4 -3 2 8 -5 -3 0
-5 -5 -7 -8 -5 -4 -6 -6 -4 -5 -4 -6 -3 0 -7 -6 -5 16 3 -5
-4 -4 -4 -6 -5 -3 -5 -6 3 -3 -2 -4 -3 4 -6 -3 -3 3 11 -3
-1 -4 -5 -6 -2 -4 -4 -6 -5 4 1 -4 1 -2 -4 -3 0 -5 -3 7`,
  PAM250: `
2 -2 0 0 -2 0 0 1 -1 -1 -2 -1 -1 -3 1 1 1 -6 -3 0
-2 6 0 -1 -4 1 -1 -3 2 -2 -3 3 0 -4 0 0 -1 2 -4 -2
0 0 2 2 -4 1 1 0 2 -2 -3 1 -2 -3 0 1 0 -4 -2 -2
0 -1 2 4 -5 2 3 1 1 -2 -4 0 -3 -6 -1 0 0 -7 -4 -2
-2 -4 -4 -5 12 -5 -5 -3 -3 -2 -6 -5 -5 -4 -3 0 -2 -8 0 -2
0 1 1 2 -5 4 2 -1 3 -2 -2 1 -1 -5 0 -1 -1 -5 -4 -2
0 -1 1 3 -5 2 4 0 1 -2 -3 0 -2 -5 -1 0 0 -7 -4 -2
1 -3 0 1 -3 -1 0 5 -2 -3 -4 -2 -3 -5 0 1 0 -7 -5 -1
-1 2 2 1 -3 3 1 -2 6 -2 -2 0 -2 -2 0 -1 -1 -3 0 -2
-1 -2 -2 -2 -2 -2 -2 -3 -2 5 2 -2 2 1 -2 -1 0 -5 -1 4
-2 -3 -3 -4 -6 -2 -3 -4 -2 2 6 -3 4 2 -3 -3 -2 -2 -1 2
-1 3 1 0 -5 1 0 -2 0 -2 -3 5 0 -5 -1 0 0 -3 -4 -2
-1 0 -2 -3 -5 -1 -2 -3 -2 2 4 0 6 0 -2 -2 -1 -4 -2 2
-3 -4 -3 -6 -4 -5 -5 -5 -2 1 2 -5 0 9 -5 -3 -3 0 7 -1
1 0 0 -1 -3 0 -1 0 0 -2 -3 -1 -2 -5 6 1 0 -6 -5 -1
1 0 1 0 0 -1 0 1 -1 -1 -3 0 -2 -3 1 2 1 -2 -3 -1
1 -1 0 0 -2 -1 0 0 -1 0 -2 0 -1 -3 0 1 3 -5 -3 0
-6 2 -4 -7 -8 -5 -7 -7 -3 -5 -2 -3 -4 0 -6 -2 -5 17 0 -6
-3 -4 -2 -4 0 -4 -4 -5 0 -1 -1 -4 -2 7 -5 -3 -3 0 10 -2
0 -2 -2 -2 -2 -2 -2 -1 -2 4 2 -2 2 -1 -1 -1 0 -6 -2 4`,
};

const parsedMatrices = Object.fromEntries(
  Object.entries(matrixRows).map(([name, table]) => [
    name,
    table
      .trim()
      .split('\n')
      .map((line) => line.trim().split(/\s+/).map(Number)),
  ])
) as Record<Exclude<ProteinMatrix, 'BLOSUM62'>, number[][]>;

const residueIndex = new Map(
  [...aminoAcids].map((residue, index) => [residue, index])
);
const score = (a: string, b: string, matrix: ProteinMatrix = 'BLOSUM62') => {
  if (a === 'X' || b === 'X') return a === b ? 1 : 0;
  const row = residueIndex.get(a);
  const column = residueIndex.get(b);
  if (row === undefined || column === undefined) return 0;
  return matrix === 'BLOSUM62'
    ? rows[row][column]
    : parsedMatrices[matrix][row][column];
};

export function proteinSubstitutionScore(
  a: string,
  b: string,
  matrix: ProteinMatrix = 'BLOSUM62'
) {
  return score(a, b, matrix);
}

const maxSequenceLength = 1200;
const unreachable = -1e9;

export type ProteinAlignmentOptions = {
  matrix: ProteinMatrix;
  mode: AlignmentMode;
  gapOpen: number;
  gapExtend: number;
  maskLowComplexity: boolean;
  firstResidueNumber: number;
  secondResidueNumber: number;
};

export const defaultAlignmentOptions: ProteinAlignmentOptions = {
  matrix: 'BLOSUM62',
  mode: 'global',
  gapOpen: 10,
  gapExtend: 1,
  maskLowComplexity: false,
  firstResidueNumber: 1,
  secondResidueNumber: 1,
};

export function maskLowComplexityRegions(sequence: string) {
  const window = 12;
  const minimumEntropy = 2.2;
  const masked = new Set<number>();
  for (let start = 0; start <= sequence.length - window; start++) {
    const counts = new Map<string, number>();
    for (const residue of sequence.slice(start, start + window))
      counts.set(residue, (counts.get(residue) ?? 0) + 1);
    const entropy = [...counts.values()].reduce((sum, count) => {
      const frequency = count / window;
      return sum - frequency * Math.log2(frequency);
    }, 0);
    if (entropy < minimumEntropy)
      for (let index = start; index < start + window; index++)
        masked.add(index);
  }
  return [...sequence]
    .map((residue, index) => (masked.has(index) ? 'X' : residue))
    .join('');
}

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
  firstStart: number;
  secondStart: number;
  options: ProteinAlignmentOptions;
};

export function alignProteinSequences(
  first: string,
  second: string,
  options: ProteinAlignmentOptions = defaultAlignmentOptions
): ProteinAlignment {
  const {
    matrix,
    mode,
    gapOpen: gapOpenPenalty,
    gapExtend: gapExtendPenalty,
  } = options;
  if (
    !Number.isFinite(gapOpenPenalty) ||
    !Number.isFinite(gapExtendPenalty) ||
    gapOpenPenalty < 0 ||
    gapExtendPenalty < 0 ||
    gapOpenPenalty > 100 ||
    gapExtendPenalty > 100
  )
    throw new Error('Gap penalties must be numbers from 0 to 100.');
  if (
    !Number.isInteger(options.firstResidueNumber) ||
    !Number.isInteger(options.secondResidueNumber) ||
    options.firstResidueNumber < 1 ||
    options.secondResidueNumber < 1
  )
    throw new Error('Starting residue numbers must be positive whole numbers.');
  const scoringFirst = options.maskLowComplexity
    ? maskLowComplexityRegions(first)
    : first;
  const scoringSecond = options.maskLowComplexity
    ? maskLowComplexityRegions(second)
    : second;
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
    gapSecond[cell] =
      mode !== 'global' ? 0 : -gapOpenPenalty - (i - 1) * gapExtendPenalty;
    traceGapSecond[cell] = i === 1 ? 0 : 1;
  }
  for (let j = 1; j <= m; j++) {
    gapFirst[j] =
      mode !== 'global' ? 0 : -gapOpenPenalty - (j - 1) * gapExtendPenalty;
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
      match[cell] =
        previous + score(scoringFirst[i - 1], scoringSecond[j - 1], matrix);
      if (mode === 'local' && match[cell] < 0) match[cell] = 0;
      traceMatch[cell] = previousState;

      const above = cell - width;
      const openSecond = match[above] - gapOpenPenalty;
      const extendSecond = gapSecond[above] - gapExtendPenalty;
      if (openSecond >= extendSecond) {
        gapSecond[cell] =
          mode === 'local' ? Math.max(0, openSecond) : openSecond;
        traceGapSecond[cell] = 0;
      } else {
        gapSecond[cell] =
          mode === 'local' ? Math.max(0, extendSecond) : extendSecond;
        traceGapSecond[cell] = 1;
      }

      const left = cell - 1;
      const openFirst = match[left] - gapOpenPenalty;
      const extendFirst = gapFirst[left] - gapExtendPenalty;
      if (openFirst >= extendFirst) {
        gapFirst[cell] = mode === 'local' ? Math.max(0, openFirst) : openFirst;
        traceGapFirst[cell] = 0;
      } else {
        gapFirst[cell] =
          mode === 'local' ? Math.max(0, extendFirst) : extendFirst;
        traceGapFirst[cell] = 2;
      }
    }
  }

  let i = n;
  let j = m;
  let state = 0;
  let bestScore = mode === 'local' ? 0 : -Infinity;
  const consider = (row: number, column: number) => {
    const cell = row * width + column;
    for (const [candidateState, candidateScore] of [
      [0, match[cell]],
      [1, gapSecond[cell]],
      [2, gapFirst[cell]],
    ] as const) {
      if (candidateScore > bestScore) {
        bestScore = candidateScore;
        i = row;
        j = column;
        state = candidateState;
      }
    }
  };
  if (mode === 'local') {
    for (let row = 1; row <= n; row++)
      for (let column = 1; column <= m; column++) consider(row, column);
  } else if (mode === 'semiglobal') {
    for (let row = 0; row <= n; row++) consider(row, m);
    for (let column = 0; column < m; column++) consider(n, column);
  } else {
    consider(n, m);
  }
  if (mode === 'local' && bestScore <= 0)
    throw new Error(
      'These sequences have no positive-scoring local alignment with the selected settings.'
    );
  const endI = i;
  const endJ = j;

  const alignedFirst: string[] = [];
  const alignedSecond: string[] = [];
  if (mode === 'semiglobal') {
    for (let index = m - 1; index >= endJ; index--) {
      alignedFirst.push('-');
      alignedSecond.push(second[index]);
    }
    for (let index = n - 1; index >= endI; index--) {
      alignedFirst.push(first[index]);
      alignedSecond.push('-');
    }
  }
  while (
    (i > 0 || j > 0) &&
    (mode !== 'local' ||
      (i > 0 &&
        j > 0 &&
        [
          match[i * width + j],
          gapSecond[i * width + j],
          gapFirst[i * width + j],
        ][state] > 0))
  ) {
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
  if (mode === 'semiglobal') {
    while (i > 0) {
      alignedFirst.push(first[--i]);
      alignedSecond.push('-');
    }
    while (j > 0) {
      alignedFirst.push('-');
      alignedSecond.push(second[--j]);
    }
  }
  const firstStart = mode === 'local' ? i : 0;
  const secondStart = mode === 'local' ? j : 0;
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
      else if (score(a, b, matrix) > 0) similar++;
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
    firstStart,
    secondStart,
    options: { ...options },
  };
}

export const lysozymePrecursor =
  'MRSLLILVLCFLPLAALGKVFGRCELAAAMKRHGLDNYRGYSLGNWVCAAKFESNFNTQATNRNTDGSTDYGILQINSRWWCNDGRTPGSRNLCNIPCSALLSSDITASVNCAKKIVSDGNGMNAWVAWRNRCKGTDVQAWIRGCRL';
export const lysozymeMature =
  'KVFGRCELAAAMKRHGLDNYRGYSLGNWVCAAKFESNFNTQATNRNTDGSTDYGILQINSRWWCNDGRTPGSRNLCNIPCSALLSSDITASVNCAKKIVSDGNGMNAWVAWRNRCKGTDVQAWIRGCRL';
