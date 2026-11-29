import {
  canonicalSite,
  evidenceSupportsSite,
  type PaperMentionProposal,
} from './paper-ai-output';
import {
  mappedPaperAnnotations,
  type PaperProteinInput,
} from './paper-annotations';
import type { PaperStructure } from './paper-structures';
import type { ReferenceProtein, Residue } from './protein-annotations';

export type PaperSiteMapping = {
  residues: Residue[];
  reason: string;
  missing: number;
};
const unresolved = (reason: string): PaperSiteMapping => ({
  residues: [],
  reason,
  missing: 0,
});
const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const containsName = (text: string, name: string) =>
  ` ${words(text)} `.includes(` ${words(name)} `);
function namesQuotedProtein(
  passage: string,
  evidence: string,
  protein: string
) {
  // The model sometimes quotes just the site. Accept its surrounding source
  // sentence, but never borrow a protein name from another sentence.
  for (
    let index = passage.indexOf(evidence);
    index >= 0;
    index = passage.indexOf(evidence, index + 1)
  ) {
    const before =
      passage
        .slice(0, index)
        .split(/[.!?\n]/)
        .at(-1) || '';
    const after = passage.slice(index + evidence.length).split(/[.!?\n]/)[0];
    if (containsName(before + evidence + after, protein)) return true;
  }
  return false;
}

/** Proposals are evidence, not coordinates. Resolve only against an identified chain
 * and an explicit numbering system. Never infer domain boundaries from the LLM. */
export function mapPaperSite({
  proposal,
  passage,
  input,
  structure,
  chainId,
  reference,
  numbering,
}: {
  proposal: PaperMentionProposal;
  passage: string;
  input: PaperProteinInput;
  structure: PaperStructure;
  chainId: string;
  reference: ReferenceProtein | null;
  numbering: 'reference' | 'author';
}): PaperSiteMapping {
  const chain = input.chains.find((c) => c.id === chainId);
  if (!chain) return unresolved('Choose an observed protein chain.');
  if (
    !proposal.evidence.trim() ||
    !passage.includes(proposal.evidence) ||
    !evidenceSupportsSite(proposal.site, proposal.evidence)
  )
    return unresolved(
      'The proposed site is not supported by an exact quote from this passage.'
    );
  if (
    words(proposal.protein).length < 3 ||
    !namesQuotedProtein(passage, proposal.evidence, proposal.protein)
  )
    return unresolved(
      'The source sentence does not explicitly name this protein.'
    );
  const proteins = structure.proteins.filter((p) => p.chains.includes(chainId));
  const linkedReference =
    reference &&
    proteins.some((p) => p.accessions.includes(reference.accession));
  const names = proteins.flatMap((p) => [p.name, ...p.accessions]);
  if (linkedReference) names.push(reference.name);
  const generic =
    /^(protein|domain|chain|subunit|enzyme|receptor|kinase|transcription|factor)$/i;
  if (
    generic.test(proposal.protein.trim()) ||
    !names.some((name) => containsName(name, proposal.protein))
  )
    return unresolved(
      'The protein name could not be matched to this chain. Check the structure and chain.'
    );
  const site = canonicalSite(proposal.site);
  if (!site) return unresolved('This site format is not supported yet.');
  // Numbers alone in PDB IDs, years, confidence values or counts are not sites.
  if (
    /^\d/.test(site) &&
    !new RegExp(
      `\\b(?:residues?|positions?|amino acids?)\\s+(?:at\\s+)?(?:numbers?\\s+)?${site.split('-')[0]}\\b`,
      'i'
    ).test(proposal.evidence)
  )
    return unresolved(
      'The quote does not identify this number as a residue position.'
    );
  let mapped: ReturnType<typeof mappedPaperAnnotations> | null = null;
  if (numbering === 'reference' || site === 'CTD' || site === 'NTD') {
    if (!linkedReference)
      return unresolved(
        'A linked UniProt reference is needed to map these positions.'
      );
    try {
      mapped = mappedPaperAnnotations(
        chain.residues,
        reference,
        input.paperSequences?.[chainId]
      );
    } catch {
      return unresolved('The reference sequence could not be mapped.');
    }
    if (!mapped.mapping.usable)
      return unresolved(
        'Reference mapping is uncertain. No automatic residue placement is available.'
      );
  }
  if (site === 'CTD' || site === 'NTD') {
    const pattern =
      site === 'CTD'
        ? /\bCTD\b|C[- ]terminal (?:domain|subdomain)/i
        : /\bNTD\b|N[- ]terminal (?:domain|subdomain)/i;
    const features = mapped!.features.filter(
      (f) =>
        /domain/i.test(f.annotation.category) &&
        pattern.test(f.annotation.description)
    );
    if (features.length !== 1)
      return unresolved(
        'A single verified domain boundary was not found in the reference annotations.'
      );
    return {
      residues: features[0].residues,
      missing: 0,
      reason: 'Domain boundaries come from the linked reference annotation.',
    };
  }
  const mutation = site.match(/^([A-Z])(\d+)([A-Z])$/);
  const [start, end] = mutation
    ? [Number(mutation[2]), Number(mutation[2])]
    : site.split('-').map(Number);
  const last = end ?? start;
  if (!start || last < start || last - start >= 2000)
    return unresolved('The residue range is invalid or too large.');
  const hits: Residue[] = [];
  let missing = 0;
  for (let n = start; n <= last; n++) {
    const matches = chain.residues.filter((r, index) =>
      numbering === 'reference'
        ? mapped!.mapping.positions[index] === n
        : r.number === String(n)
    );
    if (
      numbering === 'author' &&
      chain.residues.some((r) => new RegExp(`^${n}[A-Za-z]`).test(r.number))
    )
      return unresolved(
        'This author position has insertion codes. An exact reference mapping is needed.'
      );
    if (matches.length > 1)
      return unresolved('More than one residue matches this position.');
    if (!matches.length) {
      missing++;
      continue;
    }
    if (mutation && ![mutation[1], mutation[3]].includes(matches[0].letter))
      return unresolved(
        'The observed amino acid does not match the proposed substitution.'
      );
    hits.push(matches[0]);
  }
  return {
    residues: hits,
    missing,
    reason: !hits.length
      ? 'These residues are not observed in this model.'
      : numbering === 'reference'
        ? `Mapped Through UniProt ${reference!.accession}`
        : 'Using PDB Author Residue Numbers',
  };
}
