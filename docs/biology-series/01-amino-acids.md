# How do tiny building blocks shape a protein?

Lesson 01: `/resources/biology/amino-acids`. Follow with Lesson 02, `/resources/biology/protein-folding`, then Lesson 03, `/resources/biology/protein-structure` and Lesson 04, `/resources/biology/fold-switching`. All four public lessons are indexable and included in the sitemap.

Three short scenes introduce a whole protein, the shared backbone and different side chains, and a real protein function. Readers can drag, zoom, reset, and use keyboard controls. Five selectable amino acids show size, water interactions, and typical charge. A short quiz distinguishes backbone from side chain.

## Structural provenance

The existing `public/tools/protein-annotations/1LYZ.pdb` provides hen egg-white lysozyme chain A, 129 residues. `lysozymeProtein` retains ATOM records from chain A and primary alternate locations. Water, other heteroatoms, and hydrogen atoms are not displayed. Coordinates are not moved to invent mutations or reactions.

| Example | Residue | Teaching point |
| --- | --- | --- |
| Serine | Ser24 | Polar OH group |
| Leucine | Leu8 | Branched nonpolar side chain |
| Lysine | Lys1 | Usually positive near neutral pH |
| Aspartate | Asp52 | Usually negative near neutral pH |
| Glycine | Gly4 | Hydrogen side chain; omitted hydrogen is explained |
| Catalytic pair | Glu35, Asp52 | Side chains help lysozyme cut sugar-chain bonds |

In the single-residue view, N, CA, C, and O are blue-gray; other heavy atoms are orange. Glycine therefore has no orange atoms. The whole-protein overview highlights Ser24. The function scene colors Glu35 orange and Asp52 purple. These colors identify components, not elements or calculated charge. Charges depend on pH and environment; the source section explicitly qualifies the labels.

The separate sugar-chain drawing is a schematic. No bound substrate or reaction pathway is claimed for the displayed 1LYZ structure. The residue selector compares different measured sites; it does not simulate substitutions. Changing an amino acid can affect shape or function, but the lesson does not claim every change is harmful.

Fallback images are rendered using `scripts/render-amino-lesson.mjs`, the same style and framing functions as the live model. They preserve the deposited coordinates and remain usable if WebGL fails.

## Sources

- [RCSB PDB 1LYZ](https://www.rcsb.org/structure/1LYZ)
- [EMBL-EBI: side-chain chemistry](https://www.ebi.ac.uk/training/online/courses/foundations-protein-structure/fundamentals-of-protein-composition/the-building-blocks-amino-acids/general-structure/)
- [The Cell: molecular composition](https://www.ncbi.nlm.nih.gov/books/NBK9879/)
- [Molecular Biology of the Cell: protein function](https://www.ncbi.nlm.nih.gov/books/NBK26911/)
- [PDB-101: lysozyme](https://pdb101.rcsb.org/motm/09)
