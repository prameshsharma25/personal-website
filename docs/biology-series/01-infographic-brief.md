# Lesson 1 infographic concept

Status: archived static concepts. The current direction is a guided interactive visualization like the research section; see the [series brief](README.md). These images and prompts are preserved for design history.

Current direction: illustration first, with minimal text. The third version replaces the boxed teaching sections with one shared sequence and two large fold illustrations. Detailed definitions, interactions, the exercise, and citations remain in the accompanying article.

Current asset: [illustration-first version](assets/01-fold-switching-illustrated-v3.png), created with the built-in image-generation tool using the final prompt below. Earlier versions are preserved.

The graphic should explain the distinction between sequence, fold, and interactions. It should be readable as a standalone teaching aid and accompanied by the lesson's HTML explanation. It must not imply that all proteins switch folds, that the sequence mutates during the illustrated switch, or that the cartoons are experimental coordinates.

Generation method: built-in image-generation tool, using the following prompt. No CLI or API key is needed.

## Generation prompt

Use case: scientific-educational.
Asset type: polished portrait infographic concept for an undergraduate biology lesson on a personal research website.
Primary request: explain that the same amino-acid sequence can support distinct folds, using RfaH's C-terminal domain as a clearly labeled schematic example.
Style: precise editorial science illustration, clean linework, restrained dimensional shading on protein ribbons, spacious composition, highly legible typography. Beige background #fff7ed, blue outlines #1d5c9a, dark navy text #17334f. Teal and muted violet may distinguish the two fold states. No dark panels.
Composition: a portrait canvas, approximately 4:5, with a large title and three numbered horizontal zones. Keep all text comfortably inside the margins. Nothing overlaps. The first zone has one horizontal schematic amino-acid chain. Two separate branches lead downward to the second zone's two protein cartoons. On the left, show a simple connected two-helix hairpin. On the right, show a schematic small beta-barrel assembled from five broad beta-strand arrows with connecting loops. These are conceptual cartoons, not atomically accurate structures. Do not show a DNA helix, scissors, a sequence mutation, or a transition trajectory. The third zone is a concise takeaway and a question for the reader, not another molecular diagram.
Text, verbatim:
"BIOLOGY BEHIND THE WORK · 01"
"Same Sequence. Different Folds."
"Some proteins can adopt more than one folded structure."
"1  AMINO-ACID SEQUENCE"
"The order of amino acids stays the same."
"2  THREE-DIMENSIONAL FOLD"
"Alpha-helical hairpin"
"Beta-barrel"
"Example: RfaH’s C-terminal domain"
"3  BIOLOGICAL INTERACTIONS"
"Changing the fold changes which surfaces are available to bind."
"Think about it: would rotating a model change its fold?"
"Schematic illustration · Not atomic coordinates or a transition pathway"
"Pramesh Sharma · prameshsharma.com"
Constraints: render the supplied text accurately, without extra claims, numbers, charts, logos, decorative molecules, or invented data. The sequence is shared by the two fold examples. Use readable text and distinct labels rather than relying on color alone. Maintain generous space between all elements.

## Scientific sources for the accompanying caption

- [Burmann et al., Cell (2012)](https://doi.org/10.1016/j.cell.2012.05.042)
- [PDB 2OUG](https://www.rcsb.org/structure/2OUG)
- [PDB 2LCL](https://www.rcsb.org/structure/2LCL)

For a coordinate-based final figure, use the checked-in domain excerpts described in `docs/RFAH_AND_MOTION.md`; label the selections and experimental methods. Do not morph between their atom coordinates to imply a measured folding pathway.

## Revision prompt

Edit the first supplied image, the portrait infographic. The second supplied image is a teal alpha-helical RfaH domain rendered directly from PDB 2OUG, chain A residues 115–156. The third supplied image is a violet beta-fold RfaH domain rendered directly from PDB 2LCL, chain A residues 115–162, model 1. Use the two structure images as strict visual references for the molecular cartoons. The output remains a conceptual educational illustration, not an atomic-coordinate figure.

Preserve the first image's beige background, blue outlines, typography, overall layout, exact teaching text, numbered sections, footer, and generous spacing. Make only these corrections:

1. In the sequence row, remove every amino-acid letter and the ellipsis. Keep a single connected row of plain empty circular beads to represent a schematic sequence. Do not invent or add a sequence.
2. Replace the teal hairpin with the shape in the second reference, enlarged to fit the same illustration area. Preserve its two helical segments, one connecting loop at the top, and two separate free ends at the bottom. The protein chain is not a closed loop. Do not connect the bottom ends.
3. Replace the violet barrel cartoon with the actual folded-chain shape in the third reference, enlarged to fit its illustration area. Preserve the strand directions and loop connections from that reference; do not turn it into a regular symmetric cylinder with parallel upward arrows. Do not invent additional loops, crosslinks, or bonds.
4. The fork from the sequence panel must end in two arrows above the two molecular depictions, without crossing the section heading or any lettering. Keep both branches in the whitespace between the sequence panel and fold panel.

Keep the labels “Alpha-helical hairpin”, “Beta-barrel”, and “Example: RfaH’s C-terminal domain”. Keep the visible footer “Schematic illustration · Not atomic coordinates or a transition pathway”. Do not add new claims, annotations, sequence letters, or transitions. The goal is to correct scientific misrepresentations while retaining the established visual design.

## Coordinate references

The companion reference PNGs were rendered directly from the checked-in PDB excerpts with the locally hosted 3Dmol.js 3.0.0 viewer, using orthographic projection, cartoon ribbons, and a beige background. These images contain 42 residues (2OUG, chain A 115–156) and 48 residues (2LCL, chain A 115–162, first deposited NMR model). The shared 42-residue sequence is identical; the different displayed endpoints reflect the available experimental selections.

The generated infographic is a schematic informed by these references. The reference PNGs themselves preserve the deposited geometry and should accompany the article when an exact structure depiction is needed. The original concept is retained as `assets/01-fold-switching-concept-v1.png` for design history; its invented sequence letters and ribbon connectivity make it unsuitable for publication.

## Illustration-first revision prompt

Use case: scientific-educational image edit.
Asset: a website lesson illustration for undergraduates, approximately 4:5 portrait.
Primary request: substantially more illustrative and much less text than the current infographic. Let the images teach the idea.
Input images: image 1 is the existing infographic to redesign; image 2 is the coordinate-rendered alpha-helical RfaH domain and is the strict reference for the teal fold; image 3 is the coordinate-rendered beta RfaH domain and is the strict reference for the violet fold.

Replace the dense three-panel infographic with an airy editorial science illustration. Eliminate every numbered section, enclosing card, paragraph, teaching question, and pill-shaped label. Preserve the warm beige #fff7ed background, dark navy text, restrained blue linework, teal alpha state, and violet beta state. Give the two proteins beautiful dimensional ribbon shading and subtle hand-illustrated texture. Keep their geometry and connectivity faithful to their respective reference images. The two large proteins should dominate the composition, occupying roughly two-thirds of the image area.

Composition: a short title at the top, with the example name in smaller type underneath. Below it, a single gently curving strand of connected plain beads represents the shared amino-acid sequence. No letters and no implied exact residue count. Two slender blue branches lead from this single sequence to the two much larger protein illustrations arranged side by side in the lower area. Treat these as a comparison of two states: do not draw a transition arrow between the proteins, a folding movie, or invented intermediate forms. The alpha hairpin has one connecting loop and two separate free ends, never a closed loop. The beta depiction must follow the actual asymmetric reference shape, strand directions, and loop connectivity, not a generic symmetric cylinder. Do not decorate with extra molecules or imply binding contacts. Allow the asymmetric shapes to breathe, with clear space around every ribbon and label. Keep labels small and unboxed beneath each fold. No text over any structure.

Render only this text, with no additional words:
"Same sequence. Two folds."
"RfaH’s C-terminal domain"
"One amino-acid chain"
"Alpha-helical hairpin"
"Beta-barrel"
"Schematic · Not a transition pathway"

Maintain scientific identity and all free chain ends from the reference images. The conceptual bead chain and its branches are explanatory graphics, not an experimentally observed unfolding pathway. The illustrations must be the clear focal point; the text should take up very little space.
