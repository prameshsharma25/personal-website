import { articlePmcId, resolveFigureImages } from './paper-figures';
import { readArticle, abstractReading, verifyReading } from './paper-reader';
import {
  PAPER_STRUCTURE_LIMIT,
  linkedPdbIds,
  normalizeStructure,
  paperIdentifier,
  pdbIdentifier,
  plainText,
  primaryCitationQuery,
  type Paper,
  type ArchiveEntry,
  type PaperRelation,
  type PaperStructures,
} from './paper-structures';
export class PaperRequestError extends Error {
  constructor(
    message: string,
    public status = 502
  ) {
    super(message);
  }
}
export const STRUCTURE_QUERY = `query($ids:[String!]!) { entries(entry_ids:$ids) { rcsb_id struct { title } exptl { method } rcsb_entry_info { resolution_combined } rcsb_primary_citation { title pdbx_database_id_DOI pdbx_database_id_PubMed } polymer_entities { rcsb_polymer_entity { pdbx_description } rcsb_polymer_entity_container_identifiers { auth_asym_ids uniprot_ids } rcsb_entity_source_organism { ncbi_scientific_name } } } }`;
export async function boundedPaperText(response: Response, limit: number) {
  if (!response.ok)
    throw new PaperRequestError(
      response.status === 404
        ? 'The public record was not found.'
        : 'A public data provider is temporarily unavailable.',
      response.status === 404 ? 404 : 502
    );
  if (Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw new PaperRequestError(
      'The public record exceeds this tool’s size limit.',
      413
    );
  }
  const reader = response.body?.getReader();
  if (!reader)
    throw new PaperRequestError('The provider returned an empty record.');
  const decoder = new TextDecoder();
  let size = 0,
    text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new PaperRequestError(
          'The public record exceeds this tool’s size limit.',
          413
        );
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}
export function createPaperService(request: typeof fetch = fetch) {
  const cache = new Map<string, { at: number; data: PaperStructures }>();
  const pending = new Map<
    string,
    { work: Promise<PaperStructures>; refresh: boolean }
  >();
  async function text(url: string, limit = 2 * 1024 * 1024, body?: object) {
    const response = await request(url, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      headers: {
        Accept: url.endsWith('/fullTextXML')
          ? 'application/xml'
          : url.startsWith('https://pmc.ncbi.nlm.nih.gov/articles/')
            ? 'text/html'
            : url.endsWith('.cif')
              ? 'text/plain'
              : 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(
        limit === 4 * 1024 * 1024
          ? 25000
          : url.includes('/europepmc/')
            ? 15000
            : 10000
      ),
    });
    if (response.status === 204) return '';
    return boundedPaperText(response, limit);
  }
  const json = async (url: string, body?: object) =>
    JSON.parse((await text(url, 2 * 1024 * 1024, body)) || 'null');
  async function metadata(
    input: ReturnType<typeof paperIdentifier>
  ): Promise<Paper> {
    const query =
      input.kind === 'doi'
        ? `DOI:"${input.value}"`
        : input.kind === 'pmcid'
          ? `PMCID:${input.value}`
          : `EXT_ID:${input.value} AND SRC:MED`;
    let failed = false;
    try {
      const data = await json(
        `https://www.ebi.ac.uk/europepmc/webservices/rest/search?${new URLSearchParams({ query, format: 'json', resultType: 'core', pageSize: '5' })}`
      );
      if (!Array.isArray(data?.resultList?.result))
        throw new Error('Invalid metadata');
      const match = data.resultList.result.find(
        (r: { doi?: string; pmcid?: string; source?: string; id?: string }) =>
          input.kind === 'doi'
            ? r.doi?.toLowerCase() === input.value
            : input.kind === 'pmcid'
              ? r.pmcid?.toUpperCase() === input.value
              : r.source === 'MED' && r.id === input.value
      );
      if (match && plainText(match.title))
        return {
          title: plainText(match.title),
          doi: match.doi ? paperIdentifier(match.doi).value : null,
          pmid:
            match.source === 'MED' && /^\d+$/.test(match.id) ? match.id : null,
          pmcid: /^PMC\d+$/.test(match.pmcid) ? match.pmcid : null,
          authors: (match.authorList?.author || [])
            .map(
              (a: {
                fullName?: string;
                firstName?: string;
                lastName?: string;
                given?: string;
                family?: string;
                name?: string;
              }) =>
                plainText(
                  a.fullName || `${a.firstName || ''} ${a.lastName || ''}`
                )
            )
            .filter(Boolean),
          journal: plainText(match.journalInfo?.journal?.title),
          year: String(match.pubYear || ''),
          openAccess: match.isOpenAccess === 'Y',
          abstractText:
            typeof match.abstractText === 'string'
              ? match.abstractText
              : undefined,
        };
    } catch {
      failed = true;
    }
    if (input.kind === 'doi') {
      try {
        const { message: r } = await json(
          `https://api.crossref.org/works/${encodeURIComponent(input.value)}`
        );
        if (r?.DOI?.toLowerCase() !== input.value || !plainText(r?.title?.[0]))
          throw new Error('Mismatched DOI');
        return {
          title: plainText(r.title[0]),
          doi: input.value,
          pmid: null,
          pmcid: null,
          authors: (r.author || [])
            .map(
              (a: {
                fullName?: string;
                firstName?: string;
                lastName?: string;
                given?: string;
                family?: string;
                name?: string;
              }) => plainText(`${a.given || ''} ${a.family || a.name || ''}`)
            )
            .filter(Boolean),
          journal: plainText(r['container-title']?.[0]),
          year: String(r.published?.['date-parts']?.[0]?.[0] || ''),
          openAccess: false,
          fullTextLookupUnavailable: failed,
          abstractText: typeof r.abstract === 'string' ? r.abstract : undefined,
        };
      } catch (error) {
        if (!(error instanceof PaperRequestError && error.status === 404))
          failed = true;
      }
    }
    throw new PaperRequestError(
      failed
        ? 'Paper metadata is temporarily unavailable. Try this identifier again shortly.'
        : 'No paper was found for this identifier. Check the DOI, PubMed ID, or PMCID.',
      failed ? 502 : 404
    );
  }
  async function discover(
    input: ReturnType<typeof paperIdentifier>
  ): Promise<PaperStructures> {
    let paper = await metadata(input);
    let archiveLookupFailed = false;
    // DOI searches can return only a preprint record even when its full text is
    // indexed separately under a PMCID. Resolve only an exact archive identity.
    if (
      input.kind === 'doi' &&
      !paper.pmcid &&
      !paper.fullTextLookupUnavailable
    ) {
      try {
        const converted = await json(
          `https://pmc.ncbi.nlm.nih.gov/tools/idconv/api/v1/articles/?${new URLSearchParams({ ids: input.value, idtype: 'doi', format: 'json', tool: 'paper-structure-explorer' })}`
        );
        if (!Array.isArray(converted?.records))
          throw Error('Invalid archive mapping');
        const record = converted.records.find(
          (r: { doi?: string; pmcid?: string; live?: boolean | string }) =>
            typeof r.doi === 'string' &&
            r.doi.toLowerCase() === input.value &&
            typeof r.pmcid === 'string' &&
            /^PMC[1-9]\d{0,9}$/.test(r.pmcid) &&
            r.live !== false &&
            r.live !== 'false'
        );
        if (record) {
          const archived = await metadata({
            kind: 'pmcid',
            value: record.pmcid,
          });
          if (archived.doi !== input.value) throw Error('Archive DOI mismatch');
          paper = archived;
        }
      } catch {
        archiveLookupFailed = true;
      }
    }
    const sourceUrl = paper.pmcid
      ? `https://pmc.ncbi.nlm.nih.gov/articles/${paper.pmcid}/`
      : paper.doi
        ? `https://doi.org/${encodeURI(paper.doi)}`
        : `https://pubmed.ncbi.nlm.nih.gov/${paper.pmid}/`;
    let reading = abstractReading(paper.abstractText, sourceUrl);
    const hasPrimaryIdentifier = Boolean(paper.doi || paper.pmid);
    const [primary, mentions] = await Promise.allSettled([
      hasPrimaryIdentifier
        ? json(
            'https://search.rcsb.org/rcsbsearch/v2/query',
            primaryCitationQuery(paper)
          )
        : Promise.resolve(null),
      paper.pmcid && paper.openAccess
        ? text(
            `https://www.ebi.ac.uk/europepmc/webservices/rest/${paper.pmcid}/fullTextXML`,
            4 * 1024 * 1024
          )
        : Promise.resolve(null),
    ]);
    const warnings: string[] = [];
    const relations = new Map<string, PaperRelation[]>();
    let totalPrimary = 0,
      totalMentioned = 0;
    const checks: PaperStructures['checks'] = {
      primary: hasPrimaryIdentifier ? 'complete' : 'not_available',
      mentions: 'not_available',
    };
    if (archiveLookupFailed) {
      checks.mentions = 'unavailable';
      warnings.push(
        'Full text archive matching could not be completed. Refresh the paper to retry.'
      );
    }
    if (!hasPrimaryIdentifier) {
      warnings.push(
        'This PMC record has no DOI or PubMed ID for primary citation matching. Accessible full text links are still checked.'
      );
    }
    if (paper.fullTextLookupUnavailable) {
      checks.mentions = 'unavailable';
      warnings.push(
        'Europe PMC metadata is temporarily unavailable. Paper details came from Crossref; retry to check full text structure links.'
      );
    }
    if (
      primary.status === 'fulfilled' &&
      (primary.value === null ||
        (Array.isArray(primary.value?.result_set) &&
          Number.isInteger(primary.value?.total_count)))
    ) {
      totalPrimary = primary.value?.total_count || 0;
      for (const hit of primary.value?.result_set || []) {
        const id = pdbIdentifier(hit.identifier || '');
        if (id)
          relations.set(id, [
            {
              kind: 'primary',
              source: 'RCSB Primary Citation',
              url: `https://www.rcsb.org/structure/${id}`,
            },
          ]);
      }
    } else {
      checks.primary = 'unavailable';
      warnings.push(
        'Primary citation matching could not be completed. Retry the lookup to check deposited structures.'
      );
    }
    if (mentions.status === 'fulfilled' && mentions.value !== null) {
      if (
        /<article\b/i.test(mentions.value) &&
        /<\/article>/i.test(mentions.value)
      ) {
        checks.mentions = 'complete';
        try {
          reading = readArticle(mentions.value, sourceUrl);
        } catch {
          /* Keep the explicitly labeled abstract fallback. */
        }
        const ids = [
          ...new Set([
            ...linkedPdbIds(mentions.value),
            ...reading.blocks.flatMap((block) =>
              block.mentions.map((mention) => mention.id)
            ),
          ]),
        ];
        totalMentioned = ids.length;
        for (const id of ids)
          relations.set(id, [
            ...(relations.get(id) || []),
            {
              kind: 'mentioned',
              source: 'Europe PMC Article Reference',
              url: `https://europepmc.org/articles/${paper.pmcid}`,
            },
          ]);
      } else {
        checks.mentions = 'unavailable';
        warnings.push(
          'The article text could not be read. Only verified primary citation matches are shown.'
        );
      }
    } else if (mentions.status === 'rejected') {
      checks.mentions =
        mentions.reason instanceof PaperRequestError &&
        mentions.reason.status === 404
          ? 'not_available'
          : 'unavailable';
      if (checks.mentions === 'unavailable')
        warnings.push(
          'Full text lookup is temporarily unavailable. Retry to check structures linked in the article.'
        );
    }
    // Fetch only the canonical article page, once, while archive metadata loads.
    // Figure availability never prevents reading the paper or opening structures.
    const figureReading = reading;
    const figureLookup =
      articlePmcId(sourceUrl) &&
      reading.blocks.some((block) =>
        block.figure?.images.some((image) => !image.url)
      )
        ? text(sourceUrl)
            .then((html) => resolveFigureImages(figureReading, html))
            .catch(() => figureReading)
        : Promise.resolve(figureReading);
    const ids = [...relations.keys()].slice(0, PAPER_STRUCTURE_LIMIT);
    let structures: PaperStructures['structures'] = [],
      unresolved: string[] = [];
    if (ids.length) {
      try {
        const result = await json('https://data.rcsb.org/graphql', {
          query: STRUCTURE_QUERY,
          variables: { ids },
        });
        if (!Array.isArray(result?.data?.entries))
          throw new Error('Invalid archive response');
        structures = result.data.entries
          .filter(Boolean)
          .flatMap((entry: ArchiveEntry) => {
            const id = pdbIdentifier(String(entry.rcsb_id || ''));
            if (!id || !relations.has(id) || !ids.includes(id)) return [];
            try {
              const structure = normalizeStructure(entry, relations.get(id)!);
              if (
                structure.relations.some((r) => r.kind === 'primary') &&
                !(
                  (paper.doi &&
                    structure.citation.doi?.toLowerCase() ===
                      paper.doi.toLowerCase()) ||
                  (paper.pmid && structure.citation.pmid === paper.pmid)
                )
              ) {
                warnings.push(
                  `The primary citation for ${id} could not be verified. Check its archive record.`
                );
                return [];
              }
              return [structure];
            } catch {
              return [];
            }
          });
        structures = [...new Map(structures.map((s) => [s.id, s])).values()];
        if (result.errors?.length)
          warnings.push(
            'Some archive metadata could not be retrieved. Structure details may be incomplete.'
          );
        unresolved = ids.filter((id) => !structures.some((s) => s.id === id));
      } catch {
        unresolved = ids;
        warnings.push(
          'Structure metadata is temporarily unavailable. The paper was found; retry to load its structure cards.'
        );
      }
    }
    reading = await figureLookup;
    structures.sort(
      (a, b) =>
        Number(b.relations.some((r) => r.kind === 'primary')) -
          Number(a.relations.some((r) => r.kind === 'primary')) ||
        a.id.localeCompare(b.id)
    );
    return {
      paper,
      structures,
      totalPrimary,
      totalMentioned,
      checks,
      truncated:
        totalPrimary > PAPER_STRUCTURE_LIMIT ||
        relations.size > PAPER_STRUCTURE_LIMIT,
      unresolved,
      warnings,
      retrievedAt: new Date().toISOString(),
      reading: verifyReading(
        reading,
        structures.map((structure) => structure.id)
      ),
    };
  }
  return {
    async paper(
      value: string,
      { refresh = false }: { refresh?: boolean } = {}
    ) {
      let input: ReturnType<typeof paperIdentifier>;
      try {
        input = paperIdentifier(value);
      } catch (e) {
        throw new PaperRequestError(e.message, 400);
      }
      const key = `${input.kind}:${input.value}`,
        hit = cache.get(key);
      const running = pending.get(key);
      // Share fresh work, but never satisfy a refresh with an older lookup.
      if (running && (running.refresh || !refresh)) return running.work;
      if (!refresh && hit && Date.now() - hit.at < 3600000) return hit.data;
      if (refresh) cache.delete(key);
      const work = discover(input)
        .then((data) => {
          if (
            pending.get(key)?.work === work &&
            !data.warnings.length &&
            !data.unresolved.length &&
            data.checks.primary === 'complete' &&
            data.checks.mentions !== 'unavailable'
          ) {
            cache.delete(key);
            if (cache.size >= 60) cache.delete(cache.keys().next().value);
            cache.set(key, { at: Date.now(), data });
          }
          return data;
        })
        .finally(() => {
          if (pending.get(key)?.work === work) pending.delete(key);
        });
      pending.set(key, { work, refresh });
      return work;
    },
    async structure(value: string) {
      const id = pdbIdentifier(value);
      if (!id)
        throw new PaperRequestError('Enter a valid PDB identifier.', 400);
      const coordinates = await text(
        `https://files.rcsb.org/download/${id}.cif`,
        5 * 1024 * 1024
      );
      if (!/^data_/m.test(coordinates) || !coordinates.includes('_atom_site.'))
        throw new PaperRequestError(
          'The archive did not return usable structure coordinates.'
        );
      return {
        id,
        text: coordinates,
        name: `${id}.cif`,
        source: `https://www.rcsb.org/structure/${id}`,
      };
    },
  };
}
