export type ArchiveEntry = {
  rcsb_id?: string;
  struct?: { title?: string };
  exptl?: { method?: string }[];
  rcsb_entry_info?: { resolution_combined?: number[] };
  rcsb_primary_citation?: {
    title?: string;
    pdbx_database_id_DOI?: string;
    pdbx_database_id_PubMed?: number;
  };
  polymer_entities?: {
    rcsb_polymer_entity?: { pdbx_description?: string };
    rcsb_polymer_entity_container_identifiers?: {
      auth_asym_ids?: string[];
      uniprot_ids?: string[];
    };
    rcsb_entity_source_organism?: { ncbi_scientific_name?: string }[];
  }[];
};
export const PAPER_STRUCTURE_LIMIT = 60;
export const PAPER_OPEN_LIMIT = 6;
export type PaperIdentifier = { kind: 'doi' | 'pmid'; value: string };
export type Paper = {
  title: string;
  doi: string | null;
  pmid: string | null;
  pmcid: string | null;
  authors: string[];
  journal: string;
  year: string;
  openAccess: boolean;
  fullTextLookupUnavailable?: boolean;
};
export type PaperRelation = {
  kind: 'primary' | 'mentioned';
  source: string;
  url: string;
};
export type PaperStructure = {
  id: string;
  title: string;
  methods: string[];
  resolution: number | null;
  proteins: {
    name: string;
    chains: string[];
    accessions: string[];
    organism: string;
  }[];
  citation: { title: string; doi: string | null; pmid: string | null };
  relations: PaperRelation[];
};
export type PaperStructures = {
  paper: Paper;
  structures: PaperStructure[];
  totalPrimary: number;
  totalMentioned: number;
  checks: {
    primary: 'complete' | 'unavailable';
    mentions: 'complete' | 'unavailable' | 'not_available';
  };
  truncated: boolean;
  unresolved: string[];
  warnings: string[];
  retrievedAt: string;
};
export function paperIdentifier(input: string): PaperIdentifier {
  let value = input.trim();
  if (!value || value.length > 400 || /[\u0000-\u001f\u007f]/.test(value))
    throw new Error('Enter a DOI or PubMed ID.');
  if (/^https?:\/\//i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error('Enter a valid DOI or PubMed link.');
    }
    if (url.username || url.password || url.port)
      throw new Error('Enter a DOI or PubMed link.');
    if (
      ['doi.org', 'www.doi.org', 'dx.doi.org'].includes(
        url.hostname.toLowerCase()
      )
    ) {
      try {
        value = decodeURIComponent(url.pathname.slice(1));
      } catch {
        throw new Error('The DOI link is not valid.');
      }
    } else if (
      url.hostname.toLowerCase() === 'pubmed.ncbi.nlm.nih.gov' &&
      /^\/\d{1,9}\/?$/.test(url.pathname)
    )
      value = url.pathname.replace(/\//g, '');
    else
      throw new Error(
        'Use a doi.org or PubMed link, or paste the identifier itself.'
      );
  }
  value = value.replace(/^(?:doi|pmid)\s*:\s*/i, '').trim();
  if (/^[1-9]\d{0,8}$/.test(value)) return { kind: 'pmid', value };
  // Literal DOI query only. Quotes and control characters cannot become search syntax.
  if (/^10\.\d{4,9}\/[^\s<>"\\#?]+$/i.test(value) && value.length <= 200)
    return { kind: 'doi', value: value.toLowerCase() };
  throw new Error(
    'Enter a DOI such as 10.1016/j.cell.2012.05.042 or a numeric PubMed ID.'
  );
}
export function pdbIdentifier(value: string): string | null {
  if (/^[1-9][a-z0-9]{3}$/i.test(value)) return value.toUpperCase();
  if (/^pdb_[a-z0-9]{8}$/i.test(value)) {
    const suffix = value.slice(4).toUpperCase();
    return /^0000[1-9][A-Z0-9]{3}$/.test(suffix)
      ? suffix.slice(4)
      : `pdb_${suffix.toLowerCase()}`;
  }
  return null;
}
export const paperUrl = (paper: Paper) =>
  paper.doi
    ? `https://doi.org/${encodeURI(paper.doi)}`
    : `https://pubmed.ncbi.nlm.nih.gov/${paper.pmid}/`;
export function displayPaperAuthor(name: string) {
  if (/^(?:Lauren(?:\s+L\.?)?\s+Porter|Porter\s+LL?\.?)$/i.test(name))
    return 'Dr. Lauren Porter';
  if (/^(?:Devlina\s+Chakravarty|Chakravarty\s+D\.?)$/i.test(name))
    return 'Dr. Devlina Chakravarty';
  return name;
}
export function plainText(value: unknown): string {
  return typeof value === 'string'
    ? value
        .replace(/<[^>]*>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .trim()
    : '';
}
/** Only explicit archive links in the article, excluding its bibliography.
 * Bare four-character words, figure filenames, and numeric years are not evidence. */
export function linkedPdbIds(xml: string): string[] {
  const content = xml.replace(/<ref-list\b[^>]*>[\s\S]*?<\/ref-list\s*>/gi, '');
  const ids = new Set<string>();
  // Some publishers print canonical PDB DOIs without making them hyperlinks.
  // These are explicit archive references, unlike bare four-character words.
  for (const match of content.matchAll(
    /\b10\.2210\/pdb([a-z0-9]{4}|_[a-z0-9]{8})\/pdb\b/gi
  )) {
    const value = match[1].startsWith('_') ? `pdb${match[1]}` : match[1];
    const id = pdbIdentifier(value);
    if (id) ids.add(id);
  }
  const links = content.matchAll(/(?:xlink:)?href\s*=\s*["']([^"']+)["']/gi);
  for (const [, href] of links) {
    let url: URL;
    try {
      url = new URL(plainText(href));
    } catch {
      continue;
    }
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port
    )
      continue;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    let candidate: string | undefined;
    if (host === 'rcsb.org')
      candidate =
        url.pathname.match(
          /^\/(?:structure|pdb\/explore\/explore\.do)\/([^/]+)\/?$/i
        )?.[1] ||
        (url.pathname === '/pdb/explore/explore.do'
          ? url.searchParams.get('structureId') || undefined
          : undefined);
    else if (host === 'doi.org' || host === 'dx.doi.org')
      candidate = url.pathname.match(
        /^\/10\.2210\/pdb([a-z0-9]{4}|_[a-z0-9]{8})\/pdb\/?$/i
      )?.[1];
    else if (host === 'ebi.ac.uk')
      candidate = url.pathname.match(/^\/pdbe\/entry\/pdb\/([^/]+)\/?$/i)?.[1];
    if (candidate?.startsWith('_')) candidate = `pdb${candidate}`;
    const id = candidate && pdbIdentifier(candidate);
    if (id) ids.add(id);
  }
  return [...ids];
}
export function normalizeStructure(
  entry: ArchiveEntry,
  relations: PaperRelation[]
): PaperStructure {
  const id = pdbIdentifier(String(entry?.rcsb_id || ''));
  if (!id)
    throw new Error('The archive returned an invalid structure identifier.');
  const citation = entry.rcsb_primary_citation || {};
  return {
    id,
    title: plainText(entry.struct?.title) || `Structure ${id}`,
    methods: (entry.exptl || [])
      .map((m) => plainText(m.method))
      .filter(Boolean),
    resolution:
      (entry.rcsb_entry_info?.resolution_combined || []).find(
        (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0
      ) ?? null,
    proteins: (entry.polymer_entities || []).filter(Boolean).map((p) => ({
      name: plainText(p.rcsb_polymer_entity?.pdbx_description) || 'Polymer',
      chains: (
        p.rcsb_polymer_entity_container_identifiers?.auth_asym_ids || []
      ).filter((c: unknown) => typeof c === 'string'),
      accessions: (
        p.rcsb_polymer_entity_container_identifiers?.uniprot_ids || []
      ).filter((a: unknown) => typeof a === 'string'),
      organism: [
        ...new Set(
          (p.rcsb_entity_source_organism || [])
            .map((s) => plainText(s.ncbi_scientific_name))
            .filter(Boolean)
        ),
      ].join(', '),
    })),
    citation: {
      title: plainText(citation.title),
      doi: plainText(citation.pdbx_database_id_DOI) || null,
      pmid: citation.pdbx_database_id_PubMed
        ? String(citation.pdbx_database_id_PubMed)
        : null,
    },
    relations,
  };
}
export function primaryCitationQuery(paper: Paper) {
  const nodes: object[] = [];
  if (paper.doi)
    nodes.push({
      type: 'terminal',
      service: 'text',
      parameters: {
        attribute: 'rcsb_primary_citation.pdbx_database_id_DOI',
        operator: 'exact_match',
        value: paper.doi,
      },
    });
  if (!paper.doi && paper.pmid)
    nodes.push({
      type: 'terminal',
      service: 'text',
      parameters: {
        attribute: 'rcsb_pubmed_container_identifiers.pubmed_id',
        operator: 'equals',
        value: Number(paper.pmid),
      },
    });
  return {
    query:
      nodes.length === 1
        ? nodes[0]
        : { type: 'group', logical_operator: 'or', nodes },
    return_type: 'entry',
    request_options: {
      paginate: { start: 0, rows: PAPER_STRUCTURE_LIMIT },
      sort: [{ sort_by: 'rcsb_id', direction: 'asc' }],
    },
  };
}
