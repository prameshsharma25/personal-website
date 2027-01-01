import { useId } from 'react';

/** Decorative alpha/beta fold, rather than a measured protein structure. */
export default function ProteinRibbonIllustration() {
  const id = useId();
  const paint = (name: string) => `url(#${id}-${name})`;

  return (
    <g stroke="#356b8f" strokeWidth="0.8">
      <defs>
        <linearGradient id={`${id}-sheet`} x1="0" y1="0" x2="1" y2=".25">
          <stop stopColor="#315f80" />
          <stop offset=".28" stopColor="#85b4cd" />
          <stop offset=".56" stopColor="#d6e8ef" />
          <stop offset=".8" stopColor="#8bb8ce" />
          <stop offset="1" stopColor="#457f9f" />
        </linearGradient>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="1" y2=".2">
          <stop stopColor="#3b789a" />
          <stop offset=".25" stopColor="#83bbd2" />
          <stop offset=".52" stopColor="#d4e9f0" />
          <stop offset=".8" stopColor="#83b2c9" />
          <stop offset="1" stopColor="#3c7294" />
        </linearGradient>
        <linearGradient id={`${id}-back`} x1="0" y1="0" x2="1" y2=".6">
          <stop stopColor="#245777" />
          <stop offset=".55" stopColor="#608fa9" />
          <stop offset="1" stopColor="#376786" />
        </linearGradient>
        <linearGradient id={`${id}-loop`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#b5d6e3" />
          <stop offset=".5" stopColor="#5586a4" />
          <stop offset="1" stopColor="#9dbfd1" />
        </linearGradient>
        <radialGradient id={`${id}-halo`}>
          <stop stopColor="#b8d5e4" stopOpacity=".3" />
          <stop offset="1" stopColor="#dce9ee" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse
        cx="222"
        cy="148"
        rx="158"
        ry="124"
        fill={paint('halo')}
        stroke="none"
      />

      {/* Long connecting loops sit behind the folded core. */}
      <g stroke={paint('loop')} strokeWidth="3" fill="none">
        <path d="M71 194c-27-13-18-48-2-61 14-13 3-27 12-46 11-20 37-7 61-28" />
        <path d="M181.5 181c-44-20-50-100-22-128 28-28 42-8 40.1 10.7" />
        <path d="M324 97.6c24-30 48-11 37 14-9 21-16 43-32.4 59.2" />
      </g>

      {/* Tapered ribbons and alternating arrows form a curved beta sheet. */}
      <g transform="rotate(9 240 141)">
        <path
          d="M181 70c-7 36 2 77 11 111l-12 3 26 30 8-39-11 3c-9-32-15-72-8-106Z"
          fill={paint('sheet')}
        />
        <path
          d="M227 208c-9-37-12-75-3-108l-11-3 28-28 5 39-11-4c-9 31-5 67 5 101Z"
          fill={paint('sheet')}
        />
        <path
          d="M255 73c-12 37-9 74 0 108l-11 3 27 29 7-39-11 4c-10-32-12-67 0-100Z"
          fill={paint('sheet')}
        />
        <path
          d="M292 198c-8-31-8-61 3-85l-10-5 31-23-1 39-10-6c-10 22-9 50-1 77Z"
          fill={paint('sheet')}
        />
        <g stroke="#eff8fa" strokeWidth="1.1" opacity=".7">
          <path d="M185 74c-6 35 3 74 11 105M231 201c-8-32-10-67-2-97M260 78c-10 33-8 68 0 101M297 191c-6-28-6-52 2-73" />
        </g>
        <g stroke="#437898" strokeWidth="3" fill="none">
          <path d="M206 214c6 20 35 15 28-7M241 69c4-20 32-21 20 7M271 213c10 18 29 8 27-16" />
        </g>
        <path
          d="m198 119 23 2m-21 15 21 1m-17 16 19 1m-17 15 19 1M237 121h13m-16 16h15m-14 16h15m-13 15h16m17-41 18 5m-20 11 17 4m-15 11 15 4"
          stroke="#afcedd"
          strokeWidth=".8"
          opacity=".65"
          strokeDasharray="2 4"
        />
      </g>

      <g transform="translate(316 162) rotate(35) scale(.7)">
        <Helix turns={3} front={paint('front')} back={paint('back')} />
      </g>
      <g transform="translate(121 66) rotate(-18)">
        <Helix turns={4} front={paint('front')} back={paint('back')} />
      </g>
      <g stroke={paint('loop')} strokeWidth="3" fill="none">
        <path d="M290.1 225.1c-9 23 29 29 43 10 9-12 12-23 27-20" />
      </g>
      <g fill="#d5e8f1" stroke="#5687a7" strokeWidth="1.2">
        <circle cx="71" cy="194" r="3" />
        <circle cx="360" cy="215" r="3" />
      </g>
      <g stroke="#7ea3bd" strokeWidth="1" opacity=".45">
        <path d="M52 145v-20h20m269-92h20v20M75 238h25m-12-5v10" />
        <path
          d="M62 111c7-38 36-63 69-71m151 206c29-2 54-11 75-26"
          strokeDasharray="2 7"
        />
      </g>
    </g>
  );
}

/** Project a helical ribbon onto the page, rear faces before front faces. */
function Helix({
  turns,
  front,
  back,
}: {
  turns: number;
  front: string;
  back: string;
}) {
  const faces = Array.from({ length: turns * 2 }, (_, index) => {
    const start = Math.PI * index;
    const edge = (offset: number) =>
      Array.from({ length: 17 }, (_, step) => {
        const angle = start + (step / 16) * Math.PI;
        const x = Math.cos(angle) * 22;
        const y = (angle / (Math.PI * 2)) * 32 + Math.sin(angle) * 5 + offset;
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      });
    const upper = edge(-5);
    const lower = edge(5);
    return {
      index,
      front: index % 2 === 0,
      shape: `M${upper.join('L')}L${lower.reverse().join('L')}Z`,
      highlight: `M${upper.join('L')}`,
    };
  });
  return (
    <>
      {faces
        .filter((face) => !face.front)
        .map((face) => (
          <path key={face.index} d={face.shape} fill={back} stroke="#345f7a" />
        ))}
      {faces
        .filter((face) => face.front)
        .map((face) => (
          <g key={face.index}>
            <path d={face.shape} fill={front} />
            <path
              d={face.highlight}
              stroke="#e0f0f5"
              strokeWidth=".9"
              opacity=".8"
            />
          </g>
        ))}
    </>
  );
}
