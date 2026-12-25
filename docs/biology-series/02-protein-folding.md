# What helps a protein fold?

Website lesson 02: `/resources/biology/protein-folding`. Public, indexable lesson included in the sitemap.

The lesson covers the peptide backbone, hydrophobic effect, hydrogen bonds, ionic interactions, van der Waals contacts, and disulfide bonds. Optional reading also introduces metal coordination, aromatic contacts, chaperones, and the balance between contact energies, solvent, and conformational freedom. The six topics are concepts to explore in any order, not a proposed folding pathway.

## Visual teaching approach

One measured structure (bovine pancreatic trypsin inhibitor, BPTI) provides a consistent setting. Readers can switch between the whole protein and selected atom pairs, drag to rotate, scroll or pinch to zoom, or toggle contact guides. Guides preserve the manually chosen view. Buttons and keyboard controls provide alternatives, and Reset View restores the initial framing after direct manipulation. A separate schematic lets readers compare distant, comfortably packed, and clashing atoms. It does not move atoms in the experimental structure or calculate energy.

Main explanations use short sentences. Technical names and scientific caveats appear in optional reading. Color has a text legend, the controls work with a keyboard, and every molecular scene has a coordinate-rendered still-image fallback. Views never rotate automatically.

## Coordinate provenance and selections

Source: [RCSB PDB 5PTI](https://www.rcsb.org/structure/5PTI), [Wlodawer et al. (1984)](https://doi.org/10.1016/S0022-2836(84)80006-6), joint X-ray and neutron refinement. Local file: `public/structures/folding/5PTI-chainA.pdb`. Protein heavy atoms from chain A, residues 1–58; alternate location A retained, alternate-location indicator cleared. Hydrogen/deuterium, water, ligands, and other atoms are omitted. No coordinates were invented or moved.

| Topic | Selection | Interpretation |
| --- | --- | --- |
| Peptide bond | Asp3 C–Phe4 N | One covalent link between adjacent residues; backbone atoms shown |
| Hydrophobic effect | Phe4, Phe22, Phe33, Phe45 side chains | Selected nonpolar groups, not a computed solvent-accessibility map |
| Hydrogen bond | Ala48 O–Met52 N | Helical i/i+4 donor–acceptor contact, approximately 2.83 Å; hydrogen omitted; dotted line connects heavy atoms |
| Charges | Asp50 OD1–Arg53 NH2 | Nearby oppositely charged groups, approximately 4.03 Å; not labeled a measured salt-bridge energy |
| Close packing | Phe22 CD2–Phe33 CD2 | Carbon contact at approximately 3.76 Å; the real aromatic pair also has contributions beyond a generic atom-pair illustration |
| Disulfide | Cys5 SG–Cys55 SG | Deposited SSBOND; additional disulfides are 14–38 and 30–51 |

The gold peptide/disulfide guides mark actual covalent connections. Dotted guides illustrate noncovalent contacts or nearby charged groups; they do not imply an additional covalent bond. Atom distances and short line guides are insufficient to infer an interaction's stabilizing free energy.

`data/protein-folding-contacts.json` stores positions copied from the local PDB. `lib/protein-folding.ts` supplies both the website renderer and the reproducible poster script, `scripts/render-folding-lesson.mjs`.

## Sources

- [Molecular Biology of the Cell: The Shape and Structure of Proteins](https://www.ncbi.nlm.nih.gov/books/NBK26830/)
- [The Cell: The Molecular Composition of Cells](https://www.ncbi.nlm.nih.gov/books/NBK9879/)
- [OpenStax Biology 2e: Proteins](https://openstax.org/books/biology-2e/pages/3-4-proteins)
- [Protein folding in membranes](https://pmc.ncbi.nlm.nih.gov/articles/PMC11115603/) for context-dependent environments and aromatic contributions

## Navigation

Resources → Lesson 02 → Explore What Helps Proteins Fold. Lesson 01 (amino acids) leads here. Lesson 02 links back to amino acids and forward to Lesson 03 (protein structure levels), with links to the Resources hub and amyloid analysis tool. The series remains website-only.
