import { ACCESSION } from './protein-annotations';
import {
  proteinSearchQuery,
  type ProteinSearchResults,
} from './protein-search';

export const PROTEIN_SEARCH_DEBOUNCE_MS = 150;
export const PROTEIN_SEARCH_CACHE_MS = 5 * 60 * 1000;
export const PROTEIN_SEARCH_CACHE_LIMIT = 100;

export function proteinSearchDelay(value: string) {
  return ACCESSION.test(value.trim().toUpperCase())
    ? 0
    : PROTEIN_SEARCH_DEBOUNCE_MS;
}

type SearchLease = {
  promise: Promise<ProteinSearchResults>;
  release: () => void;
};
type PendingSearch = {
  controller: AbortController;
  promise: Promise<ProteinSearchResults>;
  consumers: number;
};

// This singleton is shared by the inputs in one browser tab. Nothing is stored
// in localStorage or sent elsewhere; it reuses the site's existing search API.
export function createProteinSearchClient(
  fetcher: typeof fetch = fetch,
  now: () => number = () => Date.now()
) {
  const cache = new Map<
    string,
    { expires: number; data: ProteinSearchResults }
  >();
  const pending = new Map<string, PendingSearch>();
  const normalize = (value: string) => {
    const normalized = proteinSearchQuery(value);
    return { ...normalized, key: normalized.providerQuery.toLowerCase() };
  };
  const peek = (value: string): ProteinSearchResults | null => {
    const { key, query } = normalize(value);
    const hit = cache.get(key);
    if (!hit) return null;
    if (hit.expires <= now()) {
      cache.delete(key);
      return null;
    }
    cache.delete(key);
    cache.set(key, hit);
    return { ...hit.data, query };
  };
  return {
    peek,
    hasPending(value: string) {
      return pending.has(normalize(value).key);
    },
    acquire(value: string): SearchLease {
      const { key, query } = normalize(value);
      const cached = peek(value);
      if (cached) return { promise: Promise.resolve(cached), release() {} };
      let entry = pending.get(key);
      if (!entry) {
        const controller = new AbortController();
        const signal = AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(12000),
        ]);
        const created: PendingSearch = {
          controller,
          consumers: 0,
          promise: (async () => {
            const response = await fetcher(
              `/api/protein-annotations?kind=search&q=${encodeURIComponent(query)}`,
              { signal }
            );
            const body = await response.json();
            signal.throwIfAborted();
            if (!response.ok)
              throw new Error(
                body?.error || 'UniProt search is temporarily unavailable.'
              );
            if (!Array.isArray(body?.results))
              throw new Error('The search response could not be read.');
            const data: ProteinSearchResults = { query, results: body.results };
            cache.delete(key);
            cache.set(key, { expires: now() + PROTEIN_SEARCH_CACHE_MS, data });
            while (cache.size > PROTEIN_SEARCH_CACHE_LIMIT)
              cache.delete(cache.keys().next().value!);
            return data;
          })().finally(() => {
            // An aborted request may finish after a replacement has started.
            if (pending.get(key) === created) pending.delete(key);
          }),
        };
        pending.set(key, created);
        entry = created;
      }
      entry.consumers++;
      const subscribed = entry;
      let released = false;
      return {
        promise: subscribed.promise.then((data) => ({ ...data, query })),
        release() {
          if (released) return;
          released = true;
          subscribed.consumers--;
          if (!subscribed.consumers && pending.get(key) === subscribed) {
            pending.delete(key);
            subscribed.controller.abort();
          }
        },
      };
    },
  };
}

export const proteinSearchClient = createProteinSearchClient();
