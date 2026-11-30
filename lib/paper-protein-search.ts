import { ACCESSION } from './protein-annotations';
import { pdbIdentifier, type PaperStructure } from './paper-structures';
import type { PaperBlock } from './paper-reader-types';

export const PROTEIN_STRUCTURE_PAGE_SIZE = 20;
export type ProteinStructureMatch = {
  entityId: string;
  structure: PaperStructure;
  name: string;
  organism: string;
  chains: string[];
  accessions: string[];
  mutation: string | null;
};
export type ProteinStructureResults = {
  query: string;
  organism: string;
  start: number;
  total: number;
  matches: ProteinStructureMatch[];
  partial: boolean;
};
export type ProteinNameSpan = { name: string; start: number; end: number };

// These are search shortcuts, not resolved biological entities. No species,
// mutation, or conformation is inferred from a symbol in prose.
export function proteinNameSpans(block: PaperBlock): ProteinNameSpan[] {
  if (block.kind === 'heading') return [];
  const symbols =
    /\b(?:[A-Z][a-z]{1,5}[A-Z][A-Za-z0-9]{0,5}|[A-Z]{2,5}[0-9]{1,3})\b/g;
  const spans: ProteinNameSpan[] = [];
  for (const match of block.text.matchAll(symbols)) {
    const name = match[0],
      start = match.index!,
      end = start + name.length;
    if (
      /^(?:AlphaFold\d*|ColabFold\d*|RoseTTAFold\d*|PyMOL|UniProt|InterPro|PubMed|GitHub|OpenMM|AF\d+|PDB\d+|PMC\d+|COVID\d+)$/i.test(
        name
      ) ||
      pdbIdentifier(name) ||
      block.mentions.some((m) => start < m.end && end > m.start) ||
      /(?:https?:\/\/|www\.)\S*$/.test(
        block.text.slice(Math.max(0, start - 200), start)
      )
    )
      continue;
    spans.push({ name, start, end });
    if (spans.length === 100) break;
  }
  return spans;
}

export function proteinStructureQuery(
  value: unknown,
  species: unknown = '',
  offset: unknown = 0
) {
  const clean = (input: unknown, required: boolean) => {
    if (
      typeof input !== 'string' ||
      input.length > 120 ||
      /[\u0000-\u001f\u007f]/.test(input)
    )
      throw new Error('Use a protein name or accession up to 120 characters.');
    const result = input.trim().replace(/\s+/g, ' ');
    if (
      (required && result.length < 2) ||
      (result && !/[\p{L}\p{N}]{2}/u.test(result))
    )
      throw new Error('Enter at least two letters or numbers.');
    return result;
  };
  const query = clean(value, true),
    organism = clean(species, false),
    start = Number(offset);
  if (
    !Number.isSafeInteger(start) ||
    start < 0 ||
    start > 10000 ||
    start % PROTEIN_STRUCTURE_PAGE_SIZE !== 0
  )
    throw new Error('Choose a valid results page.');
  const term = (attribute: string, operator: string, value: string) => ({
    type: 'terminal',
    service: 'text',
    parameters: { attribute, operator, value },
  });
  const id = query.toUpperCase();
  const nameQuery = ACCESSION.test(id)
    ? {
        type: 'group',
        logical_operator: 'and',
        nodes: [
          term(
            'rcsb_polymer_entity_container_identifiers.reference_sequence_identifiers.database_name',
            'exact_match',
            'UniProt'
          ),
          term(
            'rcsb_polymer_entity_container_identifiers.reference_sequence_identifiers.database_accession',
            'exact_match',
            id
          ),
        ],
      }
    : {
        type: 'group',
        logical_operator: 'or',
        nodes: [
          term(
            'rcsb_polymer_entity.rcsb_macromolecular_names_combined.name',
            'contains_phrase',
            query
          ),
          term(
            'rcsb_entity_source_organism.rcsb_gene_name.value',
            'exact_match',
            query
          ),
        ],
      };
  return {
    query,
    organism,
    start,
    body: {
      query: {
        type: 'group',
        logical_operator: 'and',
        nodes: [
          nameQuery,
          term(
            'entity_poly.rcsb_entity_polymer_type',
            'exact_match',
            'Protein'
          ),
          ...(organism
            ? [
                term(
                  'rcsb_entity_source_organism.ncbi_scientific_name',
                  'contains_words',
                  organism
                ),
              ]
            : []),
        ],
      },
      return_type: 'polymer_entity',
      request_options: {
        paginate: { start, rows: PROTEIN_STRUCTURE_PAGE_SIZE },
        results_content_type: ['experimental'],
      },
    },
  };
}
