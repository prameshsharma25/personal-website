import { useState } from 'react';
import styles from '../styles/CellAtlasLearningCards.module.css';

type CardSymbol = 'search' | 'model' | 'context';

const cards = [
  {
    symbol: 'search',
    title: 'Find a structure',
    caption: 'Search and locate',
    detailTitle: 'Find the structure you need',
    description:
      'Search the list or browse its groups to find any of the 13 structures. Selecting one highlights its location in the model and opens its details.',
  },
  {
    symbol: 'model',
    title: 'Inspect in 3D',
    caption: 'Rotate and select',
    detailTitle: 'Explore where it sits',
    description:
      'Drag to rotate, scroll to zoom, or click a structure to inspect it. Use Labels to identify components and Reset view to return to the starting angle.',
  },
  {
    symbol: 'context',
    title: 'Read in context',
    caption: 'Function and connections',
    detailTitle: 'Connect structure to function',
    description:
      'Each detail explains a structure’s role and form. For example, follow a secreted protein from instructions in the nucleus through ribosomes, rough ER, and the Golgi apparatus.',
  },
] satisfies {
  symbol: CardSymbol;
  title: string;
  caption: string;
  detailTitle: string;
  description: string;
}[];

function CardSymbolIcon({ name }: { name: CardSymbol }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {name === 'search' && (
        <>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.3 15.3 5 5M10.5 7.5v6M7.5 10.5h6" />
        </>
      )}
      {name === 'model' && (
        <>
          <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
          <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
        </>
      )}
      {name === 'context' && (
        <>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z" />
          <path d="M4 5.5V21m4-13h8m-8 4h8" />
        </>
      )}
    </svg>
  );
}

export default function CellAtlasLearningCards() {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeCard = cards[activeIndex];

  return (
    <section
      className={styles.guide}
      aria-labelledby="cell-atlas-guide-title"
    >
      <header className={styles.heading}>
        <p className={styles.eyebrow}>A QUICK GUIDE</p>
        <h2 id="cell-atlas-guide-title">Explore the atlas in three steps</h2>
      </header>
      <div className={styles.cards} role="group" aria-label="Cell Atlas guide">
        {cards.map((card, index) => (
          <button
            key={card.title}
            className={styles.card}
            type="button"
            aria-pressed={activeIndex === index}
            aria-controls="cell-atlas-guide-detail"
            data-symbol={card.symbol}
            onClick={() => setActiveIndex(index)}
          >
            <span className={styles.symbol}>
              <CardSymbolIcon name={card.symbol} />
            </span>
            <span className={styles.cardCopy}>
              <span className={styles.cardTitle}>{card.title}</span>
              <span className={styles.caption}>{card.caption}</span>
            </span>
          </button>
        ))}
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
