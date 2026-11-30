import { useEffect, useRef, useState } from 'react';
import {
  EXAMPLE,
  ENGINE_NAMES,
  validateConfig,
  plannedJobs,
} from '../public/tools/amyloid-prediction/v1/protocol.mjs';
import {
  INITIAL_PREDICTION,
  PredictionSession,
  predictionArchiveEntries,
  type PredictionEngine,
} from '../lib/amyloid-prediction';
import styles from '../styles/AmyloidPrediction.module.css';
import PredictionMsaInput, {
  msaInputKey,
  type MsaSelection,
} from './PredictionMsaInput';
import type { PredictionGpu } from '../lib/use-prediction-gpu';

const PREDICTION_ENGINES: PredictionEngine[] = [
  'colabfold',
  'boltz2',
  'esmfold2',
];

type Props = {
  disabled: boolean;
  gpu: PredictionGpu;
  onRetryGpu: () => void;
  onUse: (files: File[]) => Promise<void>;
  onBusyChange: (busy: boolean) => void;
};
export default function AmyloidPrediction({
  disabled,
  gpu,
  onRetryGpu,
  onUse,
  onBusyChange,
}: Props) {
  const [batch, setBatch] = useState(INITIAL_PREDICTION);
  const session = useRef<PredictionSession | null>(null);
  const [sequence, setSequence] = useState<string>(EXAMPLE.sequence);
  const [copies, setCopies] = useState(5);
  const [samples, setSamples] = useState(25);
  const [seed, setSeed] = useState(0);
  const [engine, setEngine] = useState<PredictionEngine | 'all'>('colabfold');
  const [checkpoints, setCheckpoints] = useState('all');
  const [msa, setMsa] = useState<MsaSelection>({
    ready: false,
    inputKey: '',
    alignment: '',
  });
  const engines = engine === 'all' ? PREDICTION_ENGINES : [engine];
  const hasColabfold = engines.includes('colabfold');
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [accepted, setAccepted] = useState('');
  const active = batch.state === 'running';
  useEffect(() => {
    const controller = new PredictionSession(setBatch);
    session.current = controller;
    return () => controller.dispose();
  }, []);
  useEffect(() => {
    onBusyChange(active);
    return () => onBusyChange(false);
  }, [active, onBusyChange]);
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);
  function start() {
    setError('');
    setAccepted('');
    try {
      const config = validateConfig({
        sequence,
        copies,
        samples,
        seed,
        engines,
        colabfoldModels:
          checkpoints === 'all' ? [1, 2, 3, 4, 5] : [Number(checkpoints)],
        alignment: engine === 'esmfold2' ? '' : msa.alignment,
        alignmentSource:
          engine === 'esmfold2' ? undefined : msa.alignmentSource,
      });
      if (
        engine !== 'esmfold2' &&
        (!msa.ready || msa.inputKey !== msaInputKey(sequence, copies))
      )
        throw new Error(
          'Generate or upload an MSA first, or choose Sequence Only.'
        );
      session.current?.start(config);
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : 'Prediction could not start.'
      );
    }
  }
  async function download() {
    setExporting(true);
    setError('');
    try {
      // This small ZIP module is separate from the inference runtime and weights.
      const zipModule = '/tools/amyloid-prediction/v1/zip.mjs';
      const { writeZip } = await import(/* webpackIgnore: true */ zipModule);
      const response = await fetch('/tools/amyloid-prediction/v1/runtime.json');
      if (!response.ok)
        throw new Error(
          'Prediction provenance could not be loaded. Try downloading again.'
        );
      const entries = predictionArchiveEntries(batch, await response.json());
      const bytes = await writeZip(entries);
      const url = URL.createObjectURL(
        new Blob([bytes], { type: 'application/zip' })
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = `amyloid-predictions-${batch.records.length}-samples.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : 'The download could not be created.'
      );
    } finally {
      setExporting(false);
    }
  }
  async function selectGeneratedStructures() {
    setError('');
    try {
      await onUse(
        batch.records.map(
          (record) =>
            new File([record.pdb], record.id + '.pdb', {
              type: 'chemical/x-pdb',
            })
        )
      );
      setAccepted(
        `${batch.records.length} generated structures selected below. Choose Analyze On My Device to calculate descriptors, clustering, and candidate rankings.`
      );
      requestAnimationFrame(() =>
        document.getElementById('amyloid-device-files')?.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)')
            .matches
            ? 'instant'
            : 'smooth',
          block: 'center',
        })
      );
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : 'The structures could not be selected.'
      );
    }
  }
  const total = batch.config ? plannedJobs(batch.config).length : 0;
  const progress = total
    ? Math.min(
        100,
        ((batch.records.length + (active ? batch.fraction : 0)) / total) * 100
      )
    : 0;
  return (
    <section className={styles.panel} aria-label="GPU Structure Prediction">
      <div className={styles.heading}>
        <div>
          <span className={styles.tag}>Experimental</span>
          <h2>Predict From A Sequence</h2>
          <p>
            Generate an assembly from a sequence, then assess the resulting
            structures.
          </p>
        </div>
        <span className={styles.gpu} data-active={active} role="status">
          <span aria-hidden="true" />
          {active ? 'GPU Active' : gpu.label}
        </span>
      </div>
      <p className={styles.caption}>{gpu.message}</p>
      {gpu.state === 'unavailable' && (
        <button onClick={onRetryGpu}>Check GPU Again</button>
      )}
      {gpu.state === 'ready' && !batch.config && (
        <>
          <fieldset className={styles.form} disabled={disabled}>
            <div className={styles.sequence}>
              <div className={styles.labelRow}>
                <label htmlFor="prediction-sequence">Protein Sequence</label>
                <button
                  onClick={() => {
                    setSequence(EXAMPLE.sequence);
                    setCopies(EXAMPLE.copies);
                  }}
                >
                  Use 2BEG Example
                </button>
              </div>
              <textarea
                id="prediction-sequence"
                value={sequence}
                onChange={(e) => setSequence(e.target.value)}
                rows={3}
                spellCheck={false}
              />
              <p className={styles.caption}>
                One sequence or FASTA record. The 2BEG example uses an Aβ42
                fragment repeated in five chains.
              </p>
            </div>
            <label>
              Model
              <select
                aria-label="Prediction Model"
                value={engine}
                onChange={(e) => {
                  setEngine(e.target.value as PredictionEngine | 'all');
                  setError('');
                }}
              >
                {PREDICTION_ENGINES.map((model) => (
                  <option value={model} key={model}>
                    {ENGINE_NAMES[model]}
                  </option>
                ))}
                <option value="all">Run All Three Browser Models</option>
              </select>
            </label>
            <p className={`${styles.sequence} ${styles.notice}`}>
              Official AF3 With Templates and Without Templates are available
              under Full Models On Local GPU. They generate their own MSAs
              through the official AF3 pipeline.
            </p>
            <label>
              Chain Copies
              <input
                type="number"
                min={2}
                max={8}
                value={copies}
                onChange={(e) => setCopies(Number(e.target.value))}
              />
            </label>
            <label>
              Samples Per Model
              <input
                type="number"
                min={1}
                max={25}
                value={samples}
                onChange={(e) => setSamples(Number(e.target.value))}
              />
            </label>
            <label>
              Starting Seed
              <input
                type="number"
                min={0}
                max={2147483647}
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value))}
              />
            </label>
            {hasColabfold && (
              <div className={styles.sequence}>
                <label>
                  ColabFold Checkpoints
                  <select
                    aria-label="ColabFold Checkpoints"
                    value={checkpoints}
                    onChange={(e) => setCheckpoints(e.target.value)}
                  >
                    <option value="all">
                      All Five Multimer v3 Checkpoints
                    </option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option value={n} key={n}>
                        Multimer v3 · Model {n}
                      </option>
                    ))}
                  </select>
                </label>
                <p className={styles.caption}>
                  The sample budget is shared across the selected checkpoints.
                  With all five selected, 25 samples gives five seeds per
                  checkpoint. The same MSA is reused across the batch.
                </p>
              </div>
            )}
            {engine !== 'esmfold2' && (
              <div className={styles.sequence}>
                <PredictionMsaInput
                  sequence={sequence}
                  copies={copies}
                  disabled={disabled}
                  onChange={setMsa}
                />
              </div>
            )}
            <div className={styles.sequence}>
              {Number.isInteger(samples) && samples >= 1 && samples <= 25 && (
                <p className={styles.caption} role="status">
                  {samples * engines.length} Structures · {samples} Per Model
                  {engine === 'all' && ' · Three Models Run In Sequence'}
                </p>
              )}
              <button className={styles.primary} onClick={start}>
                Generate Structures
              </button>
            </div>
          </fieldset>
          {(engine === 'esmfold2' || engine === 'all') && (
            <p className={styles.caption}>
              ESMFold2 uses the experimental 600M browser model with a
              separately trained Synthyra confidence head. It has not been
              validated against the ESMFold2 predictions in Amyloid Benchmark.
            </p>
          )}
          {disabled && (
            <p>
              Finish or pause the active analysis before generating structures.
            </p>
          )}
        </>
      )}
      {batch.config && (
        <>
          <p className={styles.summary}>
            {batch.config.copies} Chains ·{' '}
            {batch.config.sequence.length * batch.config.copies} Residues ·{' '}
            {batch.config.samples} Samples Per Model
          </p>
          <div className={styles.progressHeader}>
            <strong>{batch.message}</strong>
            <span>
              {batch.records.length} / {total} Samples
            </span>
          </div>
          <progress
            value={progress}
            max={100}
            aria-label="Prediction Batch Progress"
          />
          {batch.current && <p className={styles.caption}>{batch.current}</p>}
          <div className={styles.actions}>
            {active && (
              <button onClick={() => session.current?.stop()}>
                Pause Prediction
              </button>
            )}
            {['paused', 'failed'].includes(batch.state) && (
              <button
                disabled={disabled || gpu.state !== 'ready'}
                onClick={() => session.current?.resume()}
              >
                Resume Prediction
              </button>
            )}
            {!!batch.records.length && (
              <button disabled={exporting} onClick={() => void download()}>
                {exporting ? 'Preparing ZIP…' : 'Download Predictions ZIP'}
              </button>
            )}
            {!!batch.records.length && (
              <button
                className={styles.primary}
                disabled={active || disabled}
                onClick={() => void selectGeneratedStructures()}
              >
                Analyze Generated Structures
              </button>
            )}
            {!active && (
              <button
                onClick={() => {
                  session.current?.reset();
                  setError('');
                  setAccepted('');
                }}
              >
                New Prediction Batch
              </button>
            )}
          </div>
          {batch.records.length > 0 && (
            <div
              className={styles.results}
              tabIndex={0}
              aria-label="Generated Samples"
            >
              <table>
                <thead>
                  <tr>
                    <th>Model</th>
                    <th>Seed</th>
                    <th>Mean pLDDT</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {batch.records.map((record) => (
                    <tr key={record.id}>
                      <td>
                        {ENGINE_NAMES[record.engine]}
                        {record.checkpoint
                          ? ` · Model ${record.checkpoint}`
                          : ''}
                      </td>
                      <td>{record.seed}</td>
                      <td>{record.scores.meanPlddt.toFixed(1)}</td>
                      <td>{(record.elapsedMs / 1000).toFixed(1)} s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className={styles.caption}>
            Completed samples remain available while this page is open. Download
            your ZIP before leaving or starting a new batch. Resume retries the
            unfinished sample.
          </p>
        </>
      )}
      {(error || batch.error) && (
        <p className={styles.error} role="alert">
          {error || batch.error}
        </p>
      )}
      {accepted && (
        <p role="status" className={styles.notice} data-tone="success">
          {accepted}
        </p>
      )}
      <p className={styles.caption}>
        Hardware GPU required. Public model files download when you generate and
        may be cached. This browser release supports up to 256 total residues
        and 25 samples per model. Sequences are sent to ColabFold only when you
        allow MSA search. Coordinates and inference stay on your device.
      </p>
      <p className={styles.notice} data-tone="warning">
        Experimental predictions can be inaccurate. These models use browser
        inference ports. MSA and template use are recorded in each export.
        Results have not been validated as equivalent to the native pipelines.
        Confidence scores do not establish an amyloid structure. Analyze the
        generated structures to assess geometry, packing, and energetics.
      </p>
      <p className={styles.caption}>
        Powered by{' '}
        <a
          href="https://github.com/sokrypton/localfold"
          target="_blank"
          rel="noreferrer"
        >
          LocalFold
        </a>
        , with{' '}
        <a
          href="https://github.com/sokrypton/ColabFold"
          target="_blank"
          rel="noreferrer"
        >
          ColabFold
        </a>
        ,{' '}
        <a
          href="https://github.com/jwohlwend/boltz"
          target="_blank"
          rel="noreferrer"
        >
          Boltz
        </a>
        , and{' '}
        <a
          href="https://github.com/Biohub/esm"
          target="_blank"
          rel="noreferrer"
        >
          Biohub ESMFold2
        </a>{' '}
        model parameters. The experimental ESMFold2 confidence head is from{' '}
        <a
          href="https://huggingface.co/Synthyra/ESMFold2-600"
          target="_blank"
          rel="noreferrer"
        >
          Synthyra
        </a>
        .
      </p>
    </section>
  );
}
