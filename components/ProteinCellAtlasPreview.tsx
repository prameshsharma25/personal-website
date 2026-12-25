import styles from '../styles/ProteinCellAtlasPreview.module.css';

export default function ProteinCellAtlasPreview() {
  return (
    <div className={styles.preview}>
      <iframe
        className={styles.model}
        src="/cell-atlas/index.html?preview=1"
        title="Animated 3D cell model from the Cell Atlas"
        loading="lazy"
        tabIndex={-1}
        aria-hidden="true"
      />
      <div className={styles.caption} aria-hidden="true">
        <span className={styles.liveDot} />
        Interactive cell atlas
      </div>
    </div>
  );
}
