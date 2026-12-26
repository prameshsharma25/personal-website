import { useState, type CSSProperties } from 'react';
import styles from '../styles/ProteinSequenceAlignmentPreview.module.css';

export default function ProteinSequenceAlignmentPreview() {
  const [focus, setFocus] = useState<'matches' | 'gaps' | 'score'>('matches');

  const focusDetails = {
    matches: {
      label: 'IDENTITY',
      text:
        'Highlights matching positions to make sequence identity easier to inspect.',
      topics: ['Matching positions', 'Sequence identity', 'Alignment view'],
    },
    gaps: {
      label: 'GAP REGION',
      text:
        'Shows where gaps occur in an alignment and how they separate aligned regions.',
      topics: ['Gap placement', 'Insertions and deletions', 'Aligned regions'],
    },
    score: {
      label: 'SCORING',
      text:
        'Explains how matches, substitutions, and gaps contribute to the alignment score.',
      topics: ['Matches', 'Substitutions', 'Gaps'],
    },
  }[focus];

  return (
    <figure
      className={styles.preview}
      aria-label="Example protein sequence alignment"
      data-focus={focus}
    >
      <figcaption className={styles.header}>
        <span>PAIRWISE ALIGNMENT</span>
      </figcaption>
      <div className={styles.card} data-focus={focus}>
        <p>Two sequences · one alignment</p>
        <div
          className={`${styles.sequenceRow} ${styles.precursorRow} ${focus === 'matches' ? styles.emphasized : ''}`}
        >
          <span>Sequence A</span>
          <code>
            {'MRSLLILVLCFLPLAALGKVFGRCELAA'.split('').map((residue, index) => (
              <span key={`${residue}-${index}`}>{residue}</span>
            ))}
          </code>
        </div>
        <div
          className={`${styles.sequenceRow} ${styles.marksRow} ${focus === 'matches' ? styles.emphasized : ''}`}
        >
          <span />
          <code className={styles.marks}>
            {' '}
            {Array.from({ length: 11 }, (_, index) => (
              <span
                key={index}
                style={{ '--mark-index': index } as CSSProperties}
              >
                |
              </span>
            ))}
          </code>
        </div>
        <div
          className={`${styles.sequenceRow} ${styles.matureRow} ${focus === 'gaps' ? styles.emphasized : ''}`}
        >
          <span>Sequence B</span>
          <code>
            <i data-active={focus === 'gaps'}>------------------</i>
            {'KVFGRCELAAAMKRHGLDNY'.split('').map((residue, index) => (
              <span key={`${residue}-${index}`}>{residue}</span>
            ))}
          </code>
        </div>
        <div className={styles.note}>
          <span aria-hidden="true">↳</span>
          <p>Gaps mark unaligned positions</p>
        </div>
      </div>
      <div
        className={styles.featureCards}
        role="group"
        aria-label="Explore alignment features"
      >
        {(['matches', 'gaps', 'score'] as const).map((item, index) => (
          <button
            key={item}
            type="button"
            aria-pressed={focus === item}
            onClick={() => setFocus(item)}
          >
            <span aria-hidden="true">
              {index === 0 ? '│' : index === 1 ? '—' : 'Σ'}
            </span>
            <strong>
              {item === 'gaps'
                ? 'Gap Region'
                : item === 'score'
                  ? 'Score'
                  : 'Matches'}
            </strong>
          </button>
        ))}
      </div>
      <div className={styles.detail} aria-live="polite" aria-atomic="true">
        <div key={focus} className={styles.detailContent}>
          <h3>{focusDetails.label}</h3>
          <p>{focusDetails.text}</p>
          <ul className={styles.detailTopics} aria-label="Alignment details">
            {focusDetails.topics.map((topic) => (
              <li key={topic}>{topic}</li>
            ))}
          </ul>
          {focus === 'score' && (
            <div className={styles.scoreBreakdown} aria-hidden="true">
              <span style={{ '--bar-width': '76%' } as CSSProperties}>
                <i />
                Matches
              </span>
              <span style={{ '--bar-width': '42%' } as CSSProperties}>
                <i />
                Substitutions
              </span>
              <span style={{ '--bar-width': '24%' } as CSSProperties}>
                <i />
                Gaps
              </span>
            </div>
          )}
        </div>
      </div>
      <p className={styles.footer}>Select a feature to explore the alignment</p>
    </figure>
  );
}
