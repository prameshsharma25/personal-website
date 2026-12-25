import styles from '../styles/ProteinCellAtlasPreview.module.css';

export default function ProteinCellAtlasPreview() {
  return (
    <div className={styles.preview}>
      <div className={styles.cellStage}>
        <svg
          className={styles.cell}
          viewBox="0 0 520 360"
          role="img"
          aria-label="Animated dimensional illustration of an animal cell with a nucleus, mitochondria, and endoplasmic reticulum"
        >
          <defs>
            <radialGradient id="atlas-cell-fill" cx="38%" cy="31%" r="76%">
              <stop offset="0" stopColor="#f0fff9" />
              <stop offset=".58" stopColor="#bdeee1" />
              <stop offset="1" stopColor="#70cbb9" />
            </radialGradient>
            <linearGradient id="atlas-membrane" x1="0" x2="1" y1="0" y2="1">
              <stop stopColor="#f4fff9" />
              <stop offset=".48" stopColor="#66cbbb" />
              <stop offset="1" stopColor="#348f91" />
            </linearGradient>
            <radialGradient id="atlas-nucleus-fill" cx="32%" cy="25%" r="82%">
              <stop stopColor="#e9dfff" />
              <stop offset=".65" stopColor="#b9a7ed" />
              <stop offset="1" stopColor="#8068bd" />
            </radialGradient>
            <linearGradient id="atlas-mito-fill" x1="0" x2="1" y1="0" y2="1">
              <stop stopColor="#ffd49b" />
              <stop offset="1" stopColor="#e58d65" />
            </linearGradient>
            <filter id="atlas-cell-shadow" x="-30%" y="-30%" width="160%" height="170%">
              <feGaussianBlur stdDeviation="12" />
            </filter>
          </defs>

          <ellipse className={styles.shadow} cx="260" cy="302" rx="154" ry="24" />
          <g className={styles.cellTurn}>
            <ellipse cx="260" cy="184" rx="205" ry="139" fill="url(#atlas-cell-fill)" />
            <ellipse
              cx="260"
              cy="184"
              rx="205"
              ry="139"
              fill="none"
              stroke="url(#atlas-membrane)"
              strokeWidth="13"
            />
            <ellipse
              cx="260"
              cy="184"
              rx="193"
              ry="127"
              fill="none"
              stroke="#f4fff9"
              strokeOpacity=".72"
              strokeWidth="2"
            />

            <g className={styles.erBack} fill="none" strokeLinecap="round">
              <path d="M124 145c24-28 51-28 76-5m-83 23c31-30 59-27 82-5m-76 22c28-22 50-20 69-4" />
              <path d="M330 234c26-29 49-27 72-5m-67 23c26-26 48-22 67-4" />
            </g>

            <g className={styles.nucleus}>
              <ellipse cx="255" cy="178" rx="69" ry="60" fill="url(#atlas-nucleus-fill)" />
              <ellipse cx="255" cy="178" rx="69" ry="60" fill="none" stroke="#7962b8" strokeWidth="5" />
              <ellipse cx="261" cy="180" rx="23" ry="20" fill="#7962b8" opacity=".86" />
              <path d="M210 152c17-18 42-22 62-14" fill="none" stroke="#fff" strokeOpacity=".64" strokeWidth="5" strokeLinecap="round" />
            </g>

            <g className={styles.golgi} fill="none" strokeLinecap="round">
              <path d="M319 128c21-15 41-13 55 1m-59 12c22-14 42-12 57 2m-54 11c20-12 37-9 51 4" />
            </g>

            <g className={styles.mitoOne}>
              <path d="M121 237c8-25 39-37 61-24 22 13 19 38-1 48-22 11-52 3-60-13-2-4-2-7 0-11Z" fill="url(#atlas-mito-fill)" stroke="#c96e58" strokeWidth="4" />
              <path d="M128 241c10-18 15 12 27-4s15 13 27-4" fill="none" stroke="#fff0d7" strokeWidth="4" strokeLinecap="round" />
            </g>
            <g className={styles.mitoTwo}>
              <path d="M359 181c6-18 27-26 43-16 17 10 14 28-1 36-17 8-38 2-43-10-1-3-1-6 1-10Z" fill="url(#atlas-mito-fill)" stroke="#c96e58" strokeWidth="4" />
              <path d="M365 183c7-12 11 8 20-3s11 8 17-3" fill="none" stroke="#fff0d7" strokeWidth="3.5" strokeLinecap="round" />
            </g>

            <g className={styles.ribosomes}>
              <circle cx="173" cy="118" r="4" /><circle cx="190" cy="109" r="3" />
              <circle cx="356" cy="101" r="4" /><circle cx="373" cy="112" r="3" />
              <circle cx="333" cy="265" r="4" /><circle cx="350" cy="271" r="3" />
              <circle cx="173" cy="274" r="3" /><circle cx="186" cy="266" r="4" />
            </g>

            <g className={styles.vesicles}>
              <circle cx="142" cy="191" r="8" />
              <circle cx="383" cy="224" r="7" />
              <circle cx="320" cy="91" r="5" />
            </g>

            <path className={styles.highlight} d="M109 182c1-46 43-91 92-105" />
          </g>
          <path className={styles.orbit} d="M91 185a169 119 0 1 0 338 0a169 119 0 1 0-338 0" />
          <circle className={styles.orbitDot} cx="91" cy="185" r="5" />
          <circle className={styles.orbitDot} cx="429" cy="185" r="5" />
        </svg>
      </div>
      <div className={styles.caption} aria-hidden="true">
        <span className={styles.liveDot} />
        Cell Atlas · 3D Model
      </div>
    </div>
  );
}
