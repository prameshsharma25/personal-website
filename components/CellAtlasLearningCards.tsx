import type { CSSProperties } from 'react';
import featureStyles from '../styles/ToolFeatureCards.module.css';
import ToolPreviewFeatureSymbol, {
  type ToolPreviewFeatureSymbolName,
} from './ToolPreviewFeatureSymbol';
import styles from '../styles/CellAtlasLearningCards.module.css';

export type CellAtlasPreviewStep = 'anatomy' | 'navigation' | 'function';
export type CellAtlasCalloutTarget = 'nucleus' | 'membrane' | 'golgi';

const cardOrder: CellAtlasPreviewStep[] = ['anatomy', 'navigation', 'function'];

export const cellAtlasSteps: Record<
  CellAtlasPreviewStep,
  {
    color: string;
    symbol: ToolPreviewFeatureSymbolName;
    title: string;
    detailTitle: string;
    description: string;
    topics: string[];
    callout: {
      target: CellAtlasCalloutTarget;
      title: string;
    };
  }
> = {
  anatomy: {
    color: '#a5dbb2',
    symbol: 'cell',
    title: 'Cell Anatomy',
    detailTitle: 'Explore Cell Structures',
    description:
      'Select structures to view their locations and relationships within the model.',
    topics: ['Cell membrane', 'Cytoplasm', 'Nucleus'],
    callout: {
      target: 'nucleus',
      title: 'Nucleus',
    },
  },
  navigation: {
    color: '#7cddd6',
    symbol: 'orbit',
    title: '3D Navigation',
    detailTitle: 'Navigate The 3D Model',
    description:
      'Rotate and select the model to inspect structures from different angles.',
    topics: ['Rotate', 'Select', 'Inspect'],
    callout: {
      target: 'membrane',
      title: 'Membrane',
    },
  },
  function: {
    color: '#d8cdbb',
    symbol: 'network',
    title: 'Cell Functions',
    detailTitle: 'Common Cell Functions',
    description:
      'Cells convert nutrients into usable energy, produce proteins, and transport materials to support normal activity.',
    topics: ['Energy production', 'Protein production', 'Material transport'],
    callout: {
      target: 'golgi',
      title: 'Golgi',
    },
  },
};

export default function CellAtlasLearningCards({
  activeStep,
  onStepChange,
}: {
  activeStep: CellAtlasPreviewStep;
  onStepChange: (step: CellAtlasPreviewStep) => void;
}) {
  const activeCard = cellAtlasSteps[activeStep];

  return (
    <section className={styles.guide} aria-labelledby="cell-atlas-guide-title">
      <header className={styles.heading}>
        <h2 id="cell-atlas-guide-title">Explore The Cell</h2>
      </header>
      <div className={styles.cards} role="group" aria-label="Cell Atlas guide">
        {cardOrder.map((step) => {
          const card = cellAtlasSteps[step];
          return (
            <button
              key={step}
              className={`${styles.card} ${featureStyles.card}`}
              type="button"
              aria-pressed={activeStep === step}
              aria-controls="cell-atlas-guide-detail"
              style={{ '--tone': card.color } as CSSProperties}
              data-symbol={card.symbol}
              onClick={() => onStepChange(step)}
            >
              <span className={styles.symbol}>
                <ToolPreviewFeatureSymbol name={card.symbol} />
              </span>
              <span className={styles.cardCopy}>
                <span className={styles.cardTitle}>{card.title}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div
        className={styles.detail}
        id="cell-atlas-guide-detail"
        data-step={activeStep}
        style={{ '--feature-color': activeCard.color } as CSSProperties}
        aria-live="polite"
        aria-atomic="true"
      >
        <h3>{activeCard.detailTitle}</h3>
        <p>{activeCard.description}</p>
        <ul aria-label={`Topics in ${activeCard.title}`}>
          {activeCard.topics.map((topic) => (
            <li key={topic}>{topic}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
