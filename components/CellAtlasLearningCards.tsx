import ToolPreviewFeatureSymbol, {
  type ToolPreviewFeatureSymbolName,
} from './ToolPreviewFeatureSymbol';
import styles from '../styles/CellAtlasLearningCards.module.css';

export type CellAtlasPreviewStep = 'anatomy' | 'navigation' | 'function';

const cardOrder: CellAtlasPreviewStep[] = ['anatomy', 'navigation', 'function'];

const cards: Record<
  CellAtlasPreviewStep,
  {
    symbol: ToolPreviewFeatureSymbolName;
    title: string;
    caption: string;
    detailTitle: string;
    description: string;
  }
> = {
  anatomy: {
    symbol: 'cell',
    title: 'Cell anatomy',
    caption: 'Nucleus · membrane',
    detailTitle: 'Explore cell anatomy',
    description: 'The nucleus is highlighted within the full cell model.',
  },
  navigation: {
    symbol: 'orbit',
    title: '3D navigation',
    caption: 'Closer · faster orbit',
    detailTitle: 'Inspect the 3D model',
    description:
      'Switch to a closer view and a quicker orbit to explore the cell from new angles.',
  },
  function: {
    symbol: 'network',
    title: 'Cell functions',
    caption: 'ER · Golgi · energy',
    detailTitle: 'Connect cell systems',
    description:
      'The endoplasmic reticulum, Golgi apparatus, and mitochondria are highlighted together.',
  },
};

export default function CellAtlasLearningCards({
  activeStep,
  onStepChange,
}: {
  activeStep: CellAtlasPreviewStep;
  onStepChange: (step: CellAtlasPreviewStep) => void;
}) {
  const activeCard = cards[activeStep];

  return (
    <section className={styles.guide} aria-labelledby="cell-atlas-guide-title">
      <header className={styles.heading}>
        <h2 id="cell-atlas-guide-title">Explore the cell</h2>
      </header>
      <div className={styles.cards} role="group" aria-label="Cell Atlas guide">
        {cardOrder.map((step) => {
          const card = cards[step];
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
        <div className={styles.detailMeta}>{activeCard.caption}</div>
        <h3>{activeCard.detailTitle}</h3>
        <p>{activeCard.description}</p>
      </div>
    </section>
  );
}
