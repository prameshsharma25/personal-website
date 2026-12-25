import {
  proteinSubstitutionScore,
  type ProteinAlignment,
} from './protein-sequence-alignment';

export type AlignmentExportFormat = 'fasta' | 'a3m' | 'clustal' | 'txt';
export type AlignmentExportSelection = 'both' | 'first' | 'second';

function wrap(sequence: string, width = 60) {
  return sequence.match(new RegExp(`.{1,${width}}`, 'g'))?.join('\n') ?? '';
}

function countResiduesBefore(sequence: string, end: number) {
  return [...sequence.slice(0, end)].filter((residue) => residue !== '-')
    .length;
}

function marksFor(alignment: ProteinAlignment, start: number, end: number) {
  return [...alignment.first.slice(start, end)]
    .map((residue, index) => {
      const other = alignment.second[start + index];
      if (residue === other) return '*';
      if (residue === '-' || other === '-') return ' ';
      return proteinSubstitutionScore(
        residue,
        other,
        alignment.options.matrix
      ) > 0
        ? ':'
        : '.';
    })
    .join('');
}

export function formatProteinAlignmentExport(
  alignment: ProteinAlignment,
  format: AlignmentExportFormat,
  selection: AlignmentExportSelection
) {
  const selected = [
    ...(selection !== 'second'
      ? [{ label: 'Sequence A', row: alignment.first }]
      : []),
    ...(selection !== 'first'
      ? [{ label: 'Sequence B', row: alignment.second }]
      : []),
  ];

  if (format === 'fasta')
    return selected
      .map(({ label, row }) => `>${label} aligned\n${wrap(row)}`)
      .join('\n');

  if (format === 'a3m') {
    const query = alignment.first.replaceAll('-', '');
    const target = [...alignment.first]
      .map((residue, index) =>
        residue === '-'
          ? alignment.second[index].toLowerCase()
          : alignment.second[index]
      )
      .join('');
    const records = [
      ...(selection !== 'second' ? [`>Sequence A query\n${wrap(query)}`] : []),
      ...(selection !== 'first'
        ? [`>Sequence B target, insertions lowercase\n${wrap(target)}`]
        : []),
    ];
    return records.join('\n');
  }

  const lines = [
    format === 'clustal'
      ? 'CLUSTAL O(pairwise) alignment'
      : 'Protein pairwise alignment',
    `Mode: ${alignment.options.mode} | Matrix: ${alignment.options.matrix} | Score: ${alignment.score}`,
    `Identities: ${alignment.identities}/${alignment.columns} | Gaps: ${alignment.gaps} in ${alignment.gapRuns} run(s)`,
    '',
  ];
  const blockSize = format === 'clustal' ? 60 : 50;
  for (let offset = 0; offset < alignment.columns; offset += blockSize) {
    const end = Math.min(offset + blockSize, alignment.columns);
    for (const item of selected) {
      const row = item.row.slice(offset, end);
      const startResidue =
        countResiduesBefore(item.row, offset) +
        (item.label === 'Sequence A'
          ? alignment.options.firstResidueNumber + alignment.firstStart
          : alignment.options.secondResidueNumber + alignment.secondStart);
      const endResidue = startResidue + row.replaceAll('-', '').length - 1;
      lines.push(
        `${item.label.padEnd(12)} ${row} ${row.replaceAll('-', '').length ? `${startResidue}-${endResidue}` : ''}`
      );
    }
    if (selection === 'both')
      lines.push(`${''.padEnd(12)} ${marksFor(alignment, offset, end)}`);
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}
