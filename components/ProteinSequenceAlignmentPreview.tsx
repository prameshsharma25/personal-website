import { useState } from 'react';
import styles from '../styles/ProteinSequenceAlignmentPreview.module.css';

export default function ProteinSequenceAlignmentPreview() {
  const [focus, setFocus] = useState<'matches' | 'gaps' | 'score'>('matches');

  const focusDetails = {
    matches: {
      label: 'IDENTITY',
      text: 'Matching residues line up in the mature protein.',
    },
    gaps: {
      label: 'GAP REGION',
      text: 'The leading gap marks the signal peptide removed during maturation.',
    },
    score: {
      label: 'SCORING',
      text: 'Substitutions and gaps contribute to the alignment score.',
    },
  }[focus];

  return (
    <figure
      className={styles.preview}
      aria-label="Example protein sequence alignment"
    >
      <figcaption className={styles.header}>
        <span>PAIRWISE ALIGNMENT</span>
        <span>CHICKEN LYSOZYME</span>
      </figcaption>
      <div className={styles.card}>
        <p>Same protein · two forms</p>
        <div className={`${styles.sequenceRow} ${styles.precursorRow} ${focus === 'matches' ? styles.emphasized : ''}`}>
          <span>Precursor</span>
          <code>MRSLLILVLCFLPLAALGKVFGRCELAA</code>
        </div>
        <div className={`${styles.sequenceRow} ${styles.marksRow} ${focus === 'matches' ? styles.emphasized : ''}`}>
          <span />
          <code className={styles.marks}> |||||||||||</code>
        </div>
        <div className={`${styles.sequenceRow} ${styles.matureRow} ${focus === 'gaps' ? styles.emphasized : ''}`}>
          <span>Mature</span>
          <code>
            <i>------------------</i>KVFGRCELAAAMKRHGLDNY
          </code>
        </div>
        <div className={styles.note}>
          <span aria-hidden="true">↳</span>
          <p>18-residue signal peptide removed</p>
        </div>
        <div className={styles.interaction}>
          <div className={styles.controls} role="group" aria-label="Explore the alignment">
            {(['matches', 'gaps', 'score'] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={focus === item}
                onClick={() => setFocus(item)}
              >
                {item === 'gaps' ? 'Gaps' : item[0].toUpperCase() + item.slice(1)}
              </button>
            ))}
          </div>
          <p aria-live="polite"><strong>{focusDetails.label}</strong>{focusDetails.text}</p>
        </div>
      </div>
      <p className={styles.footer}>Select a feature to explore the alignment</p>
    </figure>
  );
}
