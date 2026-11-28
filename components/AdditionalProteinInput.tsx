import { useEffect, useRef, useState } from 'react';
import type { ProteinInput } from '../lib/protein-annotations';
import { ANNOTATION_LIMITS } from '../lib/protein-annotations';
import { parseProteinStructure } from '../lib/protein-input';
import { parseAccessionModel } from '../lib/protein-accession-model';
import { proteinColor } from '../lib/protein-multiple';
import ProteinSourcePicker from './ProteinSourcePicker';
import ProteinAccessionLoader from './ProteinAccessionLoader';
import styles from '../styles/ProteinAnnotations.module.css';

export default function AdditionalProteinInput({
  number,
  input,
  chain,
  onLoad,
  onChain,
  onRemove,
  hidden,
  children,
}: {
  number: number;
  input: ProteinInput | null;
  chain: string;
  hidden: boolean;
  onLoad: (input: ProteinInput) => void;
  onChain: (chain: string) => void;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const pending = useRef({
    generation: 0,
    controller: null as AbortController | null,
  });
  const cancel = () => {
    pending.current.generation++;
    pending.current.controller?.abort();
    setBusy('');
    setError('');
  };
  useEffect(() => {
    const request = pending.current;
    return () => {
      request.generation++;
      request.controller?.abort();
    };
  }, []);
  async function load(kind: 'file' | 'accession', value: File | string) {
    cancel();
    const generation = pending.current.generation,
      controller = new AbortController();
    pending.current.controller = controller;
    setBusy(kind);
    try {
      let protein: ProteinInput;
      if (kind === 'file') {
        const file = value as File;
        if (file.size > ANNOTATION_LIMITS.bytes)
          throw new Error('Choose a structure up to 5 MB.');
        if (!/\.(pdb|cif|mmcif)$/i.test(file.name))
          throw new Error('Choose a PDB or mmCIF structure.');
        protein = parseProteinStructure(
          new TextDecoder('utf-8', { fatal: true }).decode(
            await file.arrayBuffer()
          ),
          file.name
        );
      } else {
        const response = await fetch(
          `/api/protein-annotations?kind=model&id=${encodeURIComponent(value as string)}`,
          {
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(25000),
            ]),
          }
        );
        const data = await response.json();
        if (!response.ok)
          throw new Error(data?.error || 'The structure could not be loaded.');
        protein = parseAccessionModel(value as string, data);
      }
      if (
        generation === pending.current.generation &&
        !controller.signal.aborted
      )
        onLoad(protein);
    } catch (e) {
      if (
        generation === pending.current.generation &&
        !controller.signal.aborted
      )
        setError(
          e instanceof Error ? e.message : 'The structure could not be opened.'
        );
    } finally {
      if (generation === pending.current.generation) {
        setBusy('');
        pending.current.controller = null;
      }
    }
  }
  return (
    <div
      hidden={hidden}
      className={`${styles.inputPanel} ${styles.additionalProtein}`}
      role="group"
      aria-label={`Protein ${number} Input`}
      style={{ borderTopColor: proteinColor(number) }}
    >
      <h3 className={styles.proteinSlotHeading}>
        Protein {number} <span>Structure</span>
      </h3>
      <ProteinSourcePicker
        slot={number}
        onChange={cancel}
        upload={
          <>
            <label htmlFor={`protein-upload-${number}`}>
              Protein {number} Structure
            </label>
            <input
              id={`protein-upload-${number}`}
              type="file"
              accept=".pdb,.cif,.mmcif"
              onChange={(e) => {
                if (e.target.files?.[0]) void load('file', e.target.files[0]);
                e.target.value = '';
              }}
            />
            <p className={styles.small}>
              PDB or mmCIF. Up to 5 MB and 2,000 residues per chain.
            </p>
          </>
        }
        accession={
          <ProteinAccessionLoader
            slot={number}
            disabled={false}
            loading={busy === 'accession'}
            onLoad={(id) => void load('accession', id)}
            onCancel={cancel}
          />
        }
      />
      {busy && <p role="status">Loading Protein {number}…</p>}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <p className={styles.loadedFile}>
        <strong>{input?.name || 'No Structure Loaded'}</strong>
        <br />
        {input ? 'Structure Ready' : 'Upload A Structure Or Load An Accession'}
      </p>
      {children}
      {input?.origin && (
        <details className={styles.sourceDetails}>
          <summary>Structure Source</summary>
          <p className={styles.small}>{input.origin}</p>
        </details>
      )}
      {input && (
        <label>
          Protein {number} Chain
          <select value={chain} onChange={(e) => onChain(e.target.value)}>
            {input.chains.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id || 'Unnamed'} · {c.residues.length} Residues
              </option>
            ))}
          </select>
        </label>
      )}
      <button type="button" onClick={onRemove}>
        Remove Protein {number}
      </button>
    </div>
  );
}
