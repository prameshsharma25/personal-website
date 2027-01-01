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
      viewBox="0 0 420 280"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {topic === 'about' && (
        <>
          <ellipse
            cx="211"
            cy="141"
            rx="151"
            ry="109"
            strokeDasharray="3 9"
            opacity=".25"
          />
          <path
            d="M66 219c-25-15-27-53-4-72s43 4 49-19M157 66c27-39 79-36 88-5M283 220c35 18 83-8 73-42s-37-24-41-48"
            opacity=".65"
            strokeWidth="2"
          />
          <g fill="#d7e7f1">
            <path d="M214 66h18v119h12l-21 29-21-29h12z" />
            <path d="M258 213h18V94h12l-21-29-21 29h12z" />
            <path d="M302 66h18v119h12l-21 29-21-29h12z" />
          </g>
          <path
            d="M223 214c0 22 44 22 44-1M267 65c0-24 44-24 44 1"
            strokeWidth="2"
            opacity=".65"
          />
          <g transform="rotate(-12 126 143)">
            {[72, 108, 144, 180].map((y) => (
              <g key={y}>
                <path
                  d={`M100 ${y + 20}c0 16 56 14 56 36v-16c0-20-56-20-56-36z`}
                  fill="#c8dfee"
                />
                <path
                  d={`M100 ${y + 20}c0-17 56-14 56-36v16c0 21-56 18-56 36z`}
                  fill="var(--bg)"
                />
              </g>
            ))}
          </g>
          <path d="M65 50h35m-17-6v12m241 183h33m-16-6v12" opacity=".35" />
        </>
      )}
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
