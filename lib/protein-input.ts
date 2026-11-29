import {
  AMINO,
  ACCESSION,
  ANNOTATION_LIMITS,
  type ProteinInput,
  type Residue,
} from './protein-annotations';
type Atom = {
  chain: string;
  number: string;
  insertion: string;
  residue: string;
  atom: string;
  element: string;
  xyz: [number, number, number];
};

/** Tokenize CIF 1.x strings, comments, and semicolon text without treating quoted values as syntax. */
export type CifToken = { value: string; quoted: boolean };
export function* cifTokenStream(text: string): Generator<CifToken> {
  let i = 0;
  while (i < text.length) {
    if (/\s/.test(text[i])) {
      i++;
      continue;
    }
    if (text[i] === '#') {
      while (i < text.length && text[i] !== '\n') i++;
      continue;
    }
    const quote = text[i];
    if (quote === ';' && (i === 0 || text[i - 1] === '\n')) {
      const end = text.indexOf('\n;', i + 1);
      if (end < 0)
        throw new Error('The mmCIF file has an unfinished text field.');
      yield { value: text.slice(i + 1, end), quoted: true };
      i = end + 2;
    } else if (quote === "'" || quote === '"') {
      const start = ++i;
      while (
        i < text.length &&
        !(
          text[i] === quote &&
          (i + 1 === text.length || /\s/.test(text[i + 1]))
        )
      )
        i++;
      if (i === text.length)
        throw new Error('The mmCIF file has an unfinished quoted value.');
      yield { value: text.slice(start, i++), quoted: true };
    } else {
      const start = i;
      while (i < text.length && !/\s/.test(text[i])) i++;
      yield { value: text.slice(start, i), quoted: false };
    }
  }
}

/** Compatibility helper for callers needing a small materialized token list. */
export function cifTokens(text: string): CifToken[] {
  const tokens: CifToken[] = [];
  for (const token of cifTokenStream(text)) {
    if (tokens.length >= 650000)
      throw new Error('This mmCIF file is too complex for this preview.');
    tokens.push(token);
  }
  return tokens;
}
const cifBoundary = (token: CifToken) =>
  !token.quoted && /^(?:_|loop_|stop_|data_|save_)/i.test(token.value);

/** Consume one row at a time. Skipped loops are drained without retaining them.
 * A caller must consume a loop's rows before requesting the next loop.
 */
export function* cifLoops(
  text: string,
  category?: string
): Generator<{ headers: string[]; rows: Generator<CifToken[]> }> {
  if (
    new TextEncoder().encode(text).length > ANNOTATION_LIMITS.bytes ||
    text.includes('\0')
  )
    throw new Error('Choose a text structure file up to 5 MB.');
  const tokens = cifTokenStream(text);
  let current = tokens.next();
  while (!current.done) {
    if (current.value.quoted || current.value.value.toLowerCase() !== 'loop_') {
      current = tokens.next();
      continue;
    }
    current = tokens.next();
    const headers: string[] = [];
    while (
      !current.done &&
      !current.value.quoted &&
      current.value.value.startsWith('_')
    ) {
      if (headers.length >= 512)
        throw new Error(
          'The mmCIF table has too many columns for this preview.'
        );
      headers.push(current.value.value.toLowerCase());
      current = tokens.next();
    }
    if (!headers.length)
      throw new Error('The mmCIF table is missing its column names.');
    if (
      category &&
      !headers.some((header) => header.startsWith(`${category}.`))
    ) {
      // Unused categories may have unsupported layouts. Their values are not
      // retained or interpreted, and cannot block the selected coordinate table.
      while (!current.done && !cifBoundary(current.value))
        current = tokens.next();
      continue;
    }
    const rows = (function* () {
      while (!current.done && !cifBoundary(current.value)) {
        const row: CifToken[] = [];
        for (let column = 0; column < headers.length; column++) {
          if (current.done || cifBoundary(current.value))
            throw new Error('The mmCIF table is incomplete.');
          row.push(current.value);
          current = tokens.next();
        }
        yield row;
      }
    })();
    yield { headers, rows };
    // Finish any rows the caller skipped before scanning subsequent metadata.
    while (!rows.next().done) {
      /* no retained token array */
    }
  }
}
export function parseProteinStructure(
  text: string,
  name: string
): ProteinInput {
  if (
    new TextEncoder().encode(text).length > ANNOTATION_LIMITS.bytes ||
    text.includes('\0')
  )
    throw new Error('Choose a text structure file up to 5 MB.');
  const atoms: Atom[] = [];
  const add = (a: Atom, group: string, alt: string) => {
    if (
      !['ATOM', 'HETATM'].includes(group) ||
      !['', '.', '?', 'A', '1'].includes(alt) ||
      ['H', 'D'].includes(a.element)
    )
      return;
    if (group === 'HETATM' && !AMINO[a.residue]) return;
    if (!a.xyz.every(Number.isFinite))
      throw new Error('The structure contains invalid atom coordinates.');
    if (!/^-?\d+$/.test(a.number)) return;
    if (atoms.length >= ANNOTATION_LIMITS.atoms)
      throw new Error(
        'Use a structure with up to 30,000 protein atoms in its first model.'
      );
    atoms.push(a);
  };
  if (/\.pdb$/i.test(name)) {
    for (const line of text.split(/\r?\n/)) {
      if (/^ENDMDL/.test(line)) break;
      if (!/^(ATOM  |HETATM)/.test(line)) continue;
      add(
        {
          chain: line.slice(21, 22).trim(),
          number: line.slice(22, 26).trim(),
          insertion: line.slice(26, 27).trim(),
          residue: line.slice(17, 20).trim(),
          atom: line.slice(12, 16).trim(),
          element: line.slice(76, 78).trim() || line.slice(12, 16).trim()[0],
          xyz: [30, 38, 46].map((p) =>
            line.slice(p, p + 8).trim() ? Number(line.slice(p, p + 8)) : NaN
          ) as Atom['xyz'],
        },
        line.slice(0, 6).trim(),
        line.slice(16, 17).trim()
      );
    }
  } else if (/\.(cif|mmcif)$/i.test(name)) {
    let found = false;
    for (const { headers, rows } of cifLoops(text, '_atom_site')) {
      if (!headers.some((h) => h.startsWith('_atom_site.'))) continue;
      if (found)
        throw new Error('Use a single structure data block per mmCIF file.');
      found = true;
      const indexes = new Map(
        headers.map((h, index) => [h.replace('_atom_site.', ''), index])
      );
      if (!['cartn_x', 'cartn_y', 'cartn_z'].every((h) => indexes.has(h)))
        throw new Error('The mmCIF file needs Cartesian atom coordinates.');
      let firstModel: string | undefined;
      for (const row of rows) {
        const value = (...keys: string[]) => {
          for (const key of keys) {
            const index = indexes.get(key);
            if (index != null && !['.', '?'].includes(row[index].value))
              return row[index].value;
          }
          return '';
        };
        const model = value('pdbx_pdb_model_num') || '1';
        firstModel ??= model;
        if (model === firstModel)
          add(
            {
              chain: value('auth_asym_id', 'label_asym_id'),
              number: value('auth_seq_id', 'label_seq_id'),
              insertion: value('pdbx_pdb_ins_code'),
              residue: value('auth_comp_id', 'label_comp_id'),
              atom: value('auth_atom_id', 'label_atom_id'),
              element: value('type_symbol'),
              xyz: ['cartn_x', 'cartn_y', 'cartn_z'].map((k) =>
                value(k) ? Number(value(k)) : NaN
              ) as Atom['xyz'],
            },
            value('group_pdb') || 'ATOM',
            value('label_alt_id')
          );
      }
    }
  } else throw new Error('Choose a PDB or mmCIF file.');
  const groups = new Map<string, { residue: Residue; atoms: Atom[] }>();
  const chains = new Map<string, Residue[]>();
  for (const a of atoms) {
    const key = JSON.stringify([a.chain, a.number, a.insertion]);
    if (!groups.has(key))
      groups.set(key, {
        residue: {
          key,
          chain: a.chain,
          number: a.number + a.insertion,
          name: a.residue,
          letter: AMINO[a.residue] || 'X',
          position: 0,
        },
        atoms: [],
      });
    const group = groups.get(key)!;
    if (!group.atoms.some((atom) => atom.atom === a.atom)) group.atoms.push(a);
    if (a.atom === 'CA') group.residue.xyz = a.xyz;
  }
  const lines: string[] = [];
  let serial = 0;
  for (const { residue, atoms: group } of groups.values()) {
    if (!residue.xyz) continue;
    if (!chains.has(residue.chain)) chains.set(residue.chain, []);
    if (chains.size > ANNOTATION_LIMITS.chains)
      throw new Error('Choose a structure with up to 16 protein chains.');
    const residues = chains.get(residue.chain)!;
    if (residues.length >= ANNOTATION_LIMITS.residues)
      throw new Error('Use chains with up to 2,000 observed residues.');
    residue.position = residues.length + 1;
    residue.viewerPosition = residue.position;
    residue.viewerChain = 'ABCDEFGHIJKLMNOP'[
      [...chains.keys()].indexOf(residue.chain)
    ];
    residues.push(residue);
    // The viewer uses unique sequential identifiers. Original author numbering stays in residues.
    for (const a of group) {
      if (a.xyz.some((v) => v.toFixed(3).length > 8))
        throw new Error(
          'These coordinates exceed the display range. Center the structure around the origin and try again.'
        );
      const atomName =
        a.atom.length < 4 ? ` ${a.atom.padEnd(3)}` : a.atom.slice(0, 4);
      lines.push(
        `ATOM  ${String(++serial).padStart(5)} ${atomName} ${a.residue.padStart(3)} ${residue.viewerChain}${String(residue.position).padStart(4)}    ${a.xyz.map((v) => v.toFixed(3).padStart(8)).join('')}  1.00  0.00          ${a.element.padStart(2)}`
      );
    }
  }
  if (!chains.size)
    throw new Error(
      'No protein residues with alpha carbon coordinates were found in the first model.'
    );
  // DBREF identifiers are scoped to their author chain. Multiple distinct
  // references on one chain (for example a fusion) require manual review.
  const references = new Map<string, Set<string>>();
  if (/\.pdb$/i.test(name)) {
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith('DBREF ')) continue;
      const chain = line.slice(12, 13).trim();
      const id = line.match(/\bUNP\s+([A-Z0-9-]+)\b/)?.[1];
      if (!id) continue;
      if (!references.has(chain)) references.set(chain, new Set());
      references.get(chain).add(id);
    }
  }
  const parsedChains = [...chains].map(([id, residues]) => ({
    id,
    residues,
    referenceAccession:
      references.get(id)?.size === 1 &&
      ACCESSION.test([...references.get(id)][0])
        ? [...references.get(id)][0]
        : undefined,
  }));
  const suggested = parsedChains[0].referenceAccession;
  return {
    name,
    kind: 'structure',
    chains: parsedChains,
    pdb: lines.join('\n') + '\nEND\n',
    suggestedAccession: suggested,
  };
}
