import { useId, useState } from 'react';
import SecondaryStructureDrawing from './SecondaryStructureDrawing';
import ProteinHierarchyModel from './ProteinHierarchyModel';
import useSavedLessonTopic from './useSavedLessonTopic';
import shared from '../styles/BiologyLesson.module.css';
import styles from '../styles/ProteinStructureHierarchy.module.css';

const levels = [
  {
    name: 'Primary',
    short: 'The sequence',
    title: 'Start with the order of the parts.',
    text: 'A protein begins as amino acids linked in a particular order. This sequence is its primary structure. Even a small change in the order can affect how the protein behaves.',
    example:
      'This is the beginning of the chicken lysozyme sequence. Each letter stands for one amino acid; the order continues through all 129 positions.',
  },
  {
    name: 'Secondary',
    short: 'Local shapes',
    title: 'Nearby parts can make repeating shapes.',
    text: 'Short stretches of the chain can coil into an alpha helix or fold into a beta sheet. Bonds between backbone atoms help hold these local shapes together.',
    example:
      'Lysozyme contains alpha helices and beta-sheet strands. The drawing separates these local shapes so they are easier to compare.',
  },
  {
    name: 'Tertiary',
    short: 'One chain’s shape',
    title: 'The whole chain folds into a 3D shape.',
    text: 'The helices, sheets, and connecting stretches fit together to make the overall shape of one protein chain. That three-dimensional shape can help the chain do its job.',
    example:
      'Example: ubiquitin is one folded chain. In the model, its helices, sheet, and loops fit into one compact shape.',
  },
  {
    name: 'Quaternary',
    short: 'Several chains together',
    title: 'Some proteins work as a team of chains.',
    text: 'When two or more folded protein chains join, their arrangement is called quaternary structure. A protein made from just one chain does not have this level.',
    example:
      'Example: hemoglobin has four protein chains that work together to carry oxygen in blood.',
  },
] as const;

const lysozymeSequence = [
  'KVFGRCELAAAMKRHGLDNYRGYSLG',
  'NWVCAAKFESNFNTQATNRNTDGSTD',
  'YGILQINSRWWCNDGRTPGSRNLCNI',
  'PCSALLSSDITASVNCAKKIVSDGNG',
  'MNAWVAWRNRCKGTDVQAWIRGCRL',
];

export default function ProteinStructureHierarchyLesson() {
  const id = useId();
  const [level, setLevel] = useSavedLessonTopic('protein-structure');
  const [answer, setAnswer] = useState<'tertiary' | 'quaternary' | null>(null);
  const current = levels[level];

  return (
    <>
      <section
        id="lesson"
        className={shared.lesson}
        aria-label="Explore protein structure levels"
      >
        <ol
          className={`${shared.steps} ${styles.levels}`}
          aria-label="Protein structure levels"
        >
          {levels.map((item, index) => (
            <li key={item.name}>
              <button
                type="button"
                aria-pressed={level === index}
                aria-controls={`${id}-level`}
                onClick={() => setLevel(index)}
              >
                <span aria-hidden="true">{index + 1}</span>
                {item.name}
              </button>
            </li>
          ))}
        </ol>
        <div className={shared.lessonBody}>
          <div
            className={shared.explanation}
            id={`${id}-level`}
            aria-live="polite"
          >
            <p className={shared.stepCount}>
              {current.name} structure · {current.short}
            </p>
            <h2>{current.title}</h2>
            <p>{current.text}</p>
            <div className={shared.tryThis}>
              <span>A real example</span>
              <p>{current.example}</p>
            </div>
            <div className={shared.stepNavigation}>
              <button
                type="button"
                disabled={level === 0}
                onClick={() => setLevel(level - 1)}
              >
                ← Back
              </button>
              <button
                type="button"
                disabled={level === levels.length - 1}
                onClick={() => setLevel(level + 1)}
              >
                Next →
              </button>
            </div>
          </div>
          <figure className={`${shared.stage} ${styles.stage}`}>
            <div className={shared.visualHeader}>
              <span>{current.name} structure</span>
              <span>
                {level === 0
                  ? 'Amino-acid sequence'
                  : level === 1
                    ? 'Secondary-structure schematic'
                    : 'Experimental structure'}
              </span>
            </div>
            {level === 0 ? (
              <div
                className={styles.sequenceView}
                role="img"
                aria-label="Complete sequence of 129 amino acids in chicken lysozyme, shown as one-letter amino-acid codes"
              >
                <p>Chicken lysozyme · chain A · 129 amino acids</p>
                <div>
                  {lysozymeSequence.map((line, index) => (
                    <code key={line}>
                      <span>{String(index * 26 + 1).padStart(3, '0')}</span>
                      {line}
                    </code>
                  ))}
                </div>
                <small>
                  Each letter is one amino acid. The sequence order is the
                  primary structure.
                </small>
              </div>
            ) : level === 1 ? (
              <SecondaryStructureDrawing />
            ) : (
              <>
                <ProteinHierarchyModel
                  key={level}
                  kind={level === 2 ? 'tertiary' : 'quaternary'}
                />
              </>
            )}
          </figure>
        </div>
      </section>
      <section className={shared.check} aria-labelledby={`${id}-question`}>
        <div>
          <p className={shared.eyebrow}>Try one question</p>
          <h2 id={`${id}-question`}>
            A protein has four chains joined together. Which level describes how
            the chains assemble?
          </h2>
        </div>
        <div>
          <div className={shared.answers}>
            <button
              type="button"
              aria-pressed={answer === 'tertiary'}
              onClick={() => setAnswer('tertiary')}
            >
              Tertiary
            </button>
            <button
              type="button"
              aria-pressed={answer === 'quaternary'}
              onClick={() => setAnswer('quaternary')}
            >
              Quaternary
            </button>
          </div>
          {answer && (
            <p className={styles.feedback} role="status">
              {answer === 'quaternary'
                ? 'That’s it. Quaternary structure describes multiple protein chains assembled together.'
                : 'Tertiary describes the folded shape of one chain. The arrangement of several chains is quaternary structure.'}
            </p>
          )}
        </div>
      </section>
      <p className={styles.takeaway}>
        <strong>Remember:</strong> sequence → local shapes → one chain’s 3D
        shape → (sometimes) several chains together.
      </p>
      <details className={shared.sources}>
        <summary>Go deeper: structure levels and examples</summary>
        <p>
          These four names describe different views of protein structure. A
          protein may have primary, secondary, and tertiary structure without
          having quaternary structure; that last level requires multiple chains
          assembled together.
        </p>
        <ul>
          <li>
            <a
              href="https://openstax.org/books/biology-2e/pages/3-4-proteins"
              target="_blank"
              rel="noreferrer"
            >
              OpenStax Biology 2e: Proteins
            </a>
          </li>
          <li>
            <a
              href="https://www.rcsb.org/structure/1LYZ"
              target="_blank"
              rel="noreferrer"
            >
              RCSB PDB 1LYZ: chicken lysozyme and the sequence shown above
            </a>
          </li>
          <li>
            <a
              href="https://www.rcsb.org/structure/1UBQ"
              target="_blank"
              rel="noreferrer"
            >
              RCSB PDB 1UBQ: ubiquitin, a single folded chain
            </a>
          </li>
          <li>
            <a
              href="https://www.rcsb.org/structure/4HHB"
              target="_blank"
              rel="noreferrer"
            >
              RCSB PDB 4HHB: human hemoglobin with four chains
            </a>
          </li>
        </ul>
      </details>
    </>
  );
}
