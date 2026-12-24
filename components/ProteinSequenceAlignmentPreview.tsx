import styles from '../styles/ProteinSequenceAlignmentPreview.module.css';

export default function ProteinSequenceAlignmentPreview() {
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
        <div className={styles.sequenceRow}>
          <span>Precursor</span>
          <code>MRSLLILVLCFLPLAALGKVFGRCELAA</code>
        </div>
        <div className={styles.sequenceRow}>
          <span />
          <code className={styles.marks}> |||||||||||</code>
        </div>
        <div className={styles.sequenceRow}>
          <span>Mature</span>
          <code>
            <i>------------------</i>KVFGRCELAAAMKRHGLDNY
          </code>
        </div>
        <div className={styles.note}>
          <span aria-hidden="true">↳</span>
          <p>18-residue signal peptide removed</p>
        </div>
      </div>
      <p className={styles.footer}>
        Matches, substitutions, and gaps at a glance
      </p>
    </figure>
  );
}
