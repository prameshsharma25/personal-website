import contacts from '../data/protein-folding-contacts.json';
import type { MolecularViewer } from './molecular-viewer';

export const foldingTopics = [
  {
    key: 'chain',
    label: 'The chain',
    term: 'Peptide bonds',
    title: 'First, the parts stay joined.',
    text: 'Strong bonds join amino acids into a chain. The chain can bend around other bonds along its backbone while these links stay intact.',
    hint: 'Look closer to find the link between two neighboring parts.',
    caption: 'Gold marks one peptide bond, between parts 3 and 4.',
    detail:
      'A peptide bond joins a carbon atom to a nitrogen atom. It is covalent: the atoms share electrons. The peptide unit is nearly flat; most backbone bending occurs at the bonds on either side of it.',
    residues: [3, 4],
  },
  {
    key: 'water',
    label: 'Water',
    term: 'The hydrophobic effect',
    title: 'Water helps shape the fold.',
    text: 'In water, oily parts of many proteins tend to tuck inside. This leaves less oily surface touching water. No new bond is needed.',
    hint: 'Turn the protein to look for the gold parts packed inside.',
    caption:
      'Gold marks selected water-avoiding side chains. Water is not drawn.',
    detail:
      'For many soluble proteins, burying nonpolar surface favors folding through changes in the protein and surrounding water. This is a solvent effect, not a special bond between oily groups. Not all nonpolar groups are buried. Membrane proteins face a different environment.',
    residues: [4, 22, 33, 45],
  },
  {
    key: 'hydrogen',
    label: 'Hydrogen bonds',
    term: 'Hydrogen bonds',
    title: 'Small attractions help hold a shape.',
    text: 'A hydrogen attached to nitrogen or oxygen can be attracted to another nearby atom. Many of these contacts help hold coils and sheets together.',
    hint: 'Find the blue nitrogen and red oxygen in the close-up.',
    caption:
      'A dotted guide marks a contact between parts 48 and 52. Hydrogen atoms are hidden.',
    detail:
      'The example joins the backbone carbonyl oxygen of Ala48 and the backbone amide nitrogen of Met52, four positions apart in an alpha helix. Their separation is about 2.83 Å. The guide is drawn between these heavy atoms; the hydrogen bond involves the N–H donor and oxygen acceptor. Direction and surrounding water matter.',
    residues: [48, 52],
  },
  {
    key: 'charges',
    label: 'Charges',
    term: 'Ionic interactions',
    title: 'Opposite charges can attract.',
    text: 'Some side chains carry a plus or minus charge. Opposite charges can attract; matching charges repel. Water and salt affect how strongly they interact.',
    hint: 'Compare the blue positive group and the red negative group.',
    caption: 'Nearby charged groups: Asp50 (−) and Arg53 (+).',
    detail:
      'An ionic interaction between oppositely charged groups is often called a salt bridge when they are close. This example shows nearby charged side chains, with a closest N–O separation of about 4.03 Å. The dotted line is an electrostatic guide, not a covalent bond or proof of stabilizing energy. Charge depends on pH and local surroundings.',
    residues: [50, 53],
  },
  {
    key: 'packing',
    label: 'Close contacts',
    term: 'Van der Waals interactions',
    title: 'A close fit helps. A clash does not.',
    text: 'Atoms have tiny, changing electrical patterns. These create weak attractions at close range. Push atoms too close and they strongly repel.',
    hint: 'Try the spacing activity below the model.',
    caption: 'Two nearby carbon atoms help parts 22 and 33 pack together.',
    detail:
      'London dispersion contributes to van der Waals attraction between atoms, including nonpolar ones. The highlighted carbons in Phe22 and Phe33 are about 3.76 Å apart. Many small contacts add up in a packed protein. At very short separations, electron-cloud overlap leads to strong repulsion. The spacing activity illustrates this idea; it does not calculate an energy or move the measured protein atoms.',
    residues: [22, 33],
  },
  {
    key: 'disulfide',
    label: 'Sulfur bridges',
    term: 'Disulfide bonds',
    title: 'Some proteins have extra links.',
    text: 'Two parts called cysteines can form a strong sulfur-to-sulfur bond. This can tie distant pieces of the chain together, like a small staple.',
    hint: 'Find the gold link. Then view the whole protein to see what it joins.',
    caption: 'A real disulfide bond connects cysteines 5 and 55.',
    detail:
      'Disulfides are covalent bonds formed by oxidation of two cysteine thiol groups. This protein has three: 5–55, 14–38, and 30–51. They can stabilize a fold and influence folding pathways. Many proteins have none; they are especially common in proteins secreted from cells. Reducing conditions can break them.',
    residues: [5, 55],
  },
] as const;

export type FoldingTopic = (typeof foldingTopics)[number]['key'];
export const foldingFile = '/structures/folding/5PTI-chainA.pdb';
const elementColors = {
  C: '#18867d',
  N: '#2769b4',
  O: '#c24746',
  S: '#bf870e',
};

/** Render measured coordinates; guides never change atomic positions. */
export function styleFoldingModel(
  scene: MolecularViewer,
  topic: FoldingTopic,
  close: boolean,
  guides: boolean
) {
  const info = foldingTopics.find((item) => item.key === topic)!;
  scene.setStyle({}, {});
  scene.removeAllShapes();
  if (!close || topic === 'water') {
    scene.setStyle(
      {},
      { cartoon: { color: '#83b2ad', thickness: 0.45, arrows: true } }
    );
  }
  if (topic === 'water') {
    if (guides)
      scene.setStyle(
        {
          chain: 'A',
          resi: [...info.residues],
          not: { atom: ['N', 'CA', 'C', 'O'] },
        },
        {
          sphere: { scale: 0.9, color: '#c58a17' },
          stick: { radius: 0.18, color: '#c58a17' },
        }
      );
    return;
  }
  scene.setStyle(
    {
      chain: 'A',
      resi: [...info.residues],
      ...(topic === 'chain' || topic === 'hydrogen'
        ? { atom: ['N', 'CA', 'C', 'O'] }
        : {}),
    },
    {
      stick: { radius: 0.18, colorscheme: elementColors },
      sphere: { scale: 0.27, colorscheme: elementColors },
    }
  );
  if (!guides) return;
  const pair = contacts[topic];
  pair.forEach((atom) =>
    scene.setStyle(
      { chain: 'A', resi: atom.resi, atom: atom.atom },
      {
        sphere: {
          scale: topic === 'packing' ? 0.8 : 0.45,
          colorscheme: elementColors,
        },
        stick: { radius: 0.18, colorscheme: elementColors },
      }
    )
  );
  const solid = topic === 'chain' || topic === 'disulfide';
  const point = (fraction: number) => ({
    x: pair[0].x + (pair[1].x - pair[0].x) * fraction,
    y: pair[0].y + (pair[1].y - pair[0].y) * fraction,
    z: pair[0].z + (pair[1].z - pair[0].z) * fraction,
  });
  for (let i = 0; i < (solid ? 1 : 7); i++) {
    scene.addCylinder({
      start: point(solid ? 0 : i / 7),
      end: point(solid ? 1 : (i + 0.45) / 7),
      radius: solid ? 0.16 : 0.075,
      color: solid ? '#b47d0c' : '#60469a',
      fromCap: 1,
      toCap: 1,
    });
  }
}

export function frameFoldingModel(
  scene: MolecularViewer,
  topic: FoldingTopic,
  close: boolean,
  width: number,
  height: number
) {
  const detail = close && topic !== 'water';
  const info = foldingTopics.find((item) => item.key === topic)!;
  scene.zoomTo(
    detail
      ? {
          chain: 'A',
          resi: [...info.residues],
          ...(topic === 'chain' || topic === 'hydrogen'
            ? { atom: ['N', 'CA', 'C', 'O'] }
            : {}),
        }
      : {}
  );
  scene.rotate(detail && topic === 'packing' ? 75 : -25, 'y');
  scene.rotate(15, 'x');
  scene.zoom(2.25 * Math.min(1, height / Math.max(1, width)) * 0.82);
}
