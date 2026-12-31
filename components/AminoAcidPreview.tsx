import { useState } from 'react';
import AminoAcidModel from './AminoAcidModel';
import styles from '../styles/BiologyResources.module.css';
import folding from '../styles/ProteinFolding.module.css';

export default function AminoAcidPreview() {
  const [ready, setReady] = useState(false);
  return (
    <figure
      className={`${styles.preview} ${folding.preview}`}
      aria-label="Lysozyme built from amino acids"
    >
      <p className={styles.previewTitle}>Tiny parts. One protein.</p>
      <AminoAcidModel view="chain" selected="serine" onReady={setReady} />
      <figcaption>
        {ready && (
          <>
            Drag to turn · Scroll to explore the page
            <br />
          </>
        )}
        Orange marks one of 129 building blocks.
      </figcaption>
    </figure>
  );
}
