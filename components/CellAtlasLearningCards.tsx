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
    symbol: ToolPreviewFeatureSymbolName;
    title: string;
    caption: string;
    detailTitle: string;
    description: string;
    topics: string[];
    callout: {
      target: CellAtlasCalloutTarget;
      title: string;
      description: string;
    };
  }
> = {
  anatomy: {
    symbol: 'cell',
    title: 'Cell anatomy',
    caption: 'Membrane · cytoplasm · nucleus',
    detailTitle: 'Start with the cell boundary',
    description:
      'Trace the membrane and cytoplasm around the highlighted nucleus, which stores DNA and coordinates cell activity.',
    topics: ['Cell membrane', 'Cytoplasm', 'Nucleus'],
    callout: {
      target: 'nucleus',
      title: 'Nucleus',
      description: 'Stores DNA · coordinates cell activity',
    },
  },
  navigation: {
    symbol: 'orbit',
    title: '3D navigation',
    caption: 'Rotate · zoom · inspect',
    detailTitle: 'Explore the whole-cell model',
    description:
      'Drag to rotate; scroll or pinch to zoom. The closer view makes each structure easier to inspect from different angles.',
    topics: ['Rotate', 'Zoom', 'Inspect'],
    callout: {
      target: 'membrane',
      title: 'Whole-cell view',
      description: 'Drag to rotate · scroll or pinch to zoom',
    },
  },
  function: {
    symbol: 'network',
    title: 'Cell functions',
    caption: 'ER · Golgi · mitochondria',
    detailTitle: 'Follow how cell systems work',
    description:
      'Follow the ER to the Golgi, which sorts and packages proteins. Compare both with mitochondria that supply energy.',
    topics: ['Endoplasmic reticulum', 'Golgi apparatus', 'Mitochondria'],
    callout: {
      target: 'golgi',
      title: 'Golgi apparatus',
      description: 'Sorts and packages proteins',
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
        <h2 id="cell-atlas-guide-title">Explore the cell</h2>
      </header>
      <div className={styles.cards} role="group" aria-label="Cell Atlas guide">
        {cardOrder.map((step) => {
          const card = cellAtlasSteps[step];
          return (
            <button
              key={step}
              className={styles.card}
              type="button"
              aria-pressed={activeStep === step}
              aria-controls="cell-atlas-guide-detail"
              data-symbol={card.symbol}
              onClick={() => onStepChange(step)}
            >
              <span className={styles.symbol}>
                <ToolPreviewFeatureSymbol name={card.symbol} />
              </span>
              <span className={styles.cardCopy}>
                <span className={styles.cardTitle}>{card.title}</span>
                <span className={styles.caption}>{card.caption}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div
        className={styles.detail}
        id="cell-atlas-guide-detail"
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
