import { useId } from 'react';
import styles from '../styles/BiotechMark.module.css';

/** A blue ATP mark: adenosine rings connected to three phosphate groups. */
export default function BiotechMark({ className }: { className?: string }) {
  const id = useId();
  const phosphates = [
    { x: 60, y: 44, radius: 8, phase: styles.first },
    { x: 48, y: 30, radius: 8, phase: styles.second },
    { x: 62, y: 15, radius: 9, phase: styles.third },
  ];
  const phosphate = (index: number) => {
    const { x, y, radius, phase } = phosphates[index];
    return (
      <g className={phase} transform={`translate(${x} ${y})`}>
        <circle
          className={styles.halo}
          r={radius + 5}
          fill={`url(#${id}-halo)`}
        />
        <g className={styles.phosphate}>
          <circle
            r={radius}
            fill={`url(#${id}-phosphate)`}
            stroke="#6f9fba"
            strokeWidth="0.8"
          />
          <ellipse
            className={styles.highlight}
            cx="-2.4"
            cy="-3.2"
            rx="3"
            ry="1.8"
            fill="#f4fbff"
            opacity="0.5"
            transform="rotate(-30)"
          />
        </g>
      </g>
    );
  };

  return (
    <svg
      className={`${styles.mark} ${className ?? ''}`}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
      focusable="false"
      width={80}
      height={80}
    >
      <defs>
        <linearGradient
          id={`${id}-bonds`}
          x1="12"
          y1="65"
          x2="64"
          y2="15"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#477a9b" />
          <stop offset="1" stopColor="#88b6cd" />
        </linearGradient>
        <linearGradient
          id={`${id}-rings`}
          x1="14"
          y1="22"
          x2="43"
          y2="74"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#edf6fa" />
          <stop offset="0.55" stopColor="#d7eaf3" />
          <stop offset="1" stopColor="#b7d5e5" />
        </linearGradient>
        <radialGradient id={`${id}-phosphate`} cx="32%" cy="26%" r="78%">
          <stop stopColor="#eef9fc" />
          <stop offset="0.38" stopColor="#b8dfef" />
          <stop offset="0.76" stopColor="#82b5cf" />
          <stop offset="1" stopColor="#5e92b0" />
        </radialGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0.35" stopColor="#92cbe3" stopOpacity="0.45" />
          <stop offset="1" stopColor="#92cbe3" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className={styles.molecule}>
        <g
          stroke={`url(#${id}-bonds)`}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m14 21 9 5v10l-9 5-9-5V26Z" fill={`url(#${id}-rings)`} />
          <path d="m23 26 11-3 5 10-8 9-8-6Z" fill={`url(#${id}-rings)`} />
          <path d="m31 42 1 11" />
          <path d="m32 53 14 4-2 14-15 4-8-12Z" fill={`url(#${id}-rings)`} />
        </g>
        <g className={styles.chain}>
          <path
            d="m46 57 14-13"
            stroke={`url(#${id}-bonds)`}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <g className={styles.tail}>
            <path
              d="m60 44-12-14"
              stroke={`url(#${id}-bonds)`}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <g className={styles.tip}>
              <path
                d="m48 30 14-15"
                stroke={`url(#${id}-bonds)`}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              {phosphate(2)}
            </g>
            {phosphate(1)}
          </g>
          {phosphate(0)}
        </g>
      </g>
      <text x="50" y="70" className={styles.label}>
        ATP
      </text>
    </svg>
  );
}
