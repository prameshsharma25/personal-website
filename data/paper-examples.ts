export const RFAH_DOI = '10.1016/j.cell.2012.05.042';
export const paperExamples = [
  {
    id: RFAH_DOI,
    title: 'RfaH Changes Its Fold',
    byline: 'Burmann And Colleagues · 2012',
    description:
      'A deposited structure and a guided comparison of two experimentally observed states.',
  },
  {
    id: '10.1038/s41467-023-38519-0',
    title: 'An Evolutionary Pathway Between Folds',
    byline: 'Dr. Lauren Porter’s Lab · 2023',
    description: 'Explore the structures linked in the FixJ and KdpE study.',
  },
  {
    id: '10.1038/s41467-025-60759-5',
    title: 'Alternative Conformations With AlphaFold2',
    byline: 'Dr. Lauren Porter’s Lab · 2025',
    description:
      'Find experimental structures referenced in the sequence association study.',
  },
];
export const rfahSteps = [
  {
    title: 'The Helical State',
    ids: ['2OUG'],
    description:
      'Inspect the observed C terminal domain from full length RfaH, chain A, residues 115 to 156. This domain forms an alpha helical hairpin in the deposited structure.',
    source: 'https://www.rcsb.org/structure/2OUG',
    label: 'Earlier Experimental Structure · 2OUG',
  },
  {
    title: 'The Beta Barrel State',
    ids: ['2LCL'],
    description:
      'Inspect the isolated C terminal domain in its beta barrel conformation. This view uses the first NMR model from 2LCL, the structure deposited with the 2012 Cell paper.',
    source: 'https://www.rcsb.org/structure/2LCL',
    label: 'Structure From This Paper · 2LCL',
  },
  {
    title: 'Compare The Two States',
    ids: ['2OUG', '2LCL'],
    description:
      'Align the two domain structures and inspect their secondary structure and residue differences. These are observed end states. The overlay does not show a measured folding pathway or imply a strong structural match.',
    source: 'https://doi.org/10.1016/j.cell.2012.05.042',
    label: 'Read The Study',
  },
];
