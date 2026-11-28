import { ACCESSION } from './protein-annotations';

export const PROTEIN_SEARCH_LIMIT = 10;
export const PROTEIN_SEARCH_MAX_LENGTH = 120;
export type ProteinSearchMatch = {
  accession: string;
  entry: string;
  name: string;
  genes: string[];
  organism: string;
  length: number | null;
  reviewed: boolean;
};
export type ProteinSearchResults = {
  query: string;
  results: ProteinSearchMatch[];
};

export function proteinSearchQuery(value: string) {
  if (
    typeof value !== 'string' ||
    value.length > PROTEIN_SEARCH_MAX_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(value)
  )
    throw new Error(
      'Use a protein name, gene, organism, or accession up to 120 characters.'
    );
  const query = value.trim().replace(/\s+/g, ' ');
  const tokens = query.match(/[\p{L}\p{N}_-]+/gu) || [];
  if (query.length < 2 || !tokens.some((t) => /[\p{L}\p{N}]{2}/u.test(t)))
    throw new Error('Enter at least two letters or numbers to search UniProt.');
  const id = query.toUpperCase();
  let providerQuery: string;
  if (ACCESSION.test(id)) providerQuery = `accession:${id}`;
  else if (/^[A-Z0-9]+_[A-Z0-9]+$/.test(id)) providerQuery = `id:${id}`;
  else
    providerQuery = tokens
      .map((token, i) => {
        const escaped = token.replace(/-/g, '\\-');
        return `"${escaped}"${i === tokens.length - 1 && token.length >= 3 ? '*' : ''}`;
      })
      .join(' AND ');
  return { query, providerQuery };
}

const text = (value: unknown, max = 500) =>
  typeof value === 'string' ? value.slice(0, max) : '';
type SearchEntry = {
  primaryAccession?: string;
  uniProtkbId?: string;
  entryType?: string;
  proteinDescription?: {
    recommendedName?: { fullName?: { value?: string } };
    submissionNames?: { fullName?: { value?: string } }[];
    alternativeNames?: { fullName?: { value?: string } }[];
  };
  genes?: {
    geneName?: { value?: string };
    orderedLocusNames?: { value?: string }[];
  }[];
  organism?: { scientificName?: string; commonName?: string };
  sequence?: { length?: number };
};
export function normalizeProteinSearch(
  data: unknown,
  query: string
): ProteinSearchResults {
  const entries = (data as { results?: SearchEntry[] })?.results;
  if (!Array.isArray(entries))
    throw new Error('UniProt returned an unreadable search response.');
  const results: ProteinSearchMatch[] = [];
  const seen = new Set<string>();
  for (const row of entries) {
    if (
      !row ||
      !ACCESSION.test(row.primaryAccession || '') ||
      seen.has(row.primaryAccession)
    )
      continue;
    const description = row.proteinDescription;
    const name = text(
      description?.recommendedName?.fullName?.value ||
        description?.submissionNames?.[0]?.fullName?.value ||
        description?.alternativeNames?.[0]?.fullName?.value
    );
    const organism = text(row.organism?.scientificName);
    if (
      !name ||
      !organism ||
      ![
        'UniProtKB reviewed (Swiss-Prot)',
        'UniProtKB unreviewed (TrEMBL)',
      ].includes(row.entryType)
    )
      continue;
    const common = text(row.organism?.commonName, 120);
    const genes = Array.isArray(row.genes)
      ? row.genes
          .slice(0, 8)
          .map((g) =>
            text(g?.geneName?.value || g?.orderedLocusNames?.[0]?.value, 80)
          )
          .filter(Boolean)
      : [];
    results.push({
      accession: row.primaryAccession,
      entry: text(row.uniProtkbId, 100),
      name,
      genes,
      organism: common ? `${organism} (${common})` : organism,
      length:
        Number.isSafeInteger(row.sequence?.length) && row.sequence.length > 0
          ? row.sequence.length
          : null,
      reviewed: row.entryType === 'UniProtKB reviewed (Swiss-Prot)',
    });
    seen.add(row.primaryAccession);
    if (results.length === PROTEIN_SEARCH_LIMIT) break;
  }
  return { query, results };
}
