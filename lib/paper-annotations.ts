import {
  ACCESSION,
  AMINO,
  annotationPositions,
  mapSequence,
  type ProteinInput,
  type ReferenceProtein,
  type Residue,
} from './protein-annotations';
import type { PaperStructure } from './paper-structures';
import { cifTokens, parseProteinStructure } from './protein-input';

export type PaperPolymerSequence = { sequence: string; positions: number[] };
export type PaperProteinInput = ProteinInput & {
  paperSequences?: Record<string, PaperPolymerSequence>;
};

/** The complete polymer sequence resolves gaps caused by unobserved residues.
 * Scheme pdb_seq_num is the coordinate/PDB numbering, not auth_seq_num:
 * https://mmcif.wwpdb.org/dictionaries/mmcif_pdbx_v50.dic/Items/_pdbx_poly_seq_scheme.auth_seq_num.html
 */
export function paperPolymerSequences(text: string, input: ProteinInput) {
  const tokens = cifTokens(text);
  const rows: Record<string, string>[] = [];
  const boundary = (t: { quoted: boolean; value: string }) =>
    !t.quoted && /^(?:_|loop_|stop_|data_|save_)/i.test(t.value);
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].quoted || tokens[i].value.toLowerCase() !== 'loop_') continue;
    const headers: string[] = [];
    let p = i + 1;
    while (
      p < tokens.length &&
      !tokens[p].quoted &&
      tokens[p].value.startsWith('_')
    )
      headers.push(tokens[p++].value.toLowerCase());
    if (
      !headers.length ||
      !headers.every((h) => h.startsWith('_pdbx_poly_seq_scheme.'))
    )
      continue;
    while (p < tokens.length && !boundary(tokens[p])) {
      const row = tokens.slice(p, p + headers.length);
      if (row.length !== headers.length || row.some(boundary)) return {};
      if (rows.length >= 32000) return {};
      rows.push(
        Object.fromEntries(
          headers.map((h, j) => [h.split('.')[1], row[j].value])
        )
      );
      p += headers.length;
    }
    i = p - 1;
  }
  const result: [string, PaperPolymerSequence][] = [];
  for (const chain of input.chains) {
    const entries = rows.filter((row) => row.pdb_strand_id === chain.id);
    if (!entries.length || entries.length > 2000) continue;
    const letters = new Map<number, string>();
    const positions = new Map<string, number>();
    let invalid = false;
    for (const row of entries) {
      const index = Number(row.seq_id),
        letter = AMINO[row.mon_id];
      if (
        !Number.isInteger(index) ||
        index < 1 ||
        index > 2000 ||
        !letter ||
        letters.has(index)
      ) {
        invalid = true;
        break;
      }
      letters.set(index, letter);
      if (/^-?\d+$/.test(row.pdb_seq_num || '')) {
        const insertion = ['.', '?'].includes(row.pdb_ins_code)
          ? ''
          : row.pdb_ins_code || '';
        const number = row.pdb_seq_num + insertion;
        if (positions.has(number)) {
          invalid = true;
          break;
        }
        positions.set(number, index);
      }
    }
    const sequence = Array.from(
      { length: letters.size },
      (_, i) => letters.get(i + 1) || ''
    ).join('');
    const observed = chain.residues.map((r) => positions.get(r.number));
    if (
      invalid ||
      sequence.length !== letters.size ||
      observed.some(
        (index, i) => !index || sequence[index - 1] !== chain.residues[i].letter
      )
    )
      continue;
    result.push([chain.id, { sequence, positions: observed as number[] }]);
  }
  return Object.fromEntries(result);
}

export function parsePaperStructure(
  text: string,
  name: string
): PaperProteinInput {
  const input = parseProteinStructure(text, name);
  // Missing or inconsistent scheme metadata must not prevent reading coordinates.
  try {
    return { ...input, paperSequences: paperPolymerSequences(text, input) };
  } catch {
    return input;
  }
}

/** Author chain identifiers connect archive records to observed coordinates. */
export function paperAnnotationChains(
  input: ProteinInput,
  record: PaperStructure
) {
  return input.chains.map((chain) => ({
    ...chain,
    accessions: [
      ...new Set(
        record.proteins
          .filter((protein) => protein.chains.includes(chain.id))
          .flatMap((protein) => protein.accessions)
          .filter((accession) => ACCESSION.test(accession))
      ),
    ],
  }));
}

export function mappedPaperAnnotations(
  residues: Residue[],
  reference: ReferenceProtein,
  polymer?: PaperPolymerSequence
) {
  const observedSequence = residues.map((r) => r.letter).join('');
  const usePolymer =
    polymer &&
    polymer.positions.length === residues.length &&
    polymer.positions.every(
      (position, i) =>
        Number.isInteger(position) &&
        position > 0 &&
        polymer.sequence[position - 1] === residues[i].letter
    );
  let mapping = mapSequence(
    usePolymer ? polymer.sequence : observedSequence,
    reference.sequence
  );
  if (usePolymer) {
    const positions = polymer.positions.map(
      (position) => mapping.positions[position - 1]
    );
    const aligned = positions.filter((position) => position != null).length;
    const matches = positions.filter(
      (position, i) =>
        position != null &&
        !/[XBZJ]/.test(residues[i].letter) &&
        reference.sequence[position - 1] === residues[i].letter
    ).length;
    const identity = aligned ? matches / aligned : 0,
      coverage = aligned / residues.length;
    mapping = {
      ...mapping,
      positions,
      identity,
      coverage,
      substitutions: aligned - matches,
      exact: observedSequence === reference.sequence,
      usable: mapping.usable && identity >= 0.9 && coverage >= 0.9,
      method: `Deposited polymer sequence; ${mapping.method}`,
    };
  }
  const features = reference.annotations.flatMap((annotation) => {
    const matched = annotationPositions(annotation, residues, mapping);
    return matched.length ? [{ annotation, residues: matched }] : [];
  });
  return { mapping, features };
}

/** The parser renumbers coordinates for display. Never use author numbers as viewer indices. */
export function paperHighlightSelections(residues: Residue[]) {
  const chains = new Map<string, Set<number>>();
  for (const residue of residues) {
    if (!residue.viewerChain || !Number.isInteger(residue.viewerPosition))
      continue;
    if (!chains.has(residue.viewerChain))
      chains.set(residue.viewerChain, new Set());
    chains.get(residue.viewerChain)!.add(residue.viewerPosition!);
  }
  return [...chains].map(([chain, positions]) => ({
    chain,
    resi: [...positions],
  }));
}
