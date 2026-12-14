import type { MolecularViewer } from './molecular-viewer';

export const aminoAcids = [
  {
    key: 'serine',
    name: 'Serine',
    code: 'SER',
    residue: 24,
    label: 'Water-friendly',
    symbol: 'OH',
    text: 'Its small OH group can make hydrogen bonds with water and other parts of a protein.',
  },
  {
    key: 'leucine',
    name: 'Leucine',
    code: 'LEU',
    residue: 8,
    label: 'Water-avoiding',
    symbol: 'C',
    text: 'Its branched, oily side chain often packs inside proteins that live in water.',
  },
  {
    key: 'lysine',
    name: 'Lysine',
    code: 'LYS',
    residue: 1,
    label: 'Usually positive',
    symbol: '+',
    text: 'Its long side chain usually ends with a positive charge. Nearby negative groups can attract it.',
  },
  {
    key: 'aspartate',
    name: 'Aspartate',
    code: 'ASP',
    residue: 52,
    label: 'Usually negative',
    symbol: '−',
    text: 'Its short side chain usually carries a negative charge. Charges depend on the surroundings.',
  },
  {
    key: 'glycine',
    name: 'Glycine',
    code: 'GLY',
    residue: 4,
    label: 'Extra small',
    symbol: 'H',
    text: 'Its side chain is just one hydrogen. Hydrogen atoms are not shown here, so you only see the backbone.',
  },
] as const;

export type AminoAcidKey = (typeof aminoAcids)[number]['key'];
export type AminoScene = 'chain' | 'sidechain' | 'function' | 'site';
export const lysozymeFile = '/tools/protein-annotations/1LYZ.pdb';
export const backboneAtoms = ['N', 'CA', 'C', 'O'];
export const aminoColors = {
  backbone: '#638398',
  sidechain: '#b55a08',
  secondSite: '#7650a8',
};

/** The lesson uses protein atoms from chain A, without waters or added hydrogens. */
export function lysozymeProtein(pdb: string) {
  return pdb
    .split('\n')
    .filter(
      (line) =>
        line.startsWith('ATOM  ') &&
        line[21] === 'A' &&
        [' ', 'A'].includes(line[16])
    )
    .join('\n');
}

export function aminoPoster(scene: AminoScene, selected: AminoAcidKey) {
  return `/images/biology/amino-${scene === 'sidechain' ? selected : scene}.webp`;
}

export function styleAminoModel(
  viewer: MolecularViewer,
  scene: AminoScene,
  selected: AminoAcidKey
) {
  const amino = aminoAcids.find((item) => item.key === selected)!;
  const atoms = (color: string) => ({
    stick: { radius: 0.18, color },
    sphere: { scale: 0.3, color },
  });
  viewer.setStyle({}, {});
  if (scene === 'chain' || scene === 'function') {
    viewer.setStyle(
      {},
      { cartoon: { color: '#91b6ba', thickness: 0.5, arrows: true } }
    );
  }
  if (scene === 'chain') {
    viewer.setStyle({ resi: amino.residue }, atoms(aminoColors.sidechain));
  } else if (scene === 'sidechain') {
    viewer.setStyle({ resi: amino.residue }, atoms(aminoColors.backbone));
    viewer.setStyle(
      { resi: amino.residue, not: { atom: backboneAtoms } },
      atoms(aminoColors.sidechain)
    );
  } else {
    viewer.setStyle({ resi: 35 }, atoms(aminoColors.sidechain));
    viewer.setStyle({ resi: 52 }, atoms(aminoColors.secondSite));
  }
}

export function frameAminoModel(
  viewer: MolecularViewer,
  scene: AminoScene,
  selected: AminoAcidKey,
  width: number,
  height: number
) {
  const amino = aminoAcids.find((item) => item.key === selected)!;
  const detail = scene === 'sidechain' || scene === 'site';
  viewer.zoomTo(
    scene === 'sidechain'
      ? { resi: amino.residue }
      : scene === 'site'
        ? { resi: [35, 52] }
        : {}
  );
  viewer.rotate(-25, 'y');
  viewer.rotate(15, 'x');
  viewer.zoom((detail ? 2.3 : 1.8) * Math.min(1, height / Math.max(1, width)));
}
