import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ComparisonMode,
  ProteinComparisonResult,
} from './protein-comparison';
import {
  currentAlignment,
  type AlignmentRecord,
  type ComparisonEntry,
} from './protein-multiple';

/** N minus one independent fits, one worker at a time. Never compose transforms. */
export function useProteinAlignments(
  entries: ComparisonEntry[],
  fixed: ComparisonEntry | undefined,
  mode: ComparisonMode,
  enabled: boolean
) {
  const cache = useRef(new Map<string, AlignmentRecord>());
  const [results, setResults] = useState(new Map<string, AlignmentRecord>());
  const [progress, setProgress] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!enabled || !fixed) {
      setProgress(null);
      return;
    }
    let disposed = false,
      worker: Worker | null = null,
      cancel: (() => void) | null = null;
    for (const [id, record] of cache.current) {
      const moving = entries.find((e) => e.id === id);
      if (!moving || !currentAlignment(record, fixed, moving, mode))
        cache.current.delete(id);
    }
    async function run() {
      for (const moving of entries.filter((e) => e.id !== fixed.id)) {
        if (disposed) break;
        if (currentAlignment(cache.current.get(moving.id), fixed, moving, mode))
          continue;
        setProgress({ id: moving.id, message: `Aligning ${moving.label}…` });
        const outcome = await new Promise<{
          result?: ProteinComparisonResult;
          error?: string;
        } | null>((resolve) => {
          cancel = () => resolve(null);
          try {
            worker = new Worker(
              new URL('./protein-comparison-worker.ts', import.meta.url)
            );
            worker.onmessage = (event) => {
              if (disposed) return;
              if (event.data.progress)
                setProgress({
                  id: moving.id,
                  message: `${moving.label}: ${event.data.progress}`,
                });
              else resolve(event.data);
            };
            worker.onerror = (event) => {
              event.preventDefault();
              resolve({
                error: 'The comparison worker stopped. Retry this alignment.',
              });
            };
            worker.postMessage({
              primary: fixed.input,
              primaryChain: fixed.chain,
              comparison: moving.input,
              comparisonChain: moving.chain,
              mode,
            });
          } catch {
            resolve({
              error: 'This browser could not start a local comparison worker.',
            });
          }
        });
        worker?.terminate();
        worker = null;
        cancel = null;
        if (disposed || !outcome) break;
        cache.current.set(moving.id, { fixed, moving, mode, ...outcome });
        setResults(new Map(cache.current));
      }
      if (!disposed) setProgress(null);
    }
    void run();
    return () => {
      disposed = true;
      worker?.terminate();
      cancel?.();
    };
  }, [entries, fixed, mode, enabled, retry]);
  const records = useMemo(
    () =>
      entries
        .map((moving) => {
          const record = results.get(moving.id);
          return fixed && currentAlignment(record, fixed, moving, mode)
            ? record
            : null;
        })
        .filter((record): record is AlignmentRecord => Boolean(record)),
    [entries, fixed, mode, results]
  );
  return {
    records,
    progress,
    retry() {
      for (const [id, record] of cache.current)
        if (record.error) cache.current.delete(id);
      setResults(new Map(cache.current));
      setRetry((n) => n + 1);
    },
  };
}
