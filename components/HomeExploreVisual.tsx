import { useId } from 'react';
import styles from '../styles/HomeExplore.module.css';

// The molecular previews use shaded renders of the local experimental structures.
export default function HomeExploreVisual({
  scene,
}: {
  scene: 'biology' | 'tools' | 'mentorship';
}) {
  const id = useId();
  return (
    <svg
      className={styles.scene}
      viewBox="0 0 360 250"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}-scan`} x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#bfdcf4" stopOpacity="0" />
          <stop offset="1" stopColor="#bfdcf4" stopOpacity=".2" />
        </linearGradient>
      </defs>
      <g className={styles.sceneGuides} stroke="currentColor" strokeWidth=".7">
        <circle cx="180" cy="125" r="91" />
        <circle cx="180" cy="125" r="111" strokeDasharray="1 9" />
        <path d="M29 125h13m276 0h13M180 14v11m0 200v11" />
      </g>
      {scene === 'biology' && (
        <>
          <g
            className={styles.orbit}
            stroke="#9bcde4"
            strokeWidth=".8"
            opacity=".4"
          >
            <ellipse
              cx="180"
              cy="125"
              rx="139"
              ry="54"
              transform="rotate(-30 180 125)"
            />
            <circle cx="65" cy="170" r="3" fill="#d5eaf6" />
          </g>
          <g className={styles.ribbonFloat}>
            <image
              href="/images/projects/lysozyme-1lyz.webp"
              x="55"
              y="0"
              width="250"
              height="250"
              className={styles.referenceMolecule}
            />
          </g>
          <g stroke="#94c7df" strokeWidth="2">
            {Array.from({ length: 21 }, (_, index) => (
              <path
                key={index}
                d={`M${90 + index * 9} 217v${index % 3 === 0 ? 9 : 4}`}
                opacity={index % 3 === 0 ? '.8' : '.35'}
              />
            ))}
          </g>
        </>
      )}
      {scene === 'tools' && (
        <>
          <g className={styles.moleculeFloat}>
            <image
              href="/images/projects/pyruvate-kinase-2vgb.webp"
              x="50"
              y="0"
              width="260"
              height="250"
              className={styles.referenceMolecule}
            />
          </g>
          <g className={styles.scan}>
            <path d="M105 40h60v171h-60Z" fill={`url(#${id}-scan)`} />
            <path d="M165 40v171" stroke="#e3f1ff" opacity=".8" />
            <path d="M161 40h8m-8 171h8" stroke="#e3f1ff" />
          </g>
          <g stroke="#bfdcf4" strokeWidth="1" opacity=".6">
            <path d="M64 88V57h31m170 0h31v31M64 169v25h31m170 0h31v-25" />
            <path
              className={styles.readout}
              d="M139 221h18m7 0h38m7 0h12"
              strokeWidth="3"
            />
          </g>
        </>
      )}
      {scene === 'mentorship' && (
        <>
          <g stroke="#c0d2e7" strokeWidth="1" opacity=".25">
            <path d="M60 187 94 128l67 22 41-65 86-18M94 128 66 68m95 82 68 39 61-43M202 85l-53-42" />
            {[
              [94, 128],
              [66, 68],
              [229, 189],
              [290, 146],
              [149, 43],
            ].map(([cx, cy]) => (
              <circle key={cx} cx={cx} cy={cy} r="3" fill="#b5cae3" />
            ))}
          </g>
          <path
            d="M60 187C127 190 104 115 161 150S219 55 288 67"
            stroke="#a2bcd9"
            strokeWidth="1.5"
            strokeDasharray="3 5"
          />
          <path
            className={styles.journeyTrace}
            d="M60 187C127 190 104 115 161 150S219 55 288 67"
            pathLength="100"
            stroke="#e4f1ff"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="16 84"
          />
          <g fill="#19364d" stroke="#ccdeef" strokeWidth="1.5">
            <circle cx="60" cy="187" r="7" />
            <circle cx="161" cy="150" r="9" />
            <circle cx="288" cy="67" r="7" />
          </g>
          <circle
            className={styles.beacon}
            cx="288"
            cy="67"
            r="18"
            stroke="#c5def5"
            strokeWidth="1"
          />
          <g className={styles.conversation}>
            <path
              d="M126 72h49a7 7 0 0 1 7 7v27a7 7 0 0 1-7 7h-24l-13 12v-12h-12a7 7 0 0 1-7-7V79a7 7 0 0 1 7-7Z"
              fill="#365772"
              stroke="#bdd7ef"
            />
            <path
              d="M133 87h35m-35 10h24"
              stroke="#d0e3f4"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
          <path d="M283 67h10m-5-5v10" stroke="#eef8ff" strokeWidth="1.2" />
        </>
      )}
    </svg>
  );
}
