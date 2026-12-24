import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  alignProteinSequences,
  normalizeProteinSequence,
  proteinSubstitutionScore,
  lysozymeMature,
  lysozymePrecursor,
  type ProteinAlignment,
} from '../lib/protein-sequence-alignment';
import styles from '../styles/ProteinSequenceAlignment.module.css';

const exampleFirst = `>Chicken lysozyme precursor | UniProt P00698\n${lysozymePrecursor}`;
const exampleSecond = `>Chicken lysozyme mature chain | UniProt P00698 residues 19–147\n${lysozymeMature}`;

function percent(value: number, total: number) {
  return `${((value / total) * 100).toFixed(1)}%`;
}

function positionBefore(sequence: string, end: number) {
  let position = 0;
  for (let index = 0; index < end; index++) {
    if (sequence[index] !== '-') position++;
  }
  return position + 1;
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
      return proteinSubstitutionScore(residue, other) > 0 ? ':' : '.';
    });
    blocks.push(
      <div className={styles.alignmentBlock} key={offset}>
        <div className={styles.alignmentRow}>
          <span className={styles.rowLabel}>
            A {positionBefore(alignment.first, offset)}
          </span>
          <code>
            {[...first].map((residue, index) => (
              <span
                className={
                  residue === '-'
                    ? styles.gap
                    : residue === second[index]
                      ? styles.identical
                      : proteinSubstitutionScore(residue, second[index]) > 0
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
            B {positionBefore(alignment.second, offset)}
          </span>
          <code>
            {[...second].map((residue, index) => (
              <span
                className={
                  residue === '-'
                    ? styles.gap
                    : residue === first[index]
                      ? styles.identical
                      : proteinSubstitutionScore(residue, first[index]) > 0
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
            : proteinSubstitutionScore(residue, second[index]) > 0
              ? ':'
              : '.'
      )
      .join('');
    rows.push(
      `A ${String(positionBefore(alignment.first, offset)).padStart(4)}  ${first}`
    );
    rows.push(`             ${marks}`);
    rows.push(
      `B ${String(positionBefore(alignment.second, offset)).padStart(4)}  ${second}`
    );
    rows.push('');
  }
  return rows.join('\n');
}

export default function ProteinSequenceAlignmentTool() {
  const [firstInput, setFirstInput] = useState(exampleFirst);
  const [secondInput, setSecondInput] = useState(exampleSecond);
  const [alignment, setAlignment] = useState<ProteinAlignment | null>(() =>
    alignProteinSequences(lysozymePrecursor, lysozymeMature)
  );
  const [error, setError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [exampleLoaded, setExampleLoaded] = useState(true);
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
      setAlignment(alignProteinSequences(first, second));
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

  function loadExample() {
    setFirstInput(exampleFirst);
    setSecondInput(exampleSecond);
    setAlignment(alignProteinSequences(lysozymePrecursor, lysozymeMature));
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

        <div className={styles.formFooter}>
          <p>
            Full-length alignment · BLOSUM62 · max 1,200 residues per sequence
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
            <button type="button" onClick={copyAlignment}>
              Copy alignment
            </button>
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
              <small>Different residues with a positive BLOSUM62 score</small>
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
              <small>BLOSUM62 with gap-open 10, extension 1</small>
            </div>
          </div>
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
          <AlignmentView alignment={alignment} />
          {copyMessage && (
            <p className={styles.copyStatus} role="status">
              {copyMessage}
            </p>
          )}
          <p className={styles.scoreNote}>
            This lines up the complete sequences. The score describes this
            alignment under the selected scoring rules; it is not a database
            search or a statistical significance result. Unknown X residues are
            scored neutrally against other residues.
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

      <section
        className={styles.nextSteps}
        aria-label="Explore related biology tools"
      >
        <article>
          <p className={styles.eyebrow}>Want to know what a region does?</p>
          <h2>Take your sequence to the Annotation Explorer.</h2>
          <p>
            Connect protein regions to UniProt and InterPro evidence, or compare
            their structures.
          </p>
          <Link href="/tools/protein-annotations">
            Open Protein Annotation Explorer →
          </Link>
        </article>
        <article>
          <p className={styles.eyebrow}>New to protein sequences?</p>
          <h2>Start with the amino acid building blocks.</h2>
          <p>
            See how the order of amino acids gives a protein its starting
            instructions.
          </p>
          <Link href="/resources/biology/amino-acids">Explore Lesson 01 →</Link>
        </article>
      </section>
    </div>
  );
}
