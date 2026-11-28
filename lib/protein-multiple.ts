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
