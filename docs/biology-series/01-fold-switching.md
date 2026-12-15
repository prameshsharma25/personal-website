# Same Sequence, Different Folds

Biology Behind the Work · Lesson 3 · Website-only editorial draft

This is companion reading. The primary lesson is now the [interactive walkthrough](../../pages/resources/biology/fold-switching.tsx), with simple explanations and a detailed protein comparison. The static illustration below is retained as an earlier concept.

**Learning goal:** distinguish a protein's amino-acid sequence from its fold, and explain why finding one structure may leave important biological questions unanswered.

Imagine opening two protein structures. They look different. Before deciding that something interesting has happened, ask a simple question: are you looking at different arrangements of the chain, or just different views of the same arrangement?

Rotate a model and its appearance changes. The protein's fold has not changed. Now imagine that a region organized into helices instead forms a barrel made from beta strands. That is a much deeper rearrangement.

Some proteins can make that kind of change without a change in their amino-acid sequence. This is the central idea behind **fold switching**, and one of the questions that connects directly to my work in computational biology. [Read the fold-switching review](https://doi.org/10.1002/pro.4596).

## Three terms to keep separate

**Sequence** is the order of amino acids in a protein chain. Replacing one amino acid changes that sequence.

**Secondary structure** describes local arrangements of the backbone, including alpha helices and beta sheets. In a ribbon drawing, helices often look like coils, while beta strands are commonly drawn as broad arrows.

**Fold** describes the larger three-dimensional organization of these structural elements. Fold switching involves a substantial rearrangement of secondary structure, its overall three-dimensional packing, or both. It is more than rotating a model or watching a small loop move. [Chakravarty, Schafer, and Porter, 2023](https://doi.org/10.1002/pro.4596).

## A real example: one domain of RfaH

RfaH is a bacterial protein involved in regulating gene expression. A **domain** is a structural unit within a protein; the example here concerns RfaH's C-terminal domain, rather than the whole protein changing in the same way.

In one state, that domain forms an alpha-helical hairpin and contacts RfaH's other domain. When released from those contacts during activation, it can adopt a beta-barrel fold. In the beta state it can bind ribosomal protein S10, helping connect transcription (making RNA from DNA) with translation (making protein from RNA). The rearrangement changes the interactions the domain can make. [Burmann and colleagues, Cell, 2012](https://doi.org/10.1016/j.cell.2012.05.042).

![One schematic amino-acid chain branches to two large ribbon illustrations of RfaH's C-terminal domain: a teal alpha-helical hairpin and a violet beta-barrel. Short labels identify the two folds. No transition pathway is shown.](assets/01-fold-switching-illustrated-v3.png)

*Fold switching changes the organization of the same protein sequence. RfaH's C-terminal domain provides an experimentally studied example. This infographic is schematic: the beads do not indicate the actual sequence or residue count, and the ribbons are illustrations informed by experimental structures. They do not show a transition pathway. Sources: [PDB 2OUG](https://www.rcsb.org/structure/2OUG), [PDB 2LCL](https://www.rcsb.org/structure/2LCL), and [Burmann et al. (2012)](https://doi.org/10.1016/j.cell.2012.05.042).*

You can examine the experimental structures through [PDB 2OUG](https://www.rcsb.org/structure/2OUG), which contains full-length RfaH in a crystal structure, and [PDB 2LCL](https://www.rcsb.org/structure/2LCL), an NMR structure of the isolated C-terminal domain. They come from different experimental contexts. Comparing them does not give us a movie of how the protein moved between states.

## Why this matters for computational work

A structure prediction gives us a model to inspect. For a protein that can adopt alternative folds, useful questions remain: does the model capture a relevant state, what alternatives might it miss, and what evidence would distinguish them?

A 2024 study tested several AlphaFold implementations on fold-switching proteins and found important limitations in recovering alternative structures. Its results also show why confidence scores need careful interpretation in this setting. These are findings from that study and its tested methods; they do not establish that every future prediction method will have the same limitations. [Chakravarty and colleagues, Nature Communications, 2024](https://pubmed.ncbi.nlm.nih.gov/39181864/).

My work involves building analysis pipelines and tools for examining protein predictions. Fold switching gives that work a concrete motivation: comparing models is more useful when we know what biological question the comparison is meant to answer.

You can [read about my research](https://prameshsharma.com/experience#research) or [explore protein annotations and conformations](https://prameshsharma.com/tools/protein-annotations). The [homepage RfaH viewer](https://prameshsharma.com/) uses experimental coordinates for the two domain examples described here.

## Try it: what changed?

Which description matches fold switching?

1. You rotate a ribbon model to see its opposite side.
2. You replace one amino acid and compare the resulting sequence with the original.
3. The same amino-acid sequence adopts substantially different arrangements of secondary structure.

**Answer:** 3. The first changes the viewpoint. The second changes the sequence; it may be a useful experiment, but by itself it does not demonstrate that one sequence supports multiple folds.

Now consider the two experimental RfaH structures. What additional evidence would you want before claiming to know the transition pathway or the proportion of molecules in each state?

**Takeaway:** sequence and fold are related, but one sequence can support more than one biologically relevant fold.

**Next planned lesson:** How to Read a Protein Structure.

## Experimental reference views

These companion views were rendered directly from deposited coordinates:

- [Alpha-helical domain view](assets/rfah-alpha-reference.png): PDB 2OUG, chain A, residues 115–156, cropped from full-length RfaH; X-ray diffraction, 2.10 Å resolution.
- [Beta-barrel domain view](assets/rfah-beta-reference.png): PDB 2LCL, chain A, residues 115–162; isolated C-terminal domain, solution NMR, first of 20 deposited models.

The shared 42-residue sequence matches between these selections. The beta view includes additional terminal residues resolved in that experiment; the alpha view omits unresolved residues. One NMR model is a member of an ensemble, not a claim that the domain has only one conformation.
