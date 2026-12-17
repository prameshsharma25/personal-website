import { useId, type SVGProps } from 'react';

export type CellPart =
  | 'nucleus'
  | 'mitochondrion'
  | 'reticulum'
  | 'golgi'
  | 'vesicle'
  | 'lysosome'
  | 'membrane';

// Original schematic cutaways, not molecular models or a scale reconstruction.
// Anatomy: https://openstax.org/books/biology-2e/pages/4-3-eukaryotic-cells
export default function CellOrganelle({
  kind,
  ...props
}: { kind: CellPart } & SVGProps<SVGSVGElement>) {
  const id = `cell-${useId().replace(/:/g, '')}`;
  const paint = (name: string) => `url(#${id}-${name})`;
  const outer =
    'M45 182C20 134 64 65 142 61C190 58 210 102 260 83C328 56 377 105 358 167C340 220 293 259 222 250C176 244 161 205 116 215C80 224 59 211 45 182Z';
  const matrix =
    'M60 176C40 137 77 80 142 77C185 74 213 119 265 99C319 79 356 112 341 162C326 208 284 241 226 235C179 231 164 188 115 199C85 208 70 197 60 176Z';
  return (
    <svg
      viewBox="0 0 400 320"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <defs>
        <radialGradient id={`${id}-surface`} cx="30%" cy="22%" r="85%">
          <stop stopColor="#e0edf5" />
          <stop offset=".38" stopColor="#9cbed9" />
          <stop offset=".76" stopColor="#5a8db7" />
          <stop offset="1" stopColor="#285c89" />
        </radialGradient>
        <radialGradient id={`${id}-core`} cx="30%" cy="24%" r="80%">
          <stop stopColor="#83aecf" />
          <stop offset=".5" stopColor="#427dae" />
          <stop offset="1" stopColor="#20496f" />
        </radialGradient>
        <linearGradient
          id={`${id}-interior`}
          x1="70"
          y1="70"
          x2="300"
          y2="260"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#dce9ef" />
          <stop offset="1" stopColor="#80a6c5" />
        </linearGradient>
        <linearGradient id={`${id}-fold`} x1="0" y1="0" x2=".25" y2="1">
          <stop stopColor="#d8e8f2" />
          <stop offset=".4" stopColor="#8fb4d0" />
          <stop offset=".85" stopColor="#477ca6" />
          <stop offset="1" stopColor="#315e83" />
        </linearGradient>
        <clipPath id={`${id}-matrix`}>
          <path d={matrix} />
        </clipPath>
        <clipPath id={`${id}-nucleus`}>
          <ellipse cx="198" cy="161" rx="125" ry="104" />
        </clipPath>
      </defs>
      {kind === 'nucleus' && (
        <>
          <path
            d="M43 169C35 105 75 46 147 29C219 11 297 40 334 95C371 153 348 236 286 271C218 308 131 288 81 244C57 223 47 197 43 169Z"
            fill={paint('surface')}
            stroke="#527da0"
            strokeWidth="2"
          />
          <ellipse
            cx="198"
            cy="161"
            rx="134"
            ry="113"
            fill={paint('interior')}
            stroke="#376891"
            strokeWidth="3"
          />
          <ellipse
            cx="198"
            cy="161"
            rx="126"
            ry="105"
            stroke="#d7e7f0"
            strokeWidth="3"
          />
          <g
            clipPath={paint('nucleus')}
            stroke="#557f9f"
            strokeWidth="3"
            strokeLinecap="round"
            opacity=".65"
          >
            <path d="M87 122C132 79 148 130 120 151S122 197 161 176S204 150 196 125S144 102 165 78S227 87 231 109" />
            <path d="M104 209C118 177 155 218 177 199S167 160 143 163S111 122 148 130S187 168 210 144S244 113 267 136" />
            <path d="M144 254C142 223 186 240 200 219S189 181 210 185S242 232 265 214S281 175 303 183S320 217 303 236" />
            <path d="M229 69C265 68 250 101 277 112S304 89 322 114M89 166C62 186 83 216 104 231M193 273C214 235 237 269 261 249" />
          </g>
          <ellipse cx="235" cy="173" rx="37" ry="33" fill={paint('core')} />
          <ellipse
            cx="226"
            cy="161"
            rx="15"
            ry="8"
            fill="#c7deec"
            opacity=".4"
          />
          {Array.from({ length: 19 }, (_, i) => {
            const angle = (i * Math.PI * 2) / 19;
            const x = 198 + 142 * Math.cos(angle),
              y = 161 + 121 * Math.sin(angle);
            return (
              <g
                key={i}
                transform={`translate(${x} ${y}) rotate(${(angle * 180) / Math.PI + 90})`}
              >
                <ellipse rx="7" ry="4" fill="#315f83" />
                <ellipse rx="4.5" ry="2" fill="#b3ccdf" />
              </g>
            );
          })}
          <path
            d="M70 104C95 51 166 24 220 39"
            stroke="#eef5f8"
            strokeWidth="5"
            strokeLinecap="round"
            opacity=".6"
          />
        </>
      )}
      {kind === 'mitochondrion' && (
        <>
          <path
            d={outer}
            fill={paint('surface')}
            stroke="#42769e"
            strokeWidth="2"
          />
          <path
            d={matrix}
            fill={paint('interior')}
            stroke="#3c709a"
            strokeWidth="3"
          />
          <g clipPath={paint('matrix')}>
            {Array.from({ length: 8 }, (_, i) => {
              const x = 74 + i * 34,
                y = 91 + Math.sin(i * 1.4) * 18;
              return (
                <path
                  key={i}
                  d={`M${x} ${y}C${x - 19} ${y + 27} ${x + 26} ${y + 43} ${x + 8} ${y + 66}S${x - 16} ${y + 105} ${x + 11} ${y + 137}L${x + 22} ${y + 140}C${x - 3} ${y + 103} ${x + 15} ${y + 98} ${x + 22} ${y + 72}S${x - 1} ${y + 30} ${x + 12} ${y + 5}Z`}
                  fill={paint('fold')}
                  stroke="#416f92"
                  strokeWidth="1.2"
                />
              );
            })}
            {Array.from({ length: 18 }, (_, i) => (
              <circle
                key={i}
                cx={75 + ((i * 43) % 260)}
                cy={101 + ((i * 29) % 110)}
                r={1.4 + (i % 2)}
                fill="#355f81"
                opacity=".35"
              />
            ))}
          </g>
          <path
            d="M52 135C62 89 105 68 142 69"
            stroke="#e0edf4"
            strokeWidth="4"
            strokeLinecap="round"
            opacity=".8"
          />
        </>
      )}
      {kind === 'golgi' && (
        <>
          {[0, 1, 2, 3, 4].map((i) => {
            const y = 75 + i * 35,
              inset = Math.abs(i - 2) * 12;
            return (
              <g key={i}>
                <path
                  d={`M${52 + inset} ${y}C108 ${y + 28} 236 ${y + 27} ${331 - inset} ${y - 8}Q349 ${y + 4} ${327 - inset} ${y + 15}C230 ${y + 53} 101 ${y + 52} ${50 + inset} ${y + 21}Q34 ${y + 8} ${52 + inset} ${y}Z`}
                  fill={paint('fold')}
                  stroke="#507c9d"
                  strokeWidth="1.3"
                />
                <path
                  d={`M${62 + inset} ${y + 5}C133 ${y + 32} 249 ${y + 20} ${319 - inset} ${y - 2}`}
                  stroke="#d8e8f2"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  opacity=".8"
                />
              </g>
            );
          })}
          {[
            [346, 75, 15],
            [369, 118, 10],
            [332, 207, 17],
            [307, 269, 13],
            [38, 177, 11],
            [63, 263, 9],
          ].map(([cx, cy, r], i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={r}
              fill={paint('surface')}
              stroke="#6893b3"
            />
          ))}
        </>
      )}
      {kind === 'reticulum' && (
        <>
          <path
            d="M77 69C31 91 29 129 75 151S109 198 66 224M309 60C369 99 326 123 305 148S354 202 316 253"
            stroke="#6f9aba"
            strokeWidth="17"
            strokeLinecap="round"
          />
          {[0, 1, 2, 3].map((i) => {
            const y = 72 + i * 49;
            return (
              <g key={i}>
                <path
                  d={`M54 ${y}C102 ${y - 29} 129 ${y + 28} 177 ${y + 9}S257 ${y - 16} 317 ${y + 6}Q345 ${y + 18} 323 ${y + 34}C270 ${y + 9} 228 ${y + 36} 187 ${y + 33}S106 ${y - 1} 65 ${y + 24}Q37 ${y + 28} 54 ${y}Z`}
                  fill={paint('fold')}
                  stroke="#4b7799"
                  strokeWidth="1.5"
                />
                <path
                  d={`M61 ${y + 3}C105 ${y - 18} 139 ${y + 37} 184 ${y + 16}S262 ${y - 3} 318 ${y + 13}`}
                  stroke="#dceaf2"
                  strokeWidth="2"
                  opacity=".7"
                />
                {Array.from({ length: 12 }, (_, j) => (
                  <ellipse
                    key={j}
                    cx={62 + j * 22}
                    cy={y + 5 + Math.sin(j * 0.8) * 12}
                    rx="3.4"
                    ry="2.7"
                    fill={paint('core')}
                  />
                ))}
              </g>
            );
          })}
        </>
      )}
      {(kind === 'vesicle' || kind === 'lysosome') && (
        <>
          <ellipse
            cx="200"
            cy="160"
            rx="103"
            ry="96"
            fill={paint('surface')}
            stroke="#6996b8"
            strokeWidth="2"
          />
          <ellipse
            cx="200"
            cy="160"
            rx="93"
            ry="86"
            stroke="#c9dfec"
            strokeWidth="2"
            opacity=".7"
          />
          {kind === 'lysosome' &&
            Array.from({ length: 19 }, (_, i) => {
              const angle = i * 2.4,
                radius = 25 + i * 2.5;
              return (
                <ellipse
                  key={i}
                  cx={200 + Math.cos(angle) * radius}
                  cy={160 + Math.sin(angle) * radius * 0.8}
                  rx={4 + (i % 4)}
                  ry={3 + (i % 3)}
                  fill={paint('core')}
                  opacity=".65"
                  transform={`rotate(${i * 23} 200 160)`}
                />
              );
            })}
          <path
            d="M123 142C135 100 164 84 192 83"
            stroke="#e8f2f6"
            strokeWidth="8"
            strokeLinecap="round"
            opacity=".55"
          />
        </>
      )}
      {kind === 'membrane' && (
        <>
          {Array.from({ length: 24 }, (_, i) => {
            const x = 14 + i * 16,
              y = 111 + Math.sin(i / 5) * 31;
            return (
              <g key={i}>
                <path
                  d={`M${x - 3} ${y + 6}l-2 14 4 12-3 13m6-39 3 15-4 13 3 13M${x - 3} ${y + 77}l-3-13 4-10-3-10m6 33 2-12-3-12 4-10`}
                  stroke="#628eaf"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <ellipse
                  cx={x}
                  cy={y}
                  rx="7.5"
                  ry="8"
                  fill={paint('surface')}
                  stroke="#6a94b3"
                  strokeWidth=".8"
                />
                <ellipse
                  cx={x}
                  cy={y + 83}
                  rx="7.5"
                  ry="8"
                  fill={paint('surface')}
                  stroke="#6a94b3"
                  strokeWidth=".8"
                />
              </g>
            );
          })}
        </>
      )}
    </svg>
  );
}
