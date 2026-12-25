# Biology Behind the Work

Working series brief · December 14, 2026

Audience: undergraduates exploring biology or research, with the main explanations simple enough for a fourth grader to follow. Publication: the personal website only. The current direction is a guided, interactive visualization modeled on the site's research section.

The lesson sequence is amino acids → folding interactions → protein structure levels → fold switching. Lessons 01, 02, and 04 use real experimental structures with direct dragging, wheel/pinch zoom, and keyboard controls. Lesson 03 uses a labeled conceptual walkthrough with interactive experimental structures. The public lessons are indexable and included in the sitemap. Start at Resources → Lesson 01. Canonical URLs live under `/resources/biology/`; the former `/biology/` lesson URLs permanently redirect to their corresponding new addresses. See [Lesson 01's implementation notes](01-amino-acids.md).

The series starts with a biological question, introduces the concepts needed to understand it, and connects them to Pramesh's publicly described work. A reader should finish each installment able to explain one idea and ask a better research question.

## Series sequence

| #   | Working title                                    | What the visualization teaches                                                          | Connection to the work                                     | Student activity                                                        |
| --- | ------------------------------------------------ | --------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| 1   | How Do Tiny Building Blocks Shape a Protein?     | Amino acids, side-chain properties, and a protein’s job                                 | Lysozyme and the annotation viewer                         | Compare five real residues and find the catalytic pair                  |
| 2   | What Helps a Protein Fold?                       | Peptide bonds, water, hydrogen bonds, charges, close packing, and disulfides            | Understanding contacts in structural models                | Inspect real contacts and compare atom spacing                          |
| 3   | Same Sequence, Different Folds                   | Sequence, fold, and binding surfaces; RfaH’s C-terminal domain                          | Fold switching and the existing RfaH viewer                | Compare the same residues in two experimental folds                     |
| 5   | How to Read a Protein Structure                  | What ribbons, helices, sheets, loops, and residue colors represent                      | Protein Annotation Explorer and structure comparison       | Identify a region, then inspect its annotations                         |
| 6   | What Does AlphaFold's Confidence Actually Mean?  | Separate predicted geometry, confidence, and experimental evidence                      | Interpreting predictions of alternative conformations      | Decide which claims a confidence-colored model can support              |
| 7   | What Can One Amino-Acid Change Teach Us?         | A controlled comparison: starting sequence, selected change, new prediction, comparison | CAAT and in silico mutagenesis                             | Design a comparison that tests a specific hypothesis about a model      |
| 8   | How Do You Compare Thousands of Protein Models?  | Rotation, structural comparison, clusters, outliers, and representative models          | Backbone Rigid Invariants, HDBSCAN, and structural medoids | Explain why a shortlist of near-duplicates can miss useful alternatives |
| 9   | What Makes an Amyloid Model Worth a Closer Look? | Assembly geometry, packing, and energetic evidence, with model confidence kept separate | Amyloid candidate analysis                                 | Compare two schematic candidates and identify missing evidence          |

Lesson 03, [What Are the Four Levels of Protein Structure?](/resources/biology/protein-structure), presents the lysozyme amino-acid sequence for primary structure, a labeled 2D helix/loop/beta-sheet drawing for secondary structure, an interactive ubiquitin structure for tertiary structure, and a four-chain hemoglobin model for quaternary structure. The protein models use bundled experimental PDB coordinates and the site's interactive molecular viewer.

A later branch can cover the NASA AMMPER work: individual yeast cells, radiation exposure, cell fates, and population-level readouts. Keep this as a separate arc so the first eight lessons build on one another.

## Repeatable lesson format

1. A concrete question and a brief explanation of why it matters.
2. A small glossary of terms used in the lesson.
3. A guided visualization with large illustrations, short HTML captions, and one idea per step.
4. A real, cited example.
5. A short connection to the publicly described research, with a relevant tool or project link.
6. A small exercise and an expandable answer.
7. A one-sentence takeaway, sources, and previous/next navigation.

Keep the main walkthrough to short, concrete sentences. Explain an unfamiliar word immediately, and put scientific names, selections, methods, and sources in an optional deeper-reading section. The longer article draft can provide companion reading. Preserve the distinction between established findings, model outputs, and open questions. Use firsthand framing only for work already described on the website; do not invent results or attribute published discoveries to the author.

## Visual direction

- Beige background, blue outlines, dark readable text, matching the website.
- Consistent accent colors for concepts; label everything so meaning does not depend on color.
- One primary idea per step, explained through large diagrams and short labels outside the visual. Use readable HTML text rather than words embedded in a bitmap.
- Follow the research section's guided-step pattern. Let readers choose the pace, turn real structures, and highlight matching parts. Avoid automatic scene changes or simulated folding paths.
- Conceptual illustrations carry a visible schematic label. Images of real structures should be rendered from the deposited coordinates and identify the domain, entry, and selection.
- Describe two observed states without drawing an unsupported transition pathway between them.
- Provide descriptive alt text and a text explanation; the bitmap is not the only place students can read the lesson.
- Keep illustrations in normal document flow. Reserve their dimensions and verify that figures, captions, exercises, and neighboring cards never overlap.

## Website placement

The lesson hub is `/resources`, with Lesson 01 at `/resources/biology/amino-acids`, Lesson 02 at `/resources/biology/protein-folding`, Lesson 03 at `/resources/biology/protein-structure`, and Lesson 04 at `/resources/biology/fold-switching`. Resources shows only available lessons; future topic ideas stay in these working notes rather than a public planning section. Each published lesson should link to the next available lesson, its relevant existing research/tool page, and the series hub. See [Lesson 02's implementation and scientific notes](02-protein-folding.md).

Standalone career and application guides are listed under Mentorship, with canonical URLs under `/mentorship/`. Resources remains dedicated to biology lessons. Mentorship also contains conversation options and the download/product cards. Existing download and purchase URLs retain Mentorship breadcrumbs. Substack essays remain in Posts.

Add discovery links from About → Research, the relevant tool pages, and Resources. Keep this series separate from Substack Essays. No Substack publication or automatic syndication is planned for these lessons.

## Fold-switching package (now Lesson 04)

- [Interactive lesson component](../../components/BiologyFoldLesson.tsx)
- [Lesson page](../../pages/resources/biology/fold-switching.tsx)
- Preview screenshots: [desktop](assets/interactive-lesson-desktop.png) and [mobile](assets/interactive-lesson-mobile.png)
- [Companion article draft](01-fold-switching.md)
- [Earlier static infographic](assets/01-fold-switching-illustrated-v3.png)
- [Archived infographic brief and generation prompts](01-infographic-brief.md)
- Coordinate-rendered references: [alpha-helical domain](assets/rfah-alpha-reference.png) and [beta-barrel domain](assets/rfah-beta-reference.png)

The fold-switching lesson replaces the static infographic as the main teaching experience. Earlier images and prompts remain available for design history; the first generated concept is marked unsuitable for publication in the brief. The interactive comparison uses the research section's existing molecular renderer and experimental coordinate files. The orange selection identifies residues 117–130 in both states. Still images remain available if the 3D viewer cannot load.

The companion article develops the scientific background. The interactive lesson uses plain-language labels, a bead activity, keyboard-operable model controls, a two-answer question with feedback, and optional sources. Browser checks cover all four steps at 320, 390, 768, and 1440 pixels, verify actual rendered rotation, and check the fallback when the 3D library is unavailable. Direct manipulation also works in both lesson previews on Resources and the shared research visuals. Arrow keys rotate a focused model, +/− zoom, and Home restores its view. Highlight changes preserve the reader's camera position; Reset View also works after dragging when the button rotation count is already zero.
