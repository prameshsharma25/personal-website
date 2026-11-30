import type { ProteinInput, Residue } from './protein-annotations';
import type { ProteinComparisonResult } from './protein-comparison';

export const CONTACT_METHOD =
  'Minimum observed heavy atom distance within each selected protein chain in the first coordinate model. Includes sequential neighbors. Hydrogen and deuterium, solvent, ligands and other chains are excluded. Distances are measured before superposition. Residue correspondence is sequence based; the overlay uses an unweighted alpha carbon rigid fit.';
export type ContactStatus =
  | 'Retained'
  | 'Only In Protein 1'
  | 'Only In Protein 2'
  | 'Not Comparable';
type Atom = { name: string; xyz: [number, number, number] };
export type ContactMeasurement = { distance: number; atoms: [string, string] };
export type ContactChange = {
  primary: Residue | null;
  comparison: Residue | null;
  before: ContactMeasurement | null;
  after: ContactMeasurement | null;
  status: ContactStatus;
  reason: string | null;
};
export type EnvironmentComparison = {
  center: { primary: Residue; comparison: Residue; displacement: number };
  cutoff: number;
  contacts: ContactChange[];
  counts: Record<ContactStatus, number>;
  warnings: string[];
};
// Standard residue heavy atoms. Unknown or modified chemistry is never declared complete.
const SIDECHAINS: Record<string, string> = {
  ALA: 'CB',
  ARG: 'CB CG CD NE CZ NH1 NH2',
  ASN: 'CB CG OD1 ND2',
  ASP: 'CB CG OD1 OD2',
  CYS: 'CB SG',
  GLN: 'CB CG CD OE1 NE2',
  GLU: 'CB CG CD OE1 OE2',
  GLY: '',
  HIS: 'CB CG ND1 CD2 CE1 NE2',
  ILE: 'CB CG1 CG2 CD1',
  LEU: 'CB CG CD1 CD2',
  LYS: 'CB CG CD CE NZ',
  MET: 'CB CG SD CE',
  PHE: 'CB CG CD1 CD2 CE1 CE2 CZ',
  PRO: 'CB CG CD',
  SER: 'CB OG',
  THR: 'CB OG1 CG2',
  TRP: 'CB CG CD1 CD2 NE1 CE2 CE3 CZ2 CZ3 CH2',
  TYR: 'CB CG CD1 CD2 CE1 CE2 CZ OH',
  VAL: 'CB CG1 CG2',
};
export function residueLabel(r: Residue) {
  return `${r.name} ${r.number} · Chain ${r.chain || 'Unnamed'}`;
}
function atomIndex(input: ProteinInput, chainId: string) {
  const chain = input.chains.find((c) => c.id === chainId);
  if (!chain || !input.pdb)
    throw new Error('Choose a chain with atomic coordinates.');
  const keys = new Map(
    chain.residues.map((r) => [`${r.viewerChain}:${r.viewerPosition}`, r.key])
  );
  const index = new Map<string, Atom[]>();
  for (const line of input.pdb.split('\n')) {
    if (!line.startsWith('ATOM  ')) continue;
    const element = line.slice(76, 78).trim().toUpperCase();
    const name = line.slice(12, 16).trim();
    if (['H', 'D'].includes(element) || (!element && /^[0-9]*[HD]/.test(name)))
      continue;
    const key = keys.get(
      `${line.slice(21, 22).trim()}:${Number(line.slice(22, 26))}`
    );
    if (!key) continue;
    const xyz = [30, 38, 46].map((i) =>
      Number(line.slice(i, i + 8))
    ) as Atom['xyz'];
    if (!xyz.every(Number.isFinite))
      throw new Error('The structure contains invalid atomic coordinates.');
    const atoms = index.get(key) || [];
    atoms.push({ name, xyz });
    index.set(key, atoms);
  }
  return { chain, index };
}
function complete(r: Residue, atoms: Atom[]) {
  if (!(r.name in SIDECHAINS)) return false;
  const present = new Set(atoms.map((a) => a.name));
  return `N CA C O ${SIDECHAINS[r.name]}`
    .trim()
    .split(/\s+/)
    .every((a) => present.has(a));
}
function nearest(a: Atom[], b: Atom[]): ContactMeasurement | null {
  let best = Infinity;
  let atoms: [string, string] = ['', ''];
  for (const x of a)
    for (const y of b) {
      const squared = x.xyz.reduce((sum, v, i) => sum + (v - y.xyz[i]) ** 2, 0);
      if (squared < best) {
        best = squared;
        atoms = [x.name, y.name];
      }
    }
  return Number.isFinite(best) ? { distance: Math.sqrt(best), atoms } : null;
}
export function compareResidueEnvironments(
  primary: ProteinInput,
  comparison: ProteinInput,
  fit: ProteinComparisonResult,
  centerKey: string,
  cutoff = 4.5
): EnvironmentComparison {
  if (!Number.isFinite(cutoff) || cutoff < 3 || cutoff > 8)
    throw new Error('Use a contact threshold from 3 to 8 Å.');
  if (fit.mode !== 'sequence')
    throw new Error('Contact changes require sequence correspondence.');
  const a = atomIndex(primary, fit.primaryChain),
    b = atomIndex(comparison, fit.comparisonChain);
  const center = fit.pairs.find((p) => p.primary.key === centerKey);
  if (!center)
    throw new Error(
      'This residue has no corresponding position in Protein 2. Choose another residue.'
    );
  const centerA = a.index.get(center.primary.key) || [],
    centerB = b.index.get(center.comparison.key) || [];
  if (!centerA.length || !centerB.length)
    throw new Error('Both center residues need atomic coordinates.');
  const reliableMapping = !fit.sequenceAmbiguous && fit.identity >= 0.9;
  const centerComplete =
    complete(center.primary, centerA) && complete(center.comparison, centerB);
  const centerSame = center.primary.name === center.comparison.name;
  const pairedB = new Set(fit.pairs.map((p) => p.comparison.key));
  const correspondence = new Map(
    fit.pairs.map((p) => [p.primary.key, p.comparison])
  );
  const rows: { primary: Residue | null; comparison: Residue | null }[] = [
    ...a.chain.residues
      .filter((r) => r.key !== center.primary.key)
      .map((r) => ({
        primary: r,
        comparison: correspondence.get(r.key) || null,
      })),
    ...b.chain.residues
      .filter((r) => !pairedB.has(r.key))
      .map((r) => ({ primary: null, comparison: r })),
  ];
  const contacts: ContactChange[] = [];
  const counts: EnvironmentComparison['counts'] = {
    Retained: 0,
    'Only In Protein 1': 0,
    'Only In Protein 2': 0,
    'Not Comparable': 0,
  };
  for (const row of rows) {
    const aa = row.primary ? a.index.get(row.primary.key) || [] : [];
    const bb = row.comparison ? b.index.get(row.comparison.key) || [] : [];
    const before = nearest(centerA, aa),
      after = nearest(centerB, bb);
    const inA = before !== null && before.distance <= cutoff + 1e-9;
    const inB = after !== null && after.distance <= cutoff + 1e-9;
    if (!inA && !inB) continue;
    let reason: string | null = null;
    if (!row.primary || !row.comparison)
      reason = 'No corresponding observed residue in the other structure.';
    else if (!reliableMapping)
      reason =
        'Sequence correspondence needs review. Contact changes are not assigned.';
    else if (!centerSame || row.primary.name !== row.comparison.name)
      reason =
        'Residue chemistry differs between structures. Review the measured distances.';
    else if (
      (!inA || !inB) &&
      (!centerComplete ||
        !complete(row.primary, aa) ||
        !complete(row.comparison, bb))
    )
      reason =
        'Missing heavy atoms could hide a contact. Absence is not assigned as a change.';
    const status: ContactStatus = reason
      ? 'Not Comparable'
      : inA && inB
        ? 'Retained'
        : inA
          ? 'Only In Protein 1'
          : 'Only In Protein 2';
    contacts.push({ ...row, before, after, status, reason });
    counts[status]++;
  }
  const warnings = [...fit.warnings];
  if (!reliableMapping)
    warnings.push(
      'Contact change labels require an unambiguous sequence mapping with at least 90% identity. The exploratory overlay is still shown.'
    );
  if (!centerComplete)
    warnings.push(
      'The selected site has missing or nonstandard heavy atoms. Observed distances are available, but missing contacts may be inconclusive.'
    );
  warnings.push(
    'These are geometric neighbors, not assigned hydrogen bonds or evidence of a functional effect. Differences near the threshold may reflect coordinate uncertainty.'
  );
  return {
    center: {
      primary: center.primary,
      comparison: center.comparison,
      displacement: center.distance,
    },
    cutoff,
    contacts,
    counts,
    warnings,
  };
}
