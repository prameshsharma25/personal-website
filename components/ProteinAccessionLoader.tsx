import { useState } from 'react';
import { ACCESSION } from '../lib/protein-annotations';
import ProteinAccessionSearch from './ProteinAccessionSearch';
import styles from '../styles/ProteinAnnotations.module.css';

export default function ProteinAccessionLoader({
  slot,
  disabled,
  loading,
  onLoad,
  onCancel,
}: {
  slot: number;
  disabled: boolean;
  loading: boolean;
  onLoad: (accession: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const id = `comparison-uniprot-${slot}`;
  return (
    <form
      className={styles.accessionLoader}
      aria-label={`Load Protein ${slot} From UniProt`}
      onSubmit={(e) => {
        e.preventDefault();
        const accession = value.trim().toUpperCase();
        if (!ACCESSION.test(accession)) {
          setError(
            'Choose a search result or enter a canonical UniProt accession, such as Q96AE4. For an isoform, upload its structure instead.'
          );
          return;
        }
        setError('');
        onLoad(accession);
      }}
    >
      <label htmlFor={id}>UniProt Accession For Protein {slot}</label>
      <ProteinAccessionSearch
        id={id}
        value={value}
        disabled={disabled || loading}
        onChange={(value) => {
          setValue(value);
          setError('');
        }}
      >
        <button type="submit" disabled={disabled || loading || !value.trim()}>
          {loading ? `Loading Protein ${slot}…` : `Load Protein ${slot}`}
        </button>
        {loading && (
          <button type="button" onClick={onCancel}>
            Cancel Loading Protein {slot}
          </button>
        )}
      </ProteinAccessionSearch>
      <p className={styles.small}>
        Retrieves an existing AlphaFold DB prediction for this accession.
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </form>
  );
}
