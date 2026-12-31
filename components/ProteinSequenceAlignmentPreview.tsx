import featureStyles from '../styles/ToolFeatureCards.module.css';
import { useState, type CSSProperties } from 'react';
import styles from '../styles/ProteinSequenceAlignmentPreview.module.css';

export default function ProteinSequenceAlignmentPreview() {
  const [focus, setFocus] = useState<'matches' | 'gaps' | 'score'>('matches');

  const features = {
    matches: {
      color: '#eee68c',
      label: 'Sequence Identity',
      text: 'Marks identical amino acids at matching aligned positions, making conserved regions easy to spot across the two sequences.',
      topics: ['Matching positions', 'Sequence identity', 'Alignment view'],
    },
    gaps: {
      color: '#f1c4a1',
      label: 'Insertions And Deletions',
      text: 'Shows positions where residues do not align directly. Gaps represent insertions or deletions between the compared sequences and affect how the alignment is interpreted.',
      topics: ['Gap placement', 'Insertions and deletions', 'Aligned regions'],
    },
    score: {
      color: '#bdcfe1',
      label: 'How The Score Is Calculated',
      text: 'The alignment score weighs matches, substitutions, and gaps using the selected scoring settings. Review the breakdown to see which features contribute most.',
      topics: ['Matches', 'Substitutions', 'Gaps'],
    },
  };
  const focusDetails = features[focus];

  return (
    <figure
      className={styles.preview}
      aria-label="Example protein sequence alignment"
      data-focus={focus}
      style={{ '--focus-color': focusDetails.color } as CSSProperties}
    >
      <figcaption className={styles.header}>
        <span>Pairwise Alignment</span>
      </figcaption>
      <div className={styles.card} data-focus={focus}>
        <p>Two Sequences · One Alignment</p>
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
            className={featureStyles.card}
            style={{ '--tone': features[item].color } as CSSProperties}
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
    </figure>
  );
}
