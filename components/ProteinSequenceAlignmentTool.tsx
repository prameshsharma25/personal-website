import { useMemo, useState, type FormEvent } from 'react';
import {
  alignProteinSequences,
  normalizeProteinSequence,
  proteinSubstitutionScore,
  lysozymeMature,
  lysozymePrecursor,
  type ProteinAlignment,
  type ProteinAlignmentOptions,
  type ProteinMatrix,
  type AlignmentMode,
  defaultAlignmentOptions,
} from '../lib/protein-sequence-alignment';
import {
  formatProteinAlignmentExport,
  type AlignmentExportFormat,
  type AlignmentExportSelection,
} from '../lib/protein-alignment-export';
import styles from '../styles/ProteinSequenceAlignment.module.css';

const exampleFirst = `>Chicken lysozyme precursor | UniProt P00698\n${lysozymePrecursor}`;
const exampleSecond = `>Chicken lysozyme mature chain | UniProt P00698 residues 19–147\n${lysozymeMature}`;
const exampleAlignmentOptions: ProteinAlignmentOptions = {
  ...defaultAlignmentOptions,
  secondResidueNumber: 19,
};

function percent(value: number, total: number) {
  return `${((value / total) * 100).toFixed(1)}%`;
}

function alignedRange(sequence: string, start: number) {
  const residues = sequence.replace(/-/g, '').length;
  return residues ? `${start}–${start + residues - 1}` : 'none';
}

function positionBefore(sequence: string, end: number, start = 0) {
  let position = 0;
  for (let index = 0; index < end; index++) {
    if (sequence[index] !== '-') position++;
  }
  return start + position + 1;
}

function residueStartValue(input: HTMLInputElement) {
  const normalized = input.value.replace(/^0+(?=\d)/, '');
  if (normalized !== input.value) input.value = normalized;
  return Number(normalized);
}

function AlignmentView({ alignment }: { alignment: ProteinAlignment }) {
  const blockSize = 50;
  const blocks = [];
  for (let offset = 0; offset < alignment.columns; offset += blockSize) {
    const first = alignment.first.slice(offset, offset + blockSize);
    const second = alignment.second.slice(offset, offset + blockSize);
    const marks = [...first].map((residue, index) => {
      const other = second[index];
      if (residue === other) return '|';
      if (residue === '-' || other === '-') return ' ';
      return proteinSubstitutionScore(
        residue,
        other,
        alignment.options.matrix
      ) > 0
        ? ':'
        : '.';
    });
    blocks.push(
      <div className={styles.alignmentBlock} key={offset}>
        <div className={styles.alignmentRow}>
          <span className={styles.rowLabel}>
            A{' '}
            {positionBefore(
              alignment.first,
              offset,
              alignment.firstStart + alignment.options.firstResidueNumber - 1
            )}
          </span>
          <code>
            {[...first].map((residue, index) => (
              <span
                className={
                  residue === '-'
                    ? styles.gap
                    : residue === second[index]
                      ? styles.identical
                      : proteinSubstitutionScore(
                            residue,
                            second[index],
                            alignment.options.matrix
                          ) > 0
                        ? styles.similar
                        : styles.different
                }
                key={`${offset}-a-${index}`}
              >
                {residue}
              </span>
            ))}
          </code>
        </div>
        <div
          className={`${styles.alignmentRow} ${styles.matchRow}`}
          aria-hidden="true"
        >
          <span className={styles.rowLabel} />
          <code>{marks.join('')}</code>
        </div>
        <div className={styles.alignmentRow}>
          <span className={styles.rowLabel}>
            B{' '}
            {positionBefore(
              alignment.second,
              offset,
              alignment.secondStart + alignment.options.secondResidueNumber - 1
            )}
          </span>
          <code>
            {[...second].map((residue, index) => (
              <span
                className={
                  residue === '-'
                    ? styles.gap
                    : residue === first[index]
                      ? styles.identical
                      : proteinSubstitutionScore(
                            residue,
                            first[index],
                            alignment.options.matrix
                          ) > 0
                        ? styles.similar
                        : styles.different
                }
                key={`${offset}-b-${index}`}
              >
                {residue}
              </span>
            ))}
          </code>
        </div>
      </div>
    );
  }
  return (
    <div
      className={styles.alignmentViewport}
      role="region"
      tabIndex={0}
      aria-label="Pairwise amino acid alignment, shown in blocks of 50 positions"
    >
      {blocks}
    </div>
  );
}

function formatAlignment(alignment: ProteinAlignment) {
  const rows: string[] = [];
  for (let offset = 0; offset < alignment.columns; offset += 50) {
    const first = alignment.first.slice(offset, offset + 50);
    const second = alignment.second.slice(offset, offset + 50);
    const marks = [...first]
      .map((residue, index) =>
        residue === second[index]
          ? '|'
          : residue === '-' || second[index] === '-'
            ? ' '
            : proteinSubstitutionScore(
                  residue,
                  second[index],
                  alignment.options.matrix
                ) > 0
              ? ':'
              : '.'
      )
      .join('');
    rows.push(
      `A ${String(positionBefore(alignment.first, offset, alignment.firstStart + alignment.options.firstResidueNumber - 1)).padStart(4)}  ${first}`
    );
    rows.push(`             ${marks}`);
    rows.push(
      `B ${String(positionBefore(alignment.second, offset, alignment.secondStart + alignment.options.secondResidueNumber - 1)).padStart(4)}  ${second}`
    );
    rows.push('');
  }
  return rows.join('\n');
}

export default function ProteinSequenceAlignmentTool() {
  const [firstInput, setFirstInput] = useState(exampleFirst);
  const [secondInput, setSecondInput] = useState(exampleSecond);
  const [alignment, setAlignment] = useState<ProteinAlignment | null>(() =>
    alignProteinSequences(
      lysozymePrecursor,
      lysozymeMature,
      exampleAlignmentOptions
    )
  );
  const [error, setError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [exportFormat, setExportFormat] =
    useState<AlignmentExportFormat>('fasta');
  const [exportSelection, setExportSelection] =
    useState<AlignmentExportSelection>('both');
  const [exampleLoaded, setExampleLoaded] = useState(true);
  const [options, setOptions] = useState<ProteinAlignmentOptions>(
    exampleAlignmentOptions
  );
  const firstSequence = useMemo(() => {
    try {
      return normalizeProteinSequence(firstInput, 'Sequence A').length;
    } catch {
      return 0;
    }
  }, [firstInput]);
  const secondSequence = useMemo(() => {
    try {
      return normalizeProteinSequence(secondInput, 'Sequence B').length;
    } catch {
      return 0;
    }
  }, [secondInput]);

  function changeInput(which: 'first' | 'second', value: string) {
    if (which === 'first') setFirstInput(value);
    else setSecondInput(value);
    setAlignment(null);
    setError('');
    setCopyMessage('');
    setExampleLoaded(false);
  }

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setCopyMessage('');
    try {
      const first = normalizeProteinSequence(firstInput, 'Sequence A');
      const second = normalizeProteinSequence(secondInput, 'Sequence B');
      setAlignment(alignProteinSequences(first, second, options));
    } catch (reason) {
      setAlignment(null);
      setError(
        reason instanceof Error
          ? reason.message
          : 'Check both sequences and try again.'
      );
    }
  }

  async function copyAlignment() {
    if (!alignment) return;
    try {
      await navigator.clipboard.writeText(formatAlignment(alignment));
      setCopyMessage('Alignment copied.');
    } catch {
      setCopyMessage(
        'Copy is unavailable here. Select the alignment text and copy it.'
      );
    }
  }

  function downloadAlignment() {
    if (!alignment) return;
    const contents = formatProteinAlignmentExport(
      alignment,
      exportFormat,
      exportSelection
    );
    const mimeType =
      exportFormat === 'txt' ? 'text/plain' : 'text/plain;charset=utf-8';
    const url = URL.createObjectURL(new Blob([contents], { type: mimeType }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `protein-alignment-${exportSelection}.${exportFormat}`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setCopyMessage(
      `Saved ${exportSelection === 'both' ? 'both sequences' : `Sequence ${exportSelection === 'first' ? 'A' : 'B'}`} as ${exportFormat.toUpperCase()}.`
    );
  }

  function loadExample() {
    setFirstInput(exampleFirst);
    setSecondInput(exampleSecond);
    const exampleOptions = { ...options, secondResidueNumber: 19 };
    setOptions(exampleOptions);
    setAlignment(
      alignProteinSequences(lysozymePrecursor, lysozymeMature, exampleOptions)
    );
    setError('');
    setCopyMessage('');
    setExampleLoaded(true);
  }

  function clearInputs() {
    setFirstInput('');
    setSecondInput('');
    setAlignment(null);
    setError('');
    setCopyMessage('');
    setExampleLoaded(false);
  }

  return (
    <div className={styles.tool}>
      <form className={styles.inputPanel} onSubmit={compare}>
        <div className={styles.panelHeading}>
          <div>
            <p className={styles.eyebrow}>
              Two sequences · One clear comparison
            </p>
            <h2>Paste two protein sequences</h2>
            <p>
              Paste a raw sequence or a single FASTA record. Spaces, line
              breaks, and position numbers are handled for you.
            </p>
          </div>
          <div className={styles.inputActions}>
            <button type="button" onClick={loadExample}>
              Load example
            </button>
            <button type="button" onClick={clearInputs}>
              Clear
            </button>
          </div>
        </div>

        <div className={styles.sequenceInputs}>
          <label className={styles.sequenceField}>
            <span>
              <strong>Sequence A</strong>
              <small>
                {firstSequence
                  ? `${firstSequence} residues`
                  : 'Paste one sequence'}
              </small>
            </span>
            <textarea
              value={firstInput}
              onChange={(event) => changeInput('first', event.target.value)}
              placeholder={'>protein_name\nMKWVTFISLL...'}
              spellCheck={false}
              aria-label="Protein sequence A"
            />
          </label>
          <label className={styles.sequenceField}>
            <span>
              <strong>Sequence B</strong>
              <small>
                {secondSequence
                  ? `${secondSequence} residues`
                  : 'Paste one sequence'}
              </small>
            </span>
            <textarea
              value={secondInput}
              onChange={(event) => changeInput('second', event.target.value)}
              placeholder={'>related_protein\nMKWVTFISLL...'}
              spellCheck={false}
              aria-label="Protein sequence B"
            />
          </label>
        </div>

        <details className={styles.advancedSettings}>
          <summary>Advanced settings</summary>
          <button
            className={styles.resetSettings}
            type="button"
            onClick={() => setOptions(defaultAlignmentOptions)}
          >
            Reset defaults
          </button>
          <div className={styles.settingsGrid}>
            <label>
              <span>Alignment mode</span>
              <select
                value={options.mode}
                onChange={(event) =>
                  setOptions({
                    ...options,
                    mode: event.target.value as AlignmentMode,
                  })
                }
              >
                <option value="global">Global · align end to end</option>
                <option value="local">
                  Local · find the best matching region
                </option>
                <option value="semiglobal">
                  Semiglobal · allow free terminal overhangs
                </option>
              </select>
            </label>
            <label>
              <span>Substitution matrix</span>
              <select
                value={options.matrix}
                onChange={(event) =>
                  setOptions({
                    ...options,
                    matrix: event.target.value as ProteinMatrix,
                  })
                }
              >
                <option value="BLOSUM45">
                  BLOSUM45 · more distant proteins
                </option>
                <option value="BLOSUM62">BLOSUM62 · general purpose</option>
                <option value="BLOSUM80">BLOSUM80 · closer proteins</option>
                <option value="PAM250">PAM250 · more distant proteins</option>
              </select>
            </label>
            <label>
              <span>Gap open penalty</span>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={options.gapOpen}
                onChange={(event) =>
                  setOptions({
                    ...options,
                    gapOpen: Number(event.target.value),
                  })
                }
              />
            </label>
            <label>
              <span>Gap extension penalty</span>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={options.gapExtend}
                onChange={(event) =>
                  setOptions({
                    ...options,
                    gapExtend: Number(event.target.value),
                  })
                }
              />
            </label>
            <label>
              <span>Sequence A starts at residue</span>
              <input
                type="number"
                min="1"
                max="10000000"
                step="1"
                value={options.firstResidueNumber}
                onChange={(event) =>
                  setOptions({
                    ...options,
                    firstResidueNumber: residueStartValue(event.currentTarget),
                  })
                }
              />
            </label>
            <label>
              <span>Sequence B starts at residue</span>
              <input
                type="number"
                min="1"
                max="10000000"
                step="1"
                value={options.secondResidueNumber}
                onChange={(event) =>
                  setOptions({
                    ...options,
                    secondResidueNumber: residueStartValue(event.currentTarget),
                  })
                }
              />
            </label>
          </div>
          <label className={styles.maskControl}>
            <input
              type="checkbox"
              checked={options.maskLowComplexity}
              onChange={(event) =>
                setOptions({
                  ...options,
                  maskLowComplexity: event.target.checked,
                })
              }
            />
            <span>
              <strong>Mask low complexity</strong>
              <small>
                Simple 12 residue entropy filter. Masked positions score as
                unknown residues and remain visible in the alignment.
              </small>
            </span>
          </label>
          <p className={styles.settingsNote}>
            Settings take effect when you compare. Defaults: global alignment,
            BLOSUM62, gap open 10, extension 1.
          </p>
        </details>

        <div className={styles.formFooter}>
          <p>
            {options.mode === 'global'
              ? 'Global'
              : options.mode === 'local'
                ? 'Local'
                : 'Semiglobal'}{' '}
            alignment · {options.matrix} · gap open {options.gapOpen}, extension{' '}
            {options.gapExtend} · A starts {options.firstResidueNumber}, B
            starts {options.secondResidueNumber} · max 1,200 residues per
            sequence
          </p>
          <button className={styles.compareButton} type="submit">
            Compare sequences <span aria-hidden="true">→</span>
          </button>
        </div>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {exampleLoaded && (
          <p className={styles.exampleNote}>
            Example loaded: chicken lysozyme before and after its signal peptide
            is removed.{' '}
            <a
              href="https://www.uniprot.org/uniprotkb/P00698/entry"
              target="_blank"
              rel="noreferrer"
            >
              UniProt P00698 ↗
            </a>
          </p>
        )}
      </form>

      {alignment ? (
        <section
          className={styles.results}
          aria-labelledby="alignment-result-title"
          aria-live="polite"
        >
          <div className={styles.resultsHeading}>
            <div>
              <p className={styles.eyebrow}>Your result</p>
              <h2 id="alignment-result-title">
                Here’s how the sequences line up
              </h2>
              <p>
                {exampleLoaded
                  ? 'The mature lysozyme chain matches the end of the precursor; the unaligned prefix is its signal peptide.'
                  : 'Read across each block. Vertical bars mark exact matches; dashes show where a gap was added to line up the sequences.'}
              </p>
            </div>
            <div className={styles.resultActions}>
              <button type="button" onClick={copyAlignment}>
                Copy TXT
              </button>
            </div>
          </div>
          <div className={styles.metrics}>
            <div>
              <strong>
                {percent(alignment.identities, alignment.columns)}
              </strong>
              <span>Identical positions</span>
              <small>
                {alignment.identities} of {alignment.columns} columns
              </small>
            </div>
            <div>
              <strong>{alignment.similar}</strong>
              <span>Similar substitutions</span>
              <small>
                Different residues with a positive {alignment.options.matrix}{' '}
                score
              </small>
            </div>
            <div>
              <strong>{alignment.gaps}</strong>
              <span>Gap positions</span>
              <small>
                {alignment.gapRuns}{' '}
                {alignment.gapRuns === 1 ? 'gap run' : 'gap runs'}
              </small>
            </div>
            <div>
              <strong>{alignment.score}</strong>
              <span>Alignment score</span>
              <small>
                {alignment.options.matrix}, {alignment.options.mode} mode, gap
                open {alignment.options.gapOpen}, extension{' '}
                {alignment.options.gapExtend}
              </small>
            </div>
          </div>
          <p className={styles.rangeSummary}>
            A{' '}
            {alignedRange(
              alignment.first,
              alignment.options.firstResidueNumber + alignment.firstStart
            )}{' '}
            ({alignment.firstCoverage}% covered) · B{' '}
            {alignedRange(
              alignment.second,
              alignment.options.secondResidueNumber + alignment.secondStart
            )}{' '}
            ({alignment.secondCoverage}% covered)
          </p>
          <div className={styles.legend} aria-label="Alignment key">
            <span>
              <i className={styles.identicalKey} /> Identical
            </span>
            <span>
              <i className={styles.similarKey} /> Similar substitution
            </span>
            <span>
              <i className={styles.differentKey} /> Other substitution
            </span>
            <span>
              <i className={styles.gapKey} /> Gap
            </span>
          </div>
          <div
            className={styles.exportControls}
            aria-label="Alignment export options"
          >
            <label>
              <span>Sequences to save</span>
              <select
                value={exportSelection}
                onChange={(event) =>
                  setExportSelection(
                    event.target.value as AlignmentExportSelection
                  )
                }
              >
                <option value="both">Both aligned sequences</option>
                <option value="first">Sequence A only</option>
                <option value="second">Sequence B only</option>
              </select>
            </label>
            <label>
              <span>File format</span>
              <select
                value={exportFormat}
                onChange={(event) =>
                  setExportFormat(event.target.value as AlignmentExportFormat)
                }
              >
                <option value="fasta">Aligned FASTA</option>
                <option value="a3m">A3M</option>
                <option value="clustal">Clustal</option>
                <option value="txt">Plain text report</option>
              </select>
            </label>
            <p>
              FASTA keeps gap columns. A3M uses lowercase for insertions in
              Sequence B relative to Sequence A.
            </p>
            <button type="button" onClick={downloadAlignment}>
              Download {exportFormat.toUpperCase()}
            </button>
          </div>
          <AlignmentView alignment={alignment} />
          {alignment.options.maskLowComplexity && (
            <p className={styles.scoreNote}>
              Low complexity regions were masked for scoring. The alignment view
              keeps their original residue letters visible.
            </p>
          )}
          {copyMessage && (
            <p className={styles.copyStatus} role="status">
              {copyMessage}
            </p>
          )}
          <p className={styles.scoreNote}>
            {alignment.options.mode === 'global'
              ? 'This lines up the complete sequences.'
              : alignment.options.mode === 'semiglobal'
                ? 'This aligns the sequences while allowing free terminal overhangs.'
                : 'This reports the best matching subsequences.'}{' '}
            The score describes this alignment under the selected scoring rules;
            it is not a database search or a statistical significance result.
            Unknown X residues are scored neutrally against other residues.
          </p>
        </section>
      ) : (
        <section className={styles.emptyResult} aria-live="polite">
          <span aria-hidden="true">↗</span>
          <p>Your comparison will appear here.</p>
          <small>
            We’ll line up the full sequences and call out matches,
            substitutions, and gaps.
          </small>
        </section>
      )}
    </div>
  );
}
