import Link from 'next/link';
import { useEffect, useState } from 'react';
import styles from '../styles/PortfolioShortcut.module.css';

const VISITED_KEY = 'portfolio-shortcut-visited';
// Retain the choice across route remounts even when browser storage is blocked.
let visitedInThisTab = false;

export default function PortfolioShortcut({ active }: { active: boolean }) {
  const [jitter, setJitter] = useState(false);
  useEffect(() => {
    try {
      visitedInThisTab ||= localStorage.getItem(VISITED_KEY) === '1';
    } catch {
      /* The tab still remembers activation without storage. */
    }
    setJitter(!visitedInThisTab);
    const sync = (event: StorageEvent) => {
      if (event.key === VISITED_KEY && event.newValue === '1') {
        visitedInThisTab = true;
        setJitter(false);
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function stopJitter() {
    visitedInThisTab = true;
    setJitter(false);
    try {
      localStorage.setItem(VISITED_KEY, '1');
    } catch {
      /* Navigation and the in-tab preference still work. */
    }
  }

  return (
    <Link
      href="/road-to-10000"
      className={`${styles.shortcut}${jitter ? ` ${styles.jitter}` : ''}`}
      onClick={stopJitter}
      onAuxClick={(event) => {
        if (event.button === 1) stopJitter();
      }}
      aria-label="Road To $10,000"
      aria-current={active ? 'page' : undefined}
    >
      <svg viewBox="0 0 64 64" aria-hidden="true" className={styles.mark}>
        <circle cx="32" cy="32" r="27" className={styles.ring} />
        <g className={styles.cash}>
          <g transform="rotate(-24 26 23)">
            <rect x="8" y="14" width="34" height="19" rx="2" />
            <path d="M12 19h26v10H12z" />
            <ellipse cx="25" cy="24" rx="5" ry="4" />
          </g>
          <g transform="rotate(11 33 21)">
            <rect x="16" y="11" width="34" height="19" rx="2" />
            <path d="M20 16h26v10H20zM22 20h3m16 1h3" />
            <ellipse cx="33" cy="21" rx="5" ry="4" />
            <path d="M34.5 18.5h-2a1.25 1.25 0 0 0 0 2.5h1a1.25 1.25 0 0 1 0 2.5h-2M33 17.5v7" />
          </g>
        </g>
        <g className={styles.coins}>
          <path d="M10 44v8c0 4 18 4 18 0v-8z" />
          <ellipse cx="19" cy="44" rx="9" ry="3" />
          <path d="M10 47c3 4 15 4 18 0M10 50c3 4 15 4 18 0" />
          <circle cx="44" cy="46" r="8" />
          <circle cx="44" cy="46" r="5.5" />
          <path d="M44 42.5v7M42.5 44h2a1 1 0 0 1 0 2h-1a1 1 0 0 0 0 2h2" />
        </g>
      </svg>
      <span className={styles.coinToss} aria-hidden="true">
        <span className={styles.coinSpin}>
          <span className={styles.coinFace}>
            <svg viewBox="0 0 16 16">
              <circle cx="8" cy="8" r="6" />
              <path d="M10 5.5H7a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 1 0 3H6M8 4v9" />
            </svg>
          </span>
          <span className={`${styles.coinFace} ${styles.coinBack}`}>
            <svg viewBox="0 0 16 16">
              <circle cx="8" cy="8" r="6" />
              <path d="m8 4 1.2 2.5L12 7l-2 2 .5 2.8L8 10.5l-2.5 1.3L6 9 4 7l2.8-.5z" />
            </svg>
          </span>
        </span>
      </span>
      <span className={styles.logo} aria-hidden="true">
        $10K
      </span>
      <span className={styles.tooltip} aria-hidden="true">
        Road To $10,000
      </span>
    </Link>
  );
}
