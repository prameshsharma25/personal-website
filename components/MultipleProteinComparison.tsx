import { useEffect, useMemo, useRef, useState } from 'react';
import {
  comparisonReport,
  type ComparisonMode,
  type ComparisonReport,
  type ProteinComparisonResult,
} from '../lib/protein-comparison';
import {
  proteinColor,
  alignmentKey,
  alignmentPlan,
  type AlignmentRecord,
  type ComparisonEntry,
  type ComparisonEvidence,
} from '../lib/protein-multiple';
import { useProteinAlignments } from '../lib/use-protein-alignments';
import MultipleProteinViewer from './MultipleProteinViewer';
import ProteinComparison from './ProteinComparison';
import styles from '../styles/ProteinComparison.module.css';

export default function MultipleProteinComparison({
  entries,
  enabled,
  evidence,
  inspectionId,
  selected,
  focus,
  onInspect,
  onPick,
  onReport,
}: {
  entries: ComparisonEntry[];
  enabled: boolean;
  evidence: Record<string, ComparisonEvidence>;
  inspectionId: string;
  selected: Set<string>;
  focus: number;
  onInspect: (id: string) => void;
  onPick: (id: string, key: string, add: boolean) => void;
  onReport: (report: ComparisonReport | null) => void;
}) {
  const [referenceId, setReferenceId] = useState('primary');
  const [mode, setMode] = useState<ComparisonMode>('structure');
  const [hidden, setHidden] = useState<string[]>([]);
  const [detailKey, setDetailKey] = useState('');
  const fixed = entries.find((e) => e.id === referenceId) || entries[0];
  const pairs = useMemo(() => alignmentPlan(entries).pairs, [entries]);
  const pair =
    pairs.find(
      (p) =>
        p.id === detailKey &&
        (p.fixed.id === fixed?.id || p.moving.id === fixed?.id)
    ) ||
    pairs.find((p) => p.fixed.id === fixed?.id || p.moving.id === fixed?.id);
  const moving =
    pair && (pair.fixed.id === fixed?.id ? pair.moving : pair.fixed);
  const detailJob = fixed && moving ? alignmentKey(fixed.id, moving.id) : '';
  const { records, progress, retry } = useProteinAlignments(
    entries,
    fixed,
    mode,
    enabled,
    detailJob
  );
  const recordMap = useMemo(
    () =>
      new Map(records.map((r) => [alignmentKey(r.fixed.id, r.moving.id), r])),
    [records]
  );
  const referenceRecords = records.filter((r) => r.fixed.id === fixed?.id);
  const available = referenceRecords.filter((r) => r.result);
  const detail = recordMap.get(detailJob);
  const pairRows = pairs.map((p) => ({ ...p, record: recordMap.get(p.id) }));
  const pairCompleted = pairRows.filter((p) => p.record?.result).length;
  const pairFailed = pairRows.filter((p) => p.record?.error).length;
  const chartInspection = inspectionId === moving?.id ? moving.id : fixed?.id;
  const previousScene = useRef<
    (ComparisonEntry & { result: ProteinComparisonResult | null })[]
  >([]);
  const scene = useMemo(() => {
    const next = fixed
      ? [
          { ...fixed, result: null },
          ...entries
            .filter((e) => e.id !== fixed.id)
            .flatMap((entry) => {
              const result = recordMap.get(
                alignmentKey(fixed.id, entry.id)
              )?.result;
              return result ? [{ ...entry, result }] : [];
            }),
        ]
      : [];
    // A completed pair that does not affect the overlay must not rebuild WebGL.
    const previous = previousScene.current;
    if (
      next.length === previous.length &&
      next.every(
        (entry, i) =>
          entry.id === previous[i].id &&
          entry.input === previous[i].input &&
          entry.chain === previous[i].chain &&
          entry.result === previous[i].result
      )
    )
      return previous;
    previousScene.current = next;
    return next;
  }, [fixed, entries, recordMap]);
  useEffect(() => {
    if (fixed && referenceId !== fixed.id) setReferenceId(fixed.id);
    if (detailKey !== (pair?.id || '')) setDetailKey(pair?.id || '');
  }, [fixed, pair, referenceId, detailKey]);
  useEffect(() => {
    if (!detail?.result) onReport(null);
  }, [detail, onReport]);
  // A successful new alignment should not reset an existing protein's visibility.
  useEffect(() => {
    setHidden((old) => old.filter((id) => entries.some((e) => e.id === id)));
  }, [entries]);
  if (!fixed) return <p>Add structures above to start the comparison.</p>;
  const completed = available.length,
    failed = referenceRecords.filter((r) => r.error).length;
  const describe = (entry: ComparisonEntry) => ({
    id: entry.id,
    label: entry.label,
    name: entry.input.name,
    chain: entry.chain,
  });
  const reportFor = (record: AlignmentRecord) =>
    comparisonReport(
      record.fixed.input,
      record.moving.input,
      record.result!,
      evidence[record.fixed.id]?.reference || null,
      evidence[record.fixed.id]?.mapping || null,
      evidence[record.moving.id]?.reference || null,
      evidence[record.moving.id]?.mapping || null
    );
  function download() {
    const document = {
      schema: 'multiple-protein-comparison-2.0',
      exportedAt: new Date().toISOString(),
      reference: describe(fixed),
      mode,
      method:
        'Direct independent pairwise alignments, not a joint multiple alignment. Pair reports use the lower numbered protein as the fixed structure. Directed fits to the overlay reference are included separately. No pair is inferred through a third protein.',
      summary: {
        total: pairs.length,
        completed: pairCompleted,
        failed: pairFailed,
        pending: pairs.length - pairCompleted - pairFailed,
        complete: pairCompleted === pairs.length,
      },
      overlaySummary: {
        total: entries.length - 1,
        completed,
        failed,
        pending: entries.length - 1 - completed - failed,
      },
      structures: entries.map((entry) => ({
        ...describe(entry),
        status:
          entry.id === fixed.id
            ? 'reference'
            : recordMap.get(alignmentKey(fixed.id, entry.id))?.result
              ? 'aligned'
              : recordMap.get(alignmentKey(fixed.id, entry.id))?.error
                ? 'failed'
                : 'pending',
      })),
      comparisons: pairRows
        .filter((p) => p.record?.result)
        .map((p) => ({
          id: p.id,
          primaryId: p.fixed.id,
          comparisonId: p.moving.id,
          primaryLabel: p.fixed.label,
          comparisonLabel: p.moving.label,
          report: reportFor(p.record!),
        })),
      pairStates: pairRows.map((p) => ({
        id: p.id,
        primary: describe(p.fixed),
        comparison: describe(p.moving),
        status: p.record?.result
          ? 'complete'
          : p.record?.error
            ? 'failed'
            : 'pending',
        error: p.record?.error || null,
      })),
      referenceAlignments: available.map((r) => ({
        id: r.moving.id,
        label: r.moving.label,
        report: reportFor(r),
      })),
      errors: pairRows
        .filter((p) => p.record?.error)
        .map((p) => ({
          id: p.id,
          primaryId: p.fixed.id,
          comparisonId: p.moving.id,
          error: p.record!.error,
        })),
      overlayErrors: referenceRecords
        .filter((r) => r.error)
        .map((r) => ({ id: r.moving.id, error: r.error })),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(document, null, 2)], {
        type: 'application/json',
      })
    );
    const link = window.document.createElement('a');
    link.href = url;
    link.download = 'multiple-protein-comparison.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div
      className={styles.comparison}
      aria-label="Multiple Protein Structure Comparison"
    >
      <div className={styles.setup}>
        <h3>Align To A Common Reference</h3>
        <p>
          Every structure is fitted independently to the selected reference.
          Inspect each protein’s own sequence and annotations while viewing the
          shared overlay.
        </p>
        <div className={styles.multiSettings}>
          <label>
            Alignment Reference
            <select
              value={fixed.id}
              onChange={(e) => {
                const id = e.target.value;
                setReferenceId(id);
                const nextPair =
                  pairs.find(
                    (p) =>
                      p.id === pair?.id &&
                      (p.fixed.id === id || p.moving.id === id)
                  ) ||
                  pairs.find((p) => p.fixed.id === id || p.moving.id === id);
                setDetailKey(nextPair?.id || '');
                setHidden((old) =>
                  old.filter(
                    (hiddenId) =>
                      hiddenId !== id &&
                      hiddenId !== nextPair?.fixed.id &&
                      hiddenId !== nextPair?.moving.id
                  )
                );
              }}
            >
              {entries.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label} · {entry.input.name} · Chain{' '}
                  {entry.chain || 'Unnamed'}
                </option>
              ))}
            </select>
          </label>
          <label>
            Alignment Method
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ComparisonMode)}
            >
              <option value="structure">Structural Alignment (MM-align)</option>
              <option value="sequence">Sequence Correspondence</option>
            </select>
          </label>
        </div>
        <p className={styles.note}>
          Every unique pair is also compared directly. {pairs.length} Pair
          Comparisons are needed for {entries.length} structures, so larger sets
          take longer. Only the selected chain and first coordinate model are
          used for each protein.
        </p>
        <p role="status" data-multiple-progress>
          {completed} Of {Math.max(0, entries.length - 1)} Aligned
          {failed ? ` · ${failed} Could Not Align` : ''}
          {progress ? ` · ${progress.message}` : ''}
        </p>
        <p role="status" data-pair-progress>
          {pairCompleted} Of {pairs.length} Pair Comparisons Complete
          {pairFailed ? ` · ${pairFailed} Could Not Align` : ''}
        </p>
      </div>
      <div
        className={styles.multiControls}
        role="group"
        aria-label="Structure Visibility"
      >
        {entries.map((entry) => {
          const usable = scene.some((item) => item.id === entry.id);
          return (
            <label
              key={entry.id}
              style={{ borderColor: proteinColor(entry.number) }}
            >
              <input
                type="checkbox"
                checked={!hidden.includes(entry.id)}
                disabled={!usable}
                onChange={(e) =>
                  setHidden((old) =>
                    e.target.checked
                      ? old.filter((id) => id !== entry.id)
                      : [...old, entry.id]
                  )
                }
              />
              <span>
                <strong>
                  {entry.label}
                  {entry.id === fixed.id ? ' · Reference' : ''}
                </strong>
                <small>{entry.input.name}</small>
              </span>
            </label>
          );
        })}
      </div>
      <MultipleProteinViewer
        entries={scene}
        evidence={evidence}
        hidden={hidden}
        inspectionId={inspectionId}
        selected={selected}
        focus={focus}
        onPick={onPick}
      />
      <div
        className={styles.multiTable}
        tabIndex={0}
        role="region"
        aria-label="Alignment Results"
      >
        <table>
          <caption>Alignments To {fixed.label}</caption>
          <thead>
            <tr>
              <th>Protein</th>
              <th>Status</th>
              <th>RMSD (Å)</th>
              <th>Paired Residues</th>
              <th>TM Score</th>
              <th>Inspect</th>
            </tr>
          </thead>
          <tbody>
            {entries
              .filter((e) => e.id !== fixed.id)
              .map((entry) => {
                const record = recordMap.get(alignmentKey(fixed.id, entry.id)),
                  result = record?.result;
                return (
                  <tr key={entry.id} data-alignment-id={entry.id}>
                    <th scope="row">
                      {entry.label}
                      <small>{entry.input.name}</small>
                    </th>
                    <td>
                      {result
                        ? 'Aligned'
                        : record?.error
                          ? 'Could Not Align'
                          : progress?.key === alignmentKey(fixed.id, entry.id)
                            ? 'Aligning'
                            : 'Queued'}
                    </td>
                    <td>{result ? result.rmsd.toFixed(2) : 'Pending'}</td>
                    <td>{result?.pairs.length ?? 'Pending'}</td>
                    <td>
                      {result?.tmScores
                        ? result.tmScores.primary.toFixed(3)
                        : result
                          ? 'Not Used'
                          : 'Pending'}
                    </td>
                    <td>
                      <button
                        type="button"
                        aria-label={`Inspect ${entry.label}`}
                        onClick={() => {
                          const nextPair = pairs.find(
                            (p) =>
                              (p.fixed.id === fixed.id &&
                                p.moving.id === entry.id) ||
                              (p.moving.id === fixed.id &&
                                p.fixed.id === entry.id)
                          );
                          setDetailKey(nextPair?.id || '');
                          onInspect(entry.id);
                          setHidden((old) =>
                            old.filter(
                              (id) => id !== entry.id && id !== fixed.id
                            )
                          );
                        }}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      <p className={styles.note}>
        TM scores in this table are normalized by the reference length. Open a
        pair below for both normalizations, coverage, and interpretation.
      </p>
      {referenceRecords
        .filter(
          (r) => r.error && alignmentKey(r.fixed.id, r.moving.id) !== detailJob
        )
        .map((r) => (
          <p className={styles.warning} role="alert" key={r.moving.id}>
            {r.moving.label}: {r.error}
          </p>
        ))}
      {(failed > 0 || pairFailed > 0) && (
        <button type="button" onClick={retry}>
          Retry Failed Alignments
        </button>
      )}
      <div className={styles.controls}>
        <button type="button" disabled={!pairs.length} onClick={download}>
          {pairCompleted === pairs.length
            ? 'Download All Comparisons'
            : pairCompleted
              ? 'Download Available Comparisons'
              : 'Download Comparison Summary'}
        </button>
      </div>
      {pair && moving ? (
        <>
          <label className={styles.detailSelect}>
            Pair Details
            <select
              value={pair.id}
              onChange={(e) => {
                const next = pairs.find((p) => p.id === e.target.value);
                if (!next) return;
                const first =
                  next.fixed.id === fixed.id || next.moving.id === fixed.id
                    ? fixed
                    : next.fixed;
                const second =
                  next.fixed.id === first.id ? next.moving : next.fixed;
                setDetailKey(next.id);
                setReferenceId(first.id);
                onInspect(second.id);
                setHidden((old) =>
                  old.filter((id) => id !== first.id && id !== second.id)
                );
              }}
            >
              {pairs.map((p) => {
                const key =
                  p.fixed.id === fixed.id
                    ? p.id
                    : p.moving.id === fixed.id
                      ? alignmentKey(fixed.id, p.fixed.id)
                      : p.id;
                const state = recordMap.get(key);
                return (
                  <option key={p.id} value={p.id}>
                    {p.moving.id === fixed.id ? p.moving.label : p.fixed.label}{' '}
                    And{' '}
                    {p.moving.id === fixed.id ? p.fixed.label : p.moving.label}
                    {state?.result
                      ? ''
                      : state?.error
                        ? ' · Could Not Align'
                        : progress?.key === key
                          ? ' · Aligning'
                          : ' · Queued'}
                  </option>
                );
              })}
            </select>
          </label>
          <p className={styles.note}>
            Choosing a pair makes its first protein the overlay reference. The
            chart, scores, and selected pair use a direct fit. Other visible
            proteins are fitted independently to that same reference.
          </p>
          <h3>
            {fixed.label} And {moving.label}
          </h3>
          <div
            className={styles.controls}
            role="group"
            aria-label="Pair Inspection"
          >
            {[fixed, moving].map((entry) => (
              <button
                type="button"
                key={entry.id}
                aria-pressed={inspectionId === entry.id}
                onClick={() => onInspect(entry.id)}
              >
                Inspect {entry.label} In This Pair
              </button>
            ))}
          </div>
          {!detail?.result && (
            <p
              className={detail?.error ? styles.warning : styles.note}
              role={detail?.error ? 'alert' : 'status'}
              data-pair-state
            >
              {detail?.error
                ? `${fixed.label} And ${moving.label}: ${detail.error}`
                : progress?.key === detailJob
                  ? `Aligning ${fixed.label} And ${moving.label}…`
                  : `Waiting To Align ${fixed.label} And ${moving.label}.`}
            </p>
          )}
          {detail?.result && (
            <ProteinComparison
              key={`${detailJob}:${mode}`}
              input={fixed.input}
              chain={fixed.chain}
              other={moving.input}
              otherChain={moving.chain}
              enabled
              detailsOnly
              providedResult={detail.result}
              primaryLabel={fixed.label}
              comparisonLabel={moving.label}
              inspectionProtein={
                chartInspection === fixed.id ? 'primary' : 'comparison'
              }
              primaryReference={evidence[fixed.id]?.reference || null}
              primaryMapping={evidence[fixed.id]?.mapping || null}
              comparisonReference={evidence[moving.id]?.reference || null}
              comparisonMapping={evidence[moving.id]?.mapping || null}
              selected={
                inspectionId === fixed.id || inspectionId === moving.id
                  ? selected
                  : new Set<string>()
              }
              onPick={(key, add) => onPick(chartInspection, key, add)}
              focus={focus}
              onReport={onReport}
            >
              {null}
            </ProteinComparison>
          )}
        </>
      ) : (
        <p className={styles.note}>
          Load at least two structures to compare a pair.
        </p>
      )}
    </div>
  );
}
