import ProteinRibbonIllustration from './ProteinRibbonIllustration';

type Topic = 'posts' | 'resources' | 'contact' | 'about';

/** Decorative marks for each section; all navigation remains in regular links. */
export default function PageIllustration({
  topic,
  className,
}: {
  topic: Topic;
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox={topic === 'about' ? '38 7 352 260' : '0 0 420 280'}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {topic === 'about' && <ProteinRibbonIllustration />}
      {topic === 'posts' && (
        <>
          <g transform="rotate(-8 140 140)">
            <rect
              x="40"
              y="28"
              width="210"
              height="222"
              rx="3"
              fill="var(--bg)"
            />
            <path
              d="M63 62h94m-94 17h145M63 109h145m-145 18h145m-145 18h95"
              opacity=".45"
            />
            <path d="M63 184h60m-60 18h112m-112 18h85" opacity=".45" />
            <circle cx="214" cy="52" r="7" fill="#d7e7f1" />
          </g>
          <g transform="rotate(5 286 172)">
            <rect
              x="175"
              y="98"
              width="212"
              height="141"
              rx="9"
              fill="var(--bg)"
            />
            <path d="M175 119h212M175 218h212" />
            {[190, 221, 252, 283, 314, 345, 376].map((x) => (
              <g key={x} opacity=".55">
                <path d={`M${x} 105v7m0 113v7`} strokeWidth="4" />
              </g>
            ))}
            <rect
              x="202"
              y="134"
              width="158"
              height="70"
              rx="4"
              fill="#e5eff4"
              stroke="none"
            />
            <path d="m269 150 32 19-32 19z" fill="currentColor" stroke="none" />
          </g>
        </>
      )}
      {topic === 'resources' && (
        <>
          <circle
            cx="223"
            cy="136"
            r="106"
            strokeDasharray="3 9"
            opacity=".3"
          />
          <path
            d="M47 181C66 126 74 100 122 107s60 91 110 74 7-96 62-103 56 45 69 61"
            strokeWidth="3"
            opacity=".6"
          />
          {[
            [47, 181, 15],
            [76, 119, 19],
            [122, 107, 22],
            [164, 147, 15],
            [207, 183, 21],
            [247, 160, 17],
            [255, 109, 15],
            [294, 78, 23],
            [341, 100, 16],
            [363, 139, 20],
          ].map(([cx, cy, r], i) => (
            <g key={i}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={i % 3 === 0 ? '#c8dfee' : 'var(--bg)'}
              />
              <circle
                cx={cx - 4}
                cy={cy - 5}
                r="4"
                fill="currentColor"
                opacity=".14"
                stroke="none"
              />
            </g>
          ))}
          <path
            d="M86 226h54m-27-5v10m189-14h41m-20-5v10M184 49h34"
            opacity=".4"
          />
        </>
      )}
      {topic === 'contact' && (
        <>
          <path
            d="M46 186c18 35 82 50 106 8s-36-56-45-21 47 56 100 13l64-52"
            strokeDasharray="4 8"
            opacity=".5"
          />
          <path
            d="m215 83 155-47-48 151-39-64z"
            fill="var(--bg)"
            strokeWidth="2"
          />
          <path d="m283 123 87-87-62 103m-25-16-8 45 33-29" fill="#e5eff4" />
          <circle cx="80" cy="66" r="32" opacity=".3" />
          <circle cx="80" cy="66" r="25" opacity=".3" />
          <path
            d="M118 55c14-10 27 10 41 0s27 10 41 0m-82 12c14-10 27 10 41 0s27 10 41 0m-82 12c14-10 27 10 41 0s27 10 41 0"
            opacity=".3"
          />
        </>
      )}
    </svg>
  );
}
