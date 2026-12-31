import { useId } from 'react';

/** A folded ribbon: a compact identity drawn from protein structure. */
export default function BiotechMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      className={className}
      viewBox="0 0 56 64"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`${id}-face`}
          x1="9"
          y1="8"
          x2="45"
          y2="56"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#a7d7ed" />
          <stop offset=".32" stopColor="#367da7" />
          <stop offset=".7" stopColor="#123e68" />
          <stop offset="1" stopColor="#75b6d6" />
        </linearGradient>
        <linearGradient
          id={`${id}-turn`}
          x1="14"
          y1="45"
          x2="44"
          y2="14"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#17456f" />
          <stop offset=".5" stopColor="#67acd0" />
          <stop offset="1" stopColor="#c7e6f1" />
        </linearGradient>
        <linearGradient
          id={`${id}-edge`}
          x1="14"
          y1="14"
          x2="36"
          y2="48"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#143455" />
          <stop offset="1" stopColor="#3375a0" />
        </linearGradient>
      </defs>
      <path
        d="M38 5C22 4 10 14 10 26c0 12 13 15 23 19 8 3 12 7 9 14 12-10 10-21-3-27-9-5-19-6-19-12 0-6 8-10 18-15Z"
        fill={`url(#${id}-face)`}
      />
      <path
        d="M18 59c16 1 28-9 28-21 0-12-13-15-23-19-8-3-12-7-9-14C2 15 4 26 17 32c9 5 19 6 19 12 0 6-8 10-18 15Z"
        fill={`url(#${id}-turn)`}
      />
      <path
        d="M10 26c0 12 13 15 23 19 3 1 6 3 8 5-1-5-5-9-13-13-8-3-15-6-18-11Z"
        fill={`url(#${id}-edge)`}
      />
      <path
        d="M14 6C8 17 14 21 26 26c11 5 19 8 19 15M38 6c-10 5-18 9-18 14"
        stroke="#d0eafa"
        strokeWidth=".8"
        opacity=".75"
      />
      <path d="M18 58c10-5 18-9 18-14" stroke="#83bfdc" strokeWidth=".8" />
    </svg>
  );
}
