/** An illustrative alpha/beta fold in the site's flat, outlined drawing style. */
export default function ProteinRibbonIllustration() {
  return (
    <g stroke="currentColor" strokeWidth="1.5">
      <g opacity=".3">
        <path
          d="M78 99c20-44 66-66 116-62m91 12c42 10 68 39 77 73M90 221c50 35 131 37 180 17"
          strokeDasharray="3 9"
        />
        <path d="M58 134h22m-11-6v12m265 87h28m-14-6v12M274 32h30" />
      </g>

      {/* The chain joins every ribbon, including the turns behind the sheet. */}
      <Loop d="M76 185c-23-16-19-41-5-60 15-20 6-43 26-50 14-5 31 7 44-4" />
      <Loop d="M171 180c-35-7-35-42-20-62 12-16-1-38 3-57 5-24 38-27 41 6" />
      <Loop d="M316 88c18-23 49-13 43 11-5 20-25 27-23 44 1 10-7 14-18 11" />

      {/* Curved, alternating strands pack into a single beta sheet. */}
      <path
        d="M189 67c-9 28-6 60 2 91l-10 2 22 29 11-36-10 3c-8-29-11-57-3-86Z"
        fill="#d7e7f1"
      />
      <path
        d="M220 193c-10-31-14-63-7-89l-10-3 26-25 5 36-10-4c-7 24-2 54 7 82Z"
        fill="#e5eff4"
      />
      <path
        d="M246 64c-10 30-12 61-5 91l-10 2 22 30 13-35-11 1c-6-27-4-55 4-85Z"
        fill="#d7e7f1"
      />
      <path
        d="M272 182c-6-27-2-51 10-73l-10-5 31-20-3 35-8-5c-12 21-14 43-10 66Z"
        fill="#e5eff4"
      />

      {/* A few flat reverse faces suggest ribbon twist without glossy lighting. */}
      <path
        d="M189 67c-3 9-5 19-5 29l12 2c0-9 2-19 5-28Z"
        fill="#bfd3e3"
      />
      <path
        d="M218 150c2 14 5 28 9 41l4-1c-4-12-7-25-9-39Z"
        fill="#bfd3e3"
        stroke="none"
      />
      <path
        d="M246 64c-3 10-6 21-7 31l13 2c1-10 4-21 7-30Z"
        fill="#bfd3e3"
      />
      <path
        d="m203 119 8 1m-7 14 8 1m-4 14 7 1m16-29 8 1m-8 14 8 1m-7 13 8 1m18-28 16 5m-17 9 13 4m-12 10 8 2"
        opacity=".3"
        strokeDasharray="2 3"
        strokeWidth="1"
      />
      <Loop d="M203 189c3 25 35 30 22 3" />
      <Loop d="M229 76c2-24 31-33 24-10" />
      <Loop d="M253 187c6 22 34 23 24-6" />
      <Loop d="M303 84c2-9 8-5 13 4" />

      {/* Overlapping front and rear faces make the helices readable in 2D. */}
      <g transform="translate(120 77) rotate(-15)">
        <Helix turns={4} />
      </g>
      <g transform="translate(307 147) rotate(33) scale(.63)">
        <Helix turns={3} />
      </g>
      <Loop d="M291 199c-6 16 7 30 23 27 16-4 17-23 34-21" />
      <g fill="var(--bg)">
        <circle cx="76" cy="185" r="3.5" />
        <circle cx="348" cy="205" r="3.5" />
      </g>
    </g>
  );
}

function Loop({ d }: { d: string }) {
  return <path d={d} fill="none" strokeWidth="2.2" />;
}

/** Draw a slightly curved helix as alternating flat ribbon faces. */
function Helix({ turns }: { turns: number }) {
  const faces = Array.from({ length: turns * 2 }, (_, index) => {
    const start = Math.PI * index;
    const edge = (offset: number) =>
      Array.from({ length: 17 }, (_, step) => {
        const angle = start + (step / 16) * Math.PI;
        const progress = angle / (Math.PI * 2 * turns);
        const bend = Math.sin(progress * Math.PI) * 4;
        const radius = 22 - Math.sin(progress * Math.PI) * 3;
        const x = Math.cos(angle) * radius + bend;
        const y = (angle / (Math.PI * 2)) * 28 + Math.sin(angle) * 4 + offset;
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      });
    const upper = edge(-4.5);
    const lower = edge(4.5);
    return {
      index,
      front: index % 2 === 0,
      shape: `M${upper.join('L')}L${lower.reverse().join('L')}Z`,
    };
  });
  return (
    <>
      {faces
        .filter((face) => !face.front)
        .map((face) => (
          <path key={face.index} d={face.shape} fill="#bfd3e3" />
        ))}
      {faces
        .filter((face) => face.front)
        .map((face) => (
          <path key={face.index} d={face.shape} fill="#e5eff4" />
        ))}
    </>
  );
}
