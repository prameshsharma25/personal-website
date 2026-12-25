import { useState } from 'react';
import styles from '../styles/CellAtlasLearningCards.module.css';

const cards = [
  {
    title: 'Find a structure',
    caption: 'Search and locate',
    detailTitle: 'Find the structure you need',
    description:
      'Search the list or browse its groups to find any of the 13 structures. Selecting one highlights its location in the model and opens its details.',
  },
  {
    title: 'Inspect in 3D',
    caption: 'Rotate and select',
    detailTitle: 'Explore where it sits',
    description:
      'Drag to rotate, scroll to zoom, or click a structure to inspect it. Use Labels to identify components and Reset view to return to the starting angle.',
  },
  {
    title: 'Read in context',
    caption: 'Function and connections',
    detailTitle: 'Connect structure to function',
    description:
      'Each detail explains a structure’s role and form. For example, follow a secreted protein from instructions in the nucleus through ribosomes, rough ER, and the Golgi apparatus.',
  },
];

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
            onClick={() => setActiveIndex(index)}
          >
            <span className={styles.number}>
              {String(index + 1).padStart(2, '0')}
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
        <div className={styles.detailMeta}>
          <span>{String(activeIndex + 1).padStart(2, '0')}</span>
          <span>{activeCard.caption}</span>
        </div>
        <h3>{activeCard.detailTitle}</h3>
        <p>{activeCard.description}</p>
      </div>
    </section>
  );
}
