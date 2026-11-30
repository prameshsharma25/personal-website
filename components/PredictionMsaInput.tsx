import { useEffect, useRef, useState } from 'react';
import { normalizeAlignment } from '../public/tools/amyloid-prediction/v1/protocol.mjs';
import {
  browserMsaCache,
  msaSequence,
  prepareGeneratedMsa,
  searchColabfoldMsa,
  type MsaSearchResult,
  type MsaSource,
} from '../lib/colabfold-msa';
import styles from '../styles/AmyloidPrediction.module.css';

export type MsaSelection = {
  ready: boolean;
  inputKey: string;
  alignment: string;
  alignmentSource?: MsaSource;
};
export const msaInputKey = (sequence: string, copies: number) =>
  `${copies}:${sequence}`;
export default function PredictionMsaInput({
  sequence,
  copies,
  disabled,
  onChange,
}: {
  sequence: string;
  copies: number;
  disabled: boolean;
  onChange: (value: MsaSelection) => void;
}) {
  const [mode, setMode] = useState<'generate' | 'upload' | 'single'>(
    'generate'
  );
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<MsaSearchResult | null>(null);
  const [upload, setUpload] = useState('');
  const [clearing, setClearing] = useState(false);
  const request = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const inputKey = msaInputKey(sequence, copies);

  useEffect(() => {
    ++generation.current;
    request.current?.abort();
    setBusy(false);
    setResult(null);
    setUpload('');
    setMessage('');
    setError('');
    setConsent(false);
    onChange({ ready: mode === 'single', inputKey, alignment: '' });
    return () => {
      // This is a request epoch, not a DOM ref; invalidate whichever request is current.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++generation.current;
      request.current?.abort();
    };
  }, [inputKey, mode, onChange]);
  useEffect(() => {
    if (disabled) {
      ++generation.current;
      request.current?.abort();
      setBusy(false);
    }
  }, [disabled]);

  const cancel = () => {
    ++generation.current;
    request.current?.abort();
    setBusy(false);
    setMessage(
      'Search Stopped. ColabFold may finish the submitted job; retrying can reuse it in this tab.'
    );
  };
  async function generate() {
    if (disabled || busy || !consent) return;
    const id = ++generation.current;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setMessage('Preparing MSA Search…');
    setResult(null);
    onChange({ ready: false, inputKey, alignment: '' });
    try {
      const query = msaSequence(sequence);
      // Validate assembly dimensions before sending anything to the service.
      prepareGeneratedMsa(
        {
          version: 1,
          sequence: query,
          a3m: `>101\n${query}\n`,
          uniqueRows: 1,
          retainedRows: 1,
          searchedAt: new Date().toISOString(),
        },
        copies
      );
      const found = await searchColabfoldMsa(query, {
        consent,
        signal: controller.signal,
        onStatus: (text) => {
          if (id === generation.current) setMessage(text);
        },
      });
      if (id !== generation.current) return;
      const prepared = prepareGeneratedMsa(found, copies);
      setResult(found);
      setMessage(
        found.cached ? 'MSA Ready From This Device’s Cache' : 'MSA Ready'
      );
      onChange({
        ready: true,
        inputKey,
        alignment: prepared.alignment,
        alignmentSource: prepared.source,
      });
    } catch (problem) {
      if (id !== generation.current) return;
      setMessage('');
      setError(
        problem instanceof Error
          ? problem.message
          : 'The MSA search failed. Try again or upload an A3M.'
      );
    } finally {
      if (id === generation.current) setBusy(false);
    }
  }
  async function read(file: File | undefined) {
    const id = ++generation.current;
    setUpload('');
    setError('');
    setMessage('');
    onChange({ ready: false, inputKey, alignment: '' });
    if (!file) return;
    setBusy(true);
    try {
      if (!file.size || file.size > 5 * 1024 * 1024)
        throw new Error('Choose a nonempty A3M under 5 MB.');
      const alignment = normalizeAlignment(
        await file.text(),
        msaSequence(sequence),
        copies
      );
      if (id !== generation.current) return;
      if (!alignment) throw new Error('Choose a nonempty A3M.');
      setUpload(file.name);
      setMessage('Uploaded MSA Ready');
      onChange({ ready: true, inputKey, alignment });
    } catch (problem) {
      if (id === generation.current)
        setError(
          problem instanceof Error
            ? problem.message
            : 'The A3M could not be read.'
        );
    } finally {
      if (id === generation.current) setBusy(false);
    }
  }
  function download() {
    if (!result) return;
    const url = URL.createObjectURL(
      new Blob([result.a3m], { type: 'text/plain' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'colabfold-monomer.a3m';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  let prepared: ReturnType<typeof prepareGeneratedMsa> | null = null;
  if (result) {
    try {
      prepared = prepareGeneratedMsa(result, copies);
    } catch {
      /* Cleared when input changes. */
    }
  }
  return (
    <section className={styles.msa} aria-label="Multiple Sequence Alignment">
      <h3>Multiple Sequence Alignment</h3>
      <div
        className={styles.backendChoices}
        role="group"
        aria-label="MSA Source"
      >
        {(
          [
            ['generate', 'Generate MSA'],
            ['upload', 'Upload A3M'],
            ['single', 'Sequence Only'],
          ] as const
        ).map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-pressed={mode === value}
            disabled={disabled}
            onClick={() => setMode(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === 'generate' && (
        <>
          <p className={styles.caption}>
            Search UniRef and environmental sequences through ColabFold’s public
            MMseqs2 service. The search runs on their servers. Prediction runs
            on your GPU.
          </p>
          {!result && (
            <label className={styles.consent}>
              <input
                type="checkbox"
                checked={consent}
                disabled={disabled || busy}
                onChange={(e) => setConsent(e.target.checked)}
              />
              Allow sending this sequence to ColabFold for MSA search.
            </label>
          )}
          <div className={styles.actions}>
            {!result && (
              <button
                type="button"
                className={styles.primary}
                disabled={disabled || busy || !consent}
                onClick={() => void generate()}
              >
                Search And Generate MSA
              </button>
            )}
            {busy && (
              <button type="button" onClick={cancel}>
                Cancel MSA Search
              </button>
            )}
            {result && (
              <button type="button" onClick={download}>
                Download MSA
              </button>
            )}
            <button
              type="button"
              disabled={disabled || busy || clearing}
              onClick={async () => {
                setClearing(true);
                try {
                  await browserMsaCache.clear();
                  setMessage(
                    'Saved MSA Cache Cleared. Any alignment already selected remains usable for this batch.'
                  );
                } catch {
                  setError(
                    'Browser storage could not be cleared. You can also clear site data in your browser.'
                  );
                } finally {
                  setClearing(false);
                }
              }}
            >
              {clearing ? 'Clearing…' : 'Clear Saved MSA Cache'}
            </button>
          </div>
          {prepared && result && (
            <div
              className={styles.notice}
              data-tone={result.uniqueRows > 1 ? 'success' : 'warning'}
            >
              <strong>
                {result.uniqueRows > 1
                  ? `${result.uniqueRows - 1} Unique Homolog ${result.uniqueRows === 2 ? 'Row' : 'Rows'} Found`
                  : 'No Homologs Found'}
              </strong>
              <p>
                {result.uniqueRows === 1
                  ? 'Only the query sequence was returned. You can continue with that result or upload a different MSA.'
                  : `${prepared.source.retainedRows - 1} homolog rows retained and expanded for ${copies} identical chains (${prepared.assemblyRows} assembly rows).`}
              </p>
              {prepared.source.retainedRows < result.uniqueRows && (
                <p>
                  The first rows in database order are retained to stay within
                  this browser port’s 4,096 assembly row limit.
                </p>
              )}
              <p>
                Reused across all samples and models that accept MSA. ESMFold2
                does not use it.
              </p>
              {result.cacheWarning && <p>{result.cacheWarning}</p>}
            </div>
          )}
          <p className={styles.caption}>
            Up to ten alignments are cached on this device for seven days.
            Service queues and availability can vary. Uploaded alignments stay
            local.
          </p>
        </>
      )}
      {mode === 'upload' && (
        <>
          <label>
            MSA Alignment
            <input
              key={inputKey}
              type="file"
              accept=".a3m"
              disabled={disabled || busy}
              onChange={(e) => void read(e.target.files?.[0])}
            />
          </label>
          <p className={styles.caption}>
            Upload a monomer or assembly A3M with a query matching your
            sequence. This file stays on your device.
          </p>
          {upload && <p>{upload}</p>}
        </>
      )}
      {mode === 'single' && (
        <p className={styles.caption}>
          Use only your sequence. No MSA search request is sent. Predictions may
          differ from runs using an MSA.
        </p>
      )}
      {message && (
        <p role="status" className={styles.msaStatus}>
          {busy && <span className={styles.spinner} aria-hidden="true" />}
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </section>
  );
}
