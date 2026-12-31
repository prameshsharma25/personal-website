import { useState } from 'react';
import ProteinForcesModel from './ProteinForcesModel';
import styles from '../styles/BiologyResources.module.css';
import folding from '../styles/ProteinFolding.module.css';

export default function ProteinFoldingPreview() {
  const [ready, setReady] = useState(false);
  return (
    <figure
      className={`${styles.preview} ${folding.preview}`}
      aria-label="BPTI protein with a sulfur bridge"
    >
      <p className={styles.previewTitle}>Tiny contacts. A stable shape.</p>
      <ProteinForcesModel
        topic="disulfide"
        close={false}
        guides
        rotation={0}
        onReady={setReady}
      />
      <figcaption>
        {ready
          ? 'Drag to turn · Scroll to explore the page'
          : 'A real protein, with bonds and contacts to explore.'}
      </figcaption>
    </figure>
  );
}
