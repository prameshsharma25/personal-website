import { useId } from 'react';
import CellOrganelle from './CellOrganelle';

// Illustrative, accelerated processes; not a molecular dynamics simulation.
// Vesicular transport: https://openstax.org/books/biology-2e/pages/4-4-the-endomembrane-system-and-proteins
// Mitochondrial fission: https://pubmed.ncbi.nlm.nih.gov/33446409/
export function DividingMitochondrion() {
  const id = `fission-${useId().replace(/:/g, '')}`;
  const body =
    'M200 107C177 107 169 98 139 98C57 98 57 222 139 222C169 222 177 213 200 213C223 213 231 222 261 222C343 222 343 98 261 98C231 98 223 107 200 107Z';
  return (
    <svg
      viewBox="0 0 400 320"
      data-cell-fission
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}-skin`} x2=".2" y2="1">
          <stop stopColor="#dcebf5" />
          <stop offset=".45" stopColor="#8aafcb" />
          <stop offset="1" stopColor="#376c97" />
        </linearGradient>
        <linearGradient id={`${id}-matrix`} x2=".3" y2="1">
          <stop stopColor="#e1eef6" />
          <stop offset="1" stopColor="#91b5cf" />
        </linearGradient>
        <linearGradient id={`${id}-fold`} x2="1" y2=".2">
          <stop stopColor="#49799e" />
          <stop offset=".4" stopColor="#d7e7f0" />
          <stop offset="1" stopColor="#5d8aaa" />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <path data-fission-clip d={body} />
        </clipPath>
      </defs>
      <g data-fission-body>
        <path
          data-fission-outline
          d={body}
          fill={`url(#${id}-skin)`}
          stroke="#47779b"
          strokeWidth="2"
        />
        <path
          data-fission-matrix
          d={body}
          fill={`url(#${id}-matrix)`}
          stroke="#416f91"
          strokeWidth="2"
          transform="translate(200 160) scale(.94 .86) translate(-200 -160)"
        />
        <g clipPath={`url(#${id}-clip)`}>
          {[0, 1].map((side) => (
            <g
              key={side}
              data-fission-folds={side}
              transform={`translate(${side ? 261 : 139} 160)`}
            >
              {[-34, -9, 16].map((x, i) => (
                <path
                  key={x}
                  d={`M${x} -52C${x - 18} -25 ${x + 24} -13 ${x + 7} 8S${x - 11} 35 ${x + 9} 53L${x + 20} 52C${x + 1} 30 ${x + 21} 17 ${x + 20} 2S${x - 1} -30 ${x + 10} -51Z`}
                  fill={`url(#${id}-fold)`}
                  stroke="#5b87a8"
                  strokeWidth=".8"
                  opacity={1 - i * 0.07}
                />
              ))}
              <path
                d="M-30-40C-12-48 14-48 26-41"
                stroke="#eaf3f8"
                strokeWidth="3"
                strokeLinecap="round"
                opacity=".75"
                fill="none"
              />
            </g>
          ))}
        </g>
      </g>
    </svg>
  );
}

export function CellTransport() {
  const id = `transport-${useId().replace(/:/g, '')}`;
  return (
    <svg
      viewBox="0 0 600 760"
      data-cell-transport
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`${id}-vesicle`} cx="30%" cy="24%" r="80%">
          <stop stopColor="#e9f3f9" />
          <stop offset=".5" stopColor="#85b1d1" />
          <stop offset="1" stopColor="#386f9a" />
        </radialGradient>
      </defs>
      <CellOrganelle kind="reticulum" x="50" y="0" width="380" height="304" />
      <CellOrganelle kind="golgi" x="160" y="330" width="380" height="304" />
      <CellOrganelle kind="lysosome" x="20" y="550" width="160" height="128" />
      <CellOrganelle kind="membrane" x="460" y="615" width="200" height="160" />
      {/* Cargo buds, travels, then merges into the receiving membrane. */}
      {[0, 1, 2].flatMap((route) =>
        [0, 1, 2].map((index) => (
          <g
            key={`${route}-${index}`}
            data-cell-cargo
            data-route={route}
            data-offset={index / 3}
            opacity={index === 0 ? '.8' : '0'}
            transform={`translate(${route === 0 ? '330 215' : route === 1 ? '340 580' : '440 525'})`}
          >
            <circle
              r="13"
              fill={`url(#${id}-vesicle)`}
              stroke="#527fa2"
              strokeWidth="1.3"
            />
            <circle r="9" fill="none" stroke="#d6e7f3" opacity=".7" />
            <circle cx="-3" cy="2" r="2.6" fill="#396589" />
            <circle cx="4" cy="-3" r="2" fill="#396589" />
          </g>
        ))
      )}
    </svg>
  );
}

export function CytoplasmParticles() {
  return (
    <svg
      viewBox="0 0 400 320"
      data-cell-particles
      aria-hidden="true"
      focusable="false"
    >
      {Array.from({ length: 14 }, (_, i) => (
        <g
          key={i}
          data-cell-particle
          transform={`translate(${25 + ((i * 73) % 350)} ${20 + ((i * 47) % 280)})`}
        >
          <ellipse
            rx={i % 3 === 0 ? 3.5 : 2}
            ry={i % 3 === 0 ? 2.5 : 2}
            fill="#477caa"
            opacity={0.3 + (i % 4) * 0.1}
          />
          {i % 3 === 0 && (
            <ellipse cx="2" cy="-2" rx="2.5" ry="1.8" fill="#88b1d0" />
          )}
        </g>
      ))}
    </svg>
  );
}
