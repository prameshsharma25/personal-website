import { useId, useState, type ReactNode } from 'react';
import styles from '../styles/ProteinAnnotations.module.css';

export default function ProteinSourcePicker({
  slot,
  upload,
  accession,
  onChange,
}: {
  slot: number;
  upload: ReactNode;
  accession: ReactNode;
  onChange: () => void;
}) {
  const [source, setSource] = useState<'upload' | 'accession'>('upload');
  const id = useId();
  return (
    <div className={styles.sourcePicker}>
      <div
        className={styles.sourceToggle}
        role="group"
        aria-label={`Protein ${slot} Source`}
      >
        {(
          [
            ['upload', 'Upload File'],
            ['accession', 'UniProt Accession'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={source === value}
            aria-controls={`${id}-${value}`}
            onClick={() => {
              if (source !== value) {
                onChange();
                setSource(value);
              }
            }}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              {value === 'upload' ? (
                <path d="M7 3h7l4 4v14H6V3h1m7 0v5h4M12 17v-6m-3 3 3-3 3 3" />
              ) : (
                <>
                  <path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2" />
                </>
              )}
            </svg>
            {label}
          </button>
        ))}
      </div>
      {/* Keep drafts mounted when switching sources. Only the chosen form is exposed. */}
      <div id={`${id}-upload`} hidden={source !== 'upload'}>
        {upload}
      </div>
      <div id={`${id}-accession`} hidden={source !== 'accession'}>
        {accession}
      </div>
    </div>
  );
}
