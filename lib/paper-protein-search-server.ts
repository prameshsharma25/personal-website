import { boundedPaperText, PaperRequestError } from './paper-structures-server';
import {
  normalizeStructure,
  pdbIdentifier,
  plainText,
  type ArchiveEntry,
} from './paper-structures';
import {
  proteinStructureQuery,
  type ProteinStructureResults,
  type ProteinStructureMatch,
} from './paper-protein-search';

export const PROTEIN_ENTITY_QUERY = `query($ids:[String!]!){polymer_entities(entity_ids:$ids){rcsb_id rcsb_polymer_entity{pdbx_description pdbx_mutation} entity_poly{rcsb_entity_polymer_type} rcsb_polymer_entity_container_identifiers{entry_id auth_asym_ids uniprot_ids} rcsb_entity_source_organism{ncbi_scientific_name} entry{rcsb_id struct{title} exptl{method} rcsb_entry_info{resolution_combined} rcsb_primary_citation{title pdbx_database_id_DOI pdbx_database_id_PubMed}}}}`;
type Entity = NonNullable<ArchiveEntry['polymer_entities']>[number] & {
  rcsb_id?: string;
  rcsb_polymer_entity?: { pdbx_description?: string; pdbx_mutation?: string };
  entity_poly?: { rcsb_entity_polymer_type?: string };
  entry?: ArchiveEntry;
};
export function normalizeProteinStructures(
  data: unknown,
  ids: string[]
): ProteinStructureMatch[] {
  const body = data as { data?: { polymer_entities?: (Entity | null)[] } };
  if (!Array.isArray(body?.data?.polymer_entities))
    throw new Error('Invalid structure records');
  const byId = new Map<string, ProteinStructureMatch>();
  for (const row of body.data.polymer_entities) {
    if (
      !row?.rcsb_id ||
      !ids.includes(row.rcsb_id) ||
      row.entity_poly?.rcsb_entity_polymer_type !== 'Protein'
    )
      continue;
    const entryId = pdbIdentifier(row.entry?.rcsb_id || '');
    if (
      !entryId ||
      `${entryId}_${row.rcsb_id.split('_').at(-1)}` !== row.rcsb_id
    )
      continue;
    try {
      const structure = normalizeStructure(
        { ...row.entry, polymer_entities: [row] },
        []
      );
      const protein = structure.proteins[0];
      const mutation = plainText(row.rcsb_polymer_entity?.pdbx_mutation).slice(
        0,
        1000
      );
      byId.set(row.rcsb_id, {
        entityId: row.rcsb_id,
        structure,
        name: protein.name,
        organism: protein.organism,
        chains: protein.chains,
        accessions: protein.accessions,
        mutation:
          mutation && !['?', '.', 'none', 'no'].includes(mutation.toLowerCase())
            ? mutation
            : null,
      });
    } catch {
      /* One malformed provider record does not discard valid matches. */
    }
  }
  return ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
}

export function createProteinStructureSearch(request: typeof fetch = fetch) {
  const cache = new Map<
    string,
    { at: number; value: ProteinStructureResults }
  >();
  const pending = new Map<string, Promise<ProteinStructureResults>>();
  async function json(url: string, body: object) {
    const response = await request(url, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 204) return null;
    return JSON.parse(await boundedPaperText(response, 2 * 1024 * 1024));
  }
  return async (
    value: unknown,
    species: unknown = '',
    offset: unknown = 0
  ): Promise<ProteinStructureResults> => {
    let input: ReturnType<typeof proteinStructureQuery>;
    try {
      input = proteinStructureQuery(value, species, offset);
    } catch (e) {
      throw new PaperRequestError(
        e instanceof Error ? e.message : 'Invalid search.',
        400
      );
    }
    const { query, organism, start } = input,
      key = JSON.stringify([
        query.toLowerCase(),
        organism.toLowerCase(),
        start,
      ]);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 15 * 60 * 1000) return hit.value;
    if (pending.has(key)) return pending.get(key)!;
    if (pending.size >= 8)
      throw new PaperRequestError(
        'Search is busy. Please try again shortly.',
        503
      );
    const work = (async () => {
      const result = await json(
        'https://search.rcsb.org/rcsbsearch/v2/query',
        input.body
      );
      if (
        result !== null &&
        (!Number.isSafeInteger(result.total_count) ||
          result.total_count < 0 ||
          (result.total_count > 0 && !Array.isArray(result.result_set)))
      )
        throw new Error('Invalid search response');
      const hits = result?.result_set || [];
      const ids: string[] = [
        ...new Set<string>(
          hits.slice(0, 20).flatMap((r: { identifier?: string }) => {
            const match =
              typeof r?.identifier === 'string' &&
              /^([1-9][A-Z0-9]{3}|pdb_[a-z0-9]{8})_([1-9][0-9]*)$/.exec(
                r.identifier
              );
            return match ? [r.identifier!] : [];
          })
        ),
      ];
      const records = ids.length
        ? await json('https://data.rcsb.org/graphql', {
            query: PROTEIN_ENTITY_QUERY,
            variables: { ids },
          })
        : null;
      const matches = records ? normalizeProteinStructures(records, ids) : [];
      const answer = {
        query,
        organism,
        start,
        total: result?.total_count || 0,
        matches,
        partial: matches.length !== hits.length || !!records?.errors?.length,
      };
      if (!answer.partial) {
        if (cache.size >= 64) cache.delete(cache.keys().next().value!);
        cache.set(key, { at: Date.now(), value: answer });
      }
      return answer;
    })().finally(() => pending.delete(key));
    pending.set(key, work);
    return work;
  };
}
