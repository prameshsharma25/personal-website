import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ComparisonMode,
  ProteinComparisonResult,
} from './protein-comparison';
import {
  currentAlignment,
  alignmentPlan,
  type AlignmentRecord,
  type ComparisonEntry,
} from './protein-multiple';

/** Direct pair fits and overlay fits share one sequential worker queue. */
export function useProteinAlignments(
  entries: ComparisonEntry[],
  fixed: ComparisonEntry | undefined,
  mode: ComparisonMode,
  enabled: boolean,
  priorityId?: string
) {
  const cache = useRef(new Map<string, AlignmentRecord>());
  const plan = useMemo(() => alignmentPlan(entries, fixed), [entries, fixed]);
  const priority = useRef(priorityId);
  priority.current = priorityId;
  const [results, setResults] = useState(new Map<string, AlignmentRecord>());
  const [progress, setProgress] = useState<{
    id: string;
    key: string;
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
    const jobsById = new Map(plan.jobs.map((job) => [job.id, job]));
    for (const [id, record] of cache.current) {
      const job = jobsById.get(id);
      if (!job || !currentAlignment(record, job.fixed, job.moving, mode))
        cache.current.delete(id);
    }
    setResults(new Map(cache.current));
    async function run() {
      const waiting = new Map(
        plan.jobs
          .filter(
            (job) =>
              !currentAlignment(
                cache.current.get(job.id),
                job.fixed,
                job.moving,
                mode
              )
          )
          .map((job) => [job.id, job])
      );
      while (!disposed) {
        const job =
          waiting.get(priority.current || '') || waiting.values().next().value;
        if (!job) break;
        waiting.delete(job.id);
        const { id, fixed: target, moving } = job;
        const label = `${target.label} And ${moving.label}`;
        setProgress({ id: moving.id, key: id, message: `Aligning ${label}…` });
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
              const data = event.data;
              if (!data || typeof data !== 'object') {
                resolve({
                  error:
                    'The comparison worker returned an unreadable result. Retry this pair.',
                });
                return;
              }
              if (data.progress)
                setProgress({
                  id: moving.id,
                  key: id,
                  message: `${label}: ${data.progress}`,
                });
              else if (
                data.result &&
                Array.isArray(data.result.pairs) &&
                data.result.pairs.length >= 3 &&
                Number.isFinite(data.result.rmsd) &&
                data.result.rmsd >= 0 &&
                data.result.mode === mode &&
                data.result.primaryChain === target.chain &&
                data.result.comparisonChain === moving.chain
              )
                resolve({ result: data.result });
              else
                resolve({
                  error:
                    (typeof data.error === 'string' ? data.error : '') ||
                    'The comparison worker returned no alignment. Retry this pair.',
                });
            };
            worker.onerror = (event) => {
              event.preventDefault();
              resolve({
                error: 'The comparison worker stopped. Retry this alignment.',
              });
            };
            worker.onmessageerror = () =>
              resolve({
                error:
                  'The comparison result could not be read. Retry this pair.',
              });
            worker.postMessage({
              primary: target.input,
              primaryChain: target.chain,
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
        cache.current.set(id, { fixed: target, moving, mode, ...outcome });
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
  }, [plan, fixed, mode, enabled, retry]);
  const records = useMemo(
    () =>
      plan.jobs.flatMap((job) => {
        const record = results.get(job.id);
        return currentAlignment(record, job.fixed, job.moving, mode)
          ? [record!]
          : [];
      }),
    [plan, mode, results]
  );
  return {
    records,
    pairs: plan.pairs,
    progress,
    retry() {
      for (const [id, record] of cache.current)
        if (record.error) cache.current.delete(id);
      setResults(new Map(cache.current));
      setRetry((n) => n + 1);
    },
  };
}
