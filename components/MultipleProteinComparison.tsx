import { useEffect, useMemo, useState } from 'react';
import {
  comparisonReport,
  type ComparisonMode,
  type ComparisonReport,
} from '../lib/protein-comparison';
import {
  proteinColor,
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
  const [detailId, setDetailId] = useState('comparison');
  const fixed = entries.find((e) => e.id === referenceId) || entries[0];
  const { records, progress, retry } = useProteinAlignments(
    entries,
    fixed,
    mode,
    enabled
  );
  const available = records.filter((r) => r.result);
  const requestedId = inspectionId !== fixed?.id ? inspectionId : detailId;
  const detail =
    available.find((r) => r.moving.id === requestedId) || available[0];
  const scene = useMemo(
    () =>
      fixed
        ? [
            { ...fixed, result: null },
            ...entries
              .filter((e) => e.id !== fixed.id)
              .flatMap((entry) => {
                const result = records.find(
                  (r) => r.moving.id === entry.id
                )?.result;
                return result ? [{ ...entry, result }] : [];
              }),
          ]
        : [],
    [fixed, entries, records]
  );
  useEffect(() => {
    if (!detail) onReport(null);
  }, [detail, onReport]);
  // A successful new alignment should not reset an existing protein's visibility.
  useEffect(() => {
    setHidden((old) => old.filter((id) => entries.some((e) => e.id === id)));
  }, [entries]);
  if (!fixed) return <p>Add structures above to start the comparison.</p>;
  const completed = available.length,
    failed = records.filter((r) => r.error).length;
  function download() {
    const document = {
      schema: 'multiple-protein-comparison-1.0',
      exportedAt: new Date().toISOString(),
      reference: {
        id: fixed.id,
        label: fixed.label,
        name: fixed.input.name,
        chain: fixed.chain,
      },
      mode,
      method:
        'Independent pairwise rigid alignments to one reference. These are not a joint multiple structural alignment.',
      structures: entries.map((entry) => ({
        id: entry.id,
        label: entry.label,
        name: entry.input.name,
        chain: entry.chain,
        status:
          entry.id === fixed.id
            ? 'reference'
            : records.find((r) => r.moving.id === entry.id)?.result
              ? 'aligned'
              : records.find((r) => r.moving.id === entry.id)?.error
                ? 'failed'
                : 'pending',
      })),
      comparisons: available.map((record) => ({
        id: record.moving.id,
        label: record.moving.label,
        report: comparisonReport(
          fixed.input,
          record.moving.input,
          record.result,
          evidence[fixed.id]?.reference || null,
          evidence[fixed.id]?.mapping || null,
          evidence[record.moving.id]?.reference || null,
          evidence[record.moving.id]?.mapping || null
        ),
      })),
      errors: records
        .filter((r) => r.error)
        .map((r) => ({
          id: r.moving.id,
          name: r.moving.input.name,
          error: r.error,
        })),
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
                setReferenceId(e.target.value);
                setHidden((old) => old.filter((id) => id !== e.target.value));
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
          This is a set of pairwise fits to one reference, rather than a joint
          multiple alignment. Only the selected chain and first coordinate model
          are used for each protein.
        </p>
        <p role="status" data-multiple-progress>
          {completed} Of {Math.max(0, entries.length - 1)} Aligned
          {failed ? ` · ${failed} Could Not Align` : ''}
          {progress ? ` · ${progress.message}` : ''}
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
                const record = records.find((r) => r.moving.id === entry.id),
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
                          : progress?.id === entry.id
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
                          setDetailId(entry.id);
                          onInspect(entry.id);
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
      {records
        .filter((r) => r.error)
        .map((r) => (
          <p className={styles.warning} role="alert" key={r.moving.id}>
            {r.moving.label}: {r.error}
          </p>
        ))}
      {failed > 0 && (
        <button type="button" onClick={retry}>
          Retry Failed Alignments
        </button>
      )}
      <div className={styles.controls}>
        <button type="button" disabled={!completed} onClick={download}>
          Download All Comparisons
        </button>
      </div>
      {detail ? (
        <>
          <label className={styles.detailSelect}>
            Pair Details
            <select
              value={detail.moving.id}
              onChange={(e) => {
                setDetailId(e.target.value);
                onInspect(e.target.value);
                setHidden((old) => old.filter((id) => id !== e.target.value));
              }}
            >
              {available.map((r) => (
                <option key={r.moving.id} value={r.moving.id}>
                  {fixed.label} And {r.moving.label}
                </option>
              ))}
            </select>
          </label>
          <h3>
            {fixed.label} And {detail.moving.label}
          </h3>
          <ProteinComparison
            key={`${fixed.id}:${detail.moving.id}:${mode}`}
            input={fixed.input}
            chain={fixed.chain}
            other={detail.moving.input}
            otherChain={detail.moving.chain}
            enabled
            detailsOnly
            providedResult={detail.result}
            primaryLabel={fixed.label}
            comparisonLabel={detail.moving.label}
            inspectionProtein={
              inspectionId === fixed.id ? 'primary' : 'comparison'
            }
            primaryReference={evidence[fixed.id]?.reference || null}
            primaryMapping={evidence[fixed.id]?.mapping || null}
            comparisonReference={evidence[detail.moving.id]?.reference || null}
            comparisonMapping={evidence[detail.moving.id]?.mapping || null}
            selected={
              inspectionId === fixed.id || inspectionId === detail.moving.id
                ? selected
                : new Set<string>()
            }
            onPick={(key, add) =>
              onPick(
                inspectionId === fixed.id ? fixed.id : detail.moving.id,
                key,
                add
              )
            }
            focus={focus}
            onReport={onReport}
          >
            {null}
          </ProteinComparison>
        </>
      ) : (
        <p className={styles.note}>Pair details appear as alignments finish.</p>
      )}
    </div>
  );
}
