import type {
  Mapping,
  ProteinInput,
  ReferenceProtein,
} from './protein-annotations';
import type {
  ComparisonMode,
  ProteinComparisonResult,
} from './protein-comparison';

export type ComparisonEntry = {
  id: string;
  label: string;
  number: number;
  input: ProteinInput;
  chain: string;
};
export type ComparisonEvidence = {
  reference: ReferenceProtein | null;
  mapping: Mapping | null;
};
export type AlignmentRecord = {
  fixed: ComparisonEntry;
  moving: ComparisonEntry;
  mode: ComparisonMode;
  result?: ProteinComparisonResult;
  error?: string;
};
export function currentAlignment(
  record: AlignmentRecord | undefined,
  fixed: ComparisonEntry,
  moving: ComparisonEntry,
  mode: ComparisonMode
) {
  return Boolean(
    record &&
    record.fixed.id === fixed.id &&
    record.fixed.input === fixed.input &&
    record.fixed.chain === fixed.chain &&
    record.moving.id === moving.id &&
    record.moving.input === moving.input &&
    record.moving.chain === moving.chain &&
    record.mode === mode
  );
}
export type ProteinPair = {
  id: string;
  fixed: ComparisonEntry;
  moving: ComparisonEntry;
};
export const alignmentKey = (fixedId: string, movingId: string) =>
  JSON.stringify([fixedId, movingId]);

/** One stable, direct comparison for every unique pair, plus the directed fits
 * needed to display all structures in the chosen overlay reference frame. */
export function alignmentPlan(
  entries: ComparisonEntry[],
  reference?: ComparisonEntry
) {
  const ordered = [
    ...new Map(entries.map((entry) => [entry.id, entry])).values(),
  ].sort((a, b) => a.number - b.number || a.id.localeCompare(b.id));
  const pairs: ProteinPair[] = [];
  for (let i = 0; i < ordered.length; i++)
    for (let j = i + 1; j < ordered.length; j++)
      pairs.push({
        id: alignmentKey(ordered[i].id, ordered[j].id),
        fixed: ordered[i],
        moving: ordered[j],
      });
  const fixed = ordered.find((entry) => entry.id === reference?.id);
  const overlay = fixed
    ? ordered
        .filter((entry) => entry.id !== fixed.id)
        .map((moving) => ({
          id: alignmentKey(fixed.id, moving.id),
          fixed,
          moving,
        }))
    : [];
  const jobs = [
    ...new Map([...overlay, ...pairs].map((pair) => [pair.id, pair])).values(),
  ];
  return { pairs, jobs };
}

const palette = [
  '#73c5ff',
  '#f6a66a',
  '#69dfba',
  '#c3a1ff',
  '#ff87bb',
  '#f2da70',
  '#89a8ff',
  '#c5dc96',
];
export const proteinColor = (number: number) => {
  if (number <= palette.length) return palette[number - 1];
  const angle = number * 2.399963229728653;
  return (
    '#' +
    [0, 2.0943951023931953, 4.1887902047863905]
      .map((offset) =>
        Math.round(160 + 75 * Math.cos(angle + offset))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
};
