export default function BiotechMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M15 8H8v7M49 8h7v7M56 49v7h-7M15 56H8v-7"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M31 12C43 10 53 23 49 36S34 55 23 47 11 35 14 25 22 14 31 12Z"
        fill="#8bc1e326"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <ellipse
        cx="32"
        cy="32"
        rx="23"
        ry="8"
        transform="rotate(-38 32 32)"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <circle
        cx="32"
        cy="32"
        r="8"
        fill="#b5d6ed"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="34" cy="30" r="2.5" fill="currentColor" />
      <circle
        cx="49"
        cy="18"
        r="3"
        fill="#fff7ed"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M23 21l3 2M39 42l3-1M20 37l2 3"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
