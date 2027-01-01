import { useId } from 'react';
import styles from '../styles/DrugDiscoveryStudy.module.css';

/** A conceptual illustration of a candidate molecule and a protein pocket. */
export default function DrugDiscoveryStudy() {
  const id = useId();

  return (
    <figure className={styles.study}>
      <figcaption className={styles.heading}>
        <span>Drug discovery</span>
        <span>Exploring molecular fit</span>
      </figcaption>
      <svg
        className={styles.visual}
        viewBox="0 0 480 280"
        role="img"
        aria-labelledby={`${id}-title ${id}-description`}
      >
        <title id={`${id}-title`}>
          From a molecule to a protein binding pocket
        </title>
        <desc id={`${id}-description`}>
          A small molecule is shown on the left and positioned in a pocket of a
          larger protein on the right. Dashed lines suggest possible
          interactions. This is a conceptual illustration, not a measured
          binding result.
        </desc>
        <defs>
          <linearGradient id={`${id}-surface`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#edf3f5" />
            <stop offset=".55" stopColor="#cee1eb" />
            <stop offset="1" stopColor="#92b9cd" />
          </linearGradient>
          <radialGradient id={`${id}-pocket`}>
            <stop stopColor="#a8cddd" stopOpacity=".5" />
            <stop offset="1" stopColor="#dceaf1" stopOpacity="0" />
          </radialGradient>
          <g
            id={`${id}-molecule`}
            strokeWidth="2.3"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <path d="m0-23 20 11.5v23L0 23l-20-11.5v-23ZM0-17l14 8M14 8 0 16m-14-8V-8" />
            <path d="m20-11.5 20-12 20 12v23L40 23l-20-11.5m40 0 17 10m-37-45v-18m-60 30-17-10" />
            <circle cx="40" cy="-43" r="4" fill="#a0c8db" />
            <circle cx="79" cy="23" r="4" fill="#a0c8db" />
            <circle cx="-39" cy="-23" r="4" fill="#fff7ed" />
          </g>
        </defs>

        <g fill="none" stroke="#9cb9cc" strokeWidth="1" opacity=".4">
          <circle cx="339" cy="147" r="122" strokeDasharray="2 8" />
          <path d="M42 68h26m-13-5v10M410 254h26m-13-5v10" />
        </g>

        <ellipse
          cx="326"
          cy="158"
          rx="103"
          ry="101"
          fill={`url(#${id}-pocket)`}
        />
        <path
          d="M295 43c28-26 67-22 90-6 34-5 61 19 63 48 25 21 25 53 12 75 11 32-6 66-34 75-21 29-62 29-85 10-30 6-65-13-66-40-1-22 31-23 48-35 12-8 13-21 3-32-14-15-46-8-55-30-11-25 0-50 24-65Z"
          fill={`url(#${id}-surface)`}
          stroke="#5e8ba8"
          strokeWidth="1.7"
        />
        <g fill="none" stroke="#638fa9" strokeWidth="1.2" opacity=".45">
          <path d="M302 58c25-18 49-17 71-6s42 11 53 35M288 90c16-27 51-24 70-9s34 13 49 9M293 108c14-5 35 2 48 16 17 18 35 10 53 3s35-1 42 17" />
          <path d="M348 145c17 4 32-4 44 5s19 23 12 39M293 210c11 18 36 18 51 9s31-11 45-4M316 193c21 1 40-20 56-13s13 28 35 24 27-20 26-37" />
          <path d="M363 61c-8 16-1 29 13 38M353 233c13 8 35 7 47-5M422 108c13 4 18 15 18 25" />
        </g>
        <path
          d="M274 110c14 24 45 13 58 33 12 19-3 33-22 42-18 8-28 8-31 19"
          fill="none"
          stroke="#396b8e"
          strokeWidth="4"
          strokeLinecap="round"
          opacity=".32"
        />

        <g stroke="#235b84" fill="none">
          <use
            href={`#${id}-molecule`}
            transform="translate(83 153) rotate(-12)"
          />
          <path
            d="M177 158h52m-8-5 8 5-8 5"
            strokeWidth="1.4"
            strokeDasharray="3 5"
            opacity=".6"
          />
          <use
            href={`#${id}-molecule`}
            transform="translate(281 159) rotate(-12) scale(.7)"
          />
        </g>
        <g stroke="#386f91" strokeWidth="1.3" strokeDasharray="3 4" fill="none">
          <path d="m302 124 2-24m23 62 28 10m-59 6 8 30" />
        </g>
        <g fill="#f7f4ed" stroke="#6a96b0" strokeWidth="1.3">
          <circle cx="304" cy="97" r="4.5" />
          <circle cx="359" cy="173" r="4.5" />
          <circle cx="306" cy="212" r="4.5" />
        </g>
      </svg>
      <div className={styles.labels} aria-hidden="true">
        <span>Candidate molecule</span>
        <span>Protein binding pocket</span>
      </div>
      <ol className={styles.process} aria-label="Drug discovery concepts">
        <li>
          <span>01</span>Find a target
        </li>
        <li>
          <span>02</span>Model the fit
        </li>
        <li>
          <span>03</span>Test the idea
        </li>
      </ol>
    </figure>
  );
}
