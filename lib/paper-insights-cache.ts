import { parsePaperInsights } from './paper-ai-output';
import {
  PAPER_OUTPUT_MAX_CHARACTERS,
  type PaperRuntime,
} from './paper-ai-runtime';
import type { PaperBlock } from './paper-reader-types';

// Bump when the model, prompt, or extraction contract changes. Coordinates and
// reference mappings are never cached: proposals are mapped against the open model.
export const INSIGHTS_CACHE_VERSION = 'qwen25-05b-changes-v2';
export const INSIGHTS_CACHE_STORAGE = 'paper-insights-results-v1';
export const INSIGHTS_CACHE_LIMIT = 10;
export const INSIGHTS_CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
export const INSIGHTS_CACHE_MAX_LENGTH = 350000;
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type InsightCacheEntry = {
  key: string;
  text: string;
  runtime: PaperRuntime;
  seconds: number;
  savedAt: number;
};
export const insightCacheKey = (
  paper: string,
  protein: string,
  passage: string
) => JSON.stringify([INSIGHTS_CACHE_VERSION, paper, protein, passage]);

export class PaperInsightsCache {
  private entries = new Map<string, InsightCacheEntry>();
  private loaded = false;
  private persistent = false;
  constructor(
    private storage: () => Storage | undefined,
    private now: () => number = Date.now
  ) {}
  private valid(entry: InsightCacheEntry) {
    if (
      !entry ||
      typeof entry.key !== 'string' ||
      entry.key.length > 10000 ||
      typeof entry.text !== 'string' ||
      entry.text.length > PAPER_OUTPUT_MAX_CHARACTERS ||
      !['webllm-gpu', 'wasm-cpu'].includes(entry.runtime) ||
      !Number.isFinite(entry.seconds) ||
      entry.seconds < 0 ||
      !Number.isFinite(entry.savedAt) ||
      entry.savedAt > this.now() ||
      this.now() - entry.savedAt >= INSIGHTS_CACHE_TTL
    )
      return false;
    try {
      const identity = JSON.parse(entry.key);
      if (
        !Array.isArray(identity) ||
        identity.length !== 4 ||
        identity[0] !== INSIGHTS_CACHE_VERSION ||
        identity
          .slice(1)
          .some(
            (value: unknown) => typeof value !== 'string' || !value.trim()
          ) ||
        identity[3].length > 3000
      )
        return false;
      parsePaperInsights(entry.text, identity[3]);
      return true;
    } catch {
      return false;
    }
  }
  private load() {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = this.storage()?.getItem(INSIGHTS_CACHE_STORAGE);
      if (!raw || raw.length > INSIGHTS_CACHE_MAX_LENGTH) return;
      const value = JSON.parse(raw);
      if (!Array.isArray(value) || value.length > INSIGHTS_CACHE_LIMIT) return;
      for (const entry of value)
        if (this.valid(entry)) this.entries.set(entry.key, entry);
      this.persistent = true;
    } catch {
      /* Storage may be blocked. The in-memory cache still works. */
    }
  }
  private save() {
    for (const [key, entry] of this.entries)
      if (!this.valid(entry)) this.entries.delete(key);
    while (this.entries.size > INSIGHTS_CACHE_LIMIT)
      this.entries.delete(this.entries.keys().next().value!);
    let serialized = JSON.stringify([...this.entries.values()]);
    while (serialized.length > INSIGHTS_CACHE_MAX_LENGTH) {
      this.entries.delete(this.entries.keys().next().value!);
      serialized = JSON.stringify([...this.entries.values()]);
    }
    try {
      const storage = this.storage();
      if (!storage) throw Error('Storage unavailable');
      if (this.entries.size)
        storage.setItem(INSIGHTS_CACHE_STORAGE, serialized);
      else storage.removeItem(INSIGHTS_CACHE_STORAGE);
      this.persistent = true;
    } catch {
      this.persistent = false;
    }
    return this.persistent;
  }
  get(key: string) {
    this.load();
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (!this.valid(entry)) {
      this.entries.delete(key);
      this.save();
      return null;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return { ...entry, persistent: this.persistent };
  }
  set(value: Omit<InsightCacheEntry, 'savedAt'>) {
    this.load();
    const entry = { ...value, savedAt: this.now() };
    if (!this.valid(entry)) return false;
    this.entries.delete(value.key);
    this.entries.set(value.key, entry);
    return this.save();
  }
  remove(key: string) {
    this.load();
    this.entries.delete(key);
    return this.save();
  }
}

// Lazily touches browser storage, never during server rendering.
export const paperInsightsCache = new PaperInsightsCache(() =>
  typeof window === 'undefined' ? undefined : window.localStorage
);

/** Keep a continuous excerpt around the clicked reference, not an unrelated
 * opening paragraph. The exact text remains visible and editable. */
export function insightExcerpt(
  block: PaperBlock | undefined,
  protein: string,
  mentionStart?: number
) {
  if (!block) return '';
  if (block.text.length <= 3000) return block.text;
  const anchor =
    mentionStart ?? block.mentions.find((m) => m.id === protein)?.start ?? 0;
  let start = Math.max(0, Math.min(anchor - 1000, block.text.length - 3000));
  let end = Math.min(block.text.length, start + 3000);
  if (start > 0) {
    const boundary = block.text.indexOf(' ', start);
    if (boundary >= start && boundary < anchor) start = boundary + 1;
  }
  if (end < block.text.length) {
    const boundary = block.text.lastIndexOf(' ', end);
    if (boundary > anchor) end = boundary;
  }
  return block.text.slice(start, end);
}
