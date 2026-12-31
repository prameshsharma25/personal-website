type Point = readonly [number, number];
type Vector = readonly [number, number, number];
type Sample = { center: Vector; across: Vector };

export type RibbonSegment = {
  index: number;
  path: string;
  color: string;
  endColor: string;
  start: Point;
  end: Point;
  depth: number;
};

const SAMPLES = 257;
export const FOLD_CYCLE_MS = 12000;

const add = (a: Vector, b: Vector): Vector => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
const subtract = (a: Vector, b: Vector): Vector => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const multiply = (a: Vector, scale: number): Vector => [
  a[0] * scale,
  a[1] * scale,
  a[2] * scale,
];
const dot = (a: Vector, b: Vector) =>
  a.reduce((sum, v, i) => sum + v * b[i], 0);
const unit = (a: Vector): Vector => multiply(a, 1 / (Math.hypot(...a) || 1));
const mix = (a: Vector, b: Vector, t: number): Vector =>
  add(a, multiply(subtract(b, a), t));
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const project = ([x, y, z]: Vector): Point => [x, y - z * 0.14];

function loop(
  start: Vector,
  control1: Vector,
  control2: Vector,
  end: Vector
): Sample[] {
  return Array.from({ length: 41 }, (_, index) => {
    const t = index / 40;
    const s = 1 - t;
    const center = add(
      add(multiply(start, s ** 3), multiply(control1, 3 * s * s * t)),
      add(multiply(control2, 3 * s * t * t), multiply(end, t ** 3))
    );
    const tangent = add(
      add(
        multiply(subtract(control1, start), 3 * s * s),
        multiply(subtract(control2, control1), 6 * s * t)
      ),
      multiply(subtract(end, control2), 3 * t * t)
    );
    return {
      center,
      across: multiply(unit([-tangent[1], tangent[0], 0]), 2.2),
    };
  });
}

/** A flat ribbon wound around a helix axis, including its rear-facing turns. */
function helix(
  start: Vector,
  end: Vector,
  turns: number,
  phase: number
): Sample[] {
  const axis = subtract(end, start);
  const direction = unit(axis);
  let side = unit([-direction[1], direction[0], 0]);
  if (side[0] < 0) side = multiply(side, -1);
  // Both helices are right-handed even though their chain directions oppose.
  const depth = unit(cross(direction, side));
  const radius = 22;
  const angleRange = turns * Math.PI * 2;
  return Array.from({ length: 241 }, (_, index) => {
    const t = index / 240;
    const angle = phase + t * angleRange;
    const center = add(
      mix(start, end, t),
      add(
        multiply(side, radius * Math.cos(angle)),
        multiply(depth, radius * Math.sin(angle))
      )
    );
    const tangent = unit(
      add(
        axis,
        add(
          multiply(side, -radius * Math.sin(angle) * angleRange),
          multiply(depth, radius * Math.cos(angle) * angleRange)
        )
      )
    );
    // The ribbon's width follows the helix axis, perpendicular to its backbone.
    const across = unit(
      subtract(direction, multiply(tangent, dot(direction, tangent)))
    );
    const taper = smooth(clamp(Math.min(t, 1 - t) / 0.055));
    return { center, across: multiply(across, 2.2 + 6.3 * taper) };
  });
}

/** Curved, twisted beta strands with an arrow at the C-terminal end. */
function strand(start: Vector, end: Vector, twist: number): Sample[] {
  return Array.from({ length: 81 }, (_, index) => {
    const t = index / 80;
    const center = add(mix(start, end, t), [
      7 * Math.sin(t * Math.PI * 2),
      0,
      9 * Math.sin(t * Math.PI),
    ]);
    const turn = twist + (t - 0.5) * 0.7;
    const width = t < 0.78 ? 10.5 : (19.5 * (1 - t)) / 0.22;
    return {
      center,
      across: [
        Math.cos(turn) * width,
        1.5 * Math.sin(t * Math.PI),
        Math.sin(turn) * width,
      ],
    };
  });
}

function join(sections: Sample[][]): Sample[] {
  const result: Sample[] = [];
  for (const section of sections) {
    // Ribbon edges are unoriented. Keep their signs consistent through loops.
    const previous = result[result.length - 1];
    const flip = previous && dot(previous.across, section[0].across) < 0;
    result.push(
      ...section.map((sample) => ({
        center: sample.center,
        across: flip ? multiply(sample.across, -1) : sample.across,
      }))
    );
  }
  return result;
}

// Equal arc-length samples keep one continuous, ordered backbone during the morph.
function sampleChain(samples: Sample[]): Sample[] {
  const distances = [0];
  for (let i = 1; i < samples.length; i++) {
    distances.push(
      distances[i - 1] +
        Math.hypot(...subtract(samples[i].center, samples[i - 1].center))
    );
  }
  let segment = 1;
  return Array.from({ length: SAMPLES }, (_, index) => {
    const distance = (index / (SAMPLES - 1)) * distances[distances.length - 1];
    while (segment < distances.length - 1 && distances[segment] < distance)
      segment++;
    const span = distances[segment] - distances[segment - 1];
    const t = span ? (distance - distances[segment - 1]) / span : 0;
    return {
      center: mix(samples[segment - 1].center, samples[segment].center, t),
      across: mix(samples[segment - 1].across, samples[segment].across, t),
    };
  });
}

const firstHelix = helix([188, 218, 0], [213, 66, 0], 4.15, 0.3);
const secondHelix = helix([258, 70, -6], [277, 217, -6], 4.35, Math.PI);
const ground = sampleChain(
  join([
    loop([145, 227, 6], [155, 247, 6], [192, 247, 4], firstHelix[0].center),
    firstHelix,
    loop(
      firstHelix[240].center,
      [222, 38, -6],
      [259, 34, -14],
      secondHelix[0].center
    ),
    secondHelix,
    loop(secondHelix[240].center, [275, 246, 8], [310, 242, 8], [330, 218, 4]),
  ])
);

const strands = [
  strand([148, 203, -24], [172, 101, -24], -0.5),
  strand([204, 79, -8], [194, 215, -8], -0.22),
  strand([225, 217, 18], [239, 65, 18], 0.05),
  strand([271, 78, 1], [270, 206, 1], 0.25),
  strand([302, 195, -23], [315, 109, -23], 0.6),
];
const alternative = sampleChain(
  join([
    loop(
      [125, 230, -24],
      [147, 245, -24],
      [139, 218, -24],
      strands[0][0].center
    ),
    strands[0],
    loop(
      strands[0][80].center,
      [177, 67, -22],
      [207, 52, -15],
      strands[1][0].center
    ),
    strands[1],
    loop(
      strands[1][80].center,
      [194, 249, 0],
      [226, 253, 15],
      strands[2][0].center
    ),
    strands[2],
    loop(
      strands[2][80].center,
      [242, 32, 15],
      [279, 45, 4],
      strands[3][0].center
    ),
    strands[3],
    loop(
      strands[3][80].center,
      [274, 239, -4],
      [305, 231, -16],
      strands[4][0].center
    ),
    strands[4],
    loop(strands[4][80].center, [321, 77, -22], [339, 79, -22], [352, 89, -22]),
  ])
);
const open = sampleChain(
  loop([118, 187, 0], [196, -30, 0], [286, 332, 0], [361, 139, 0])
);

export function foldProgress(time: number): number {
  const phase = (time % FOLD_CYCLE_MS) / 3000;
  if (phase < 1) return 0;
  if (phase < 2) return smooth(phase - 1);
  if (phase < 3) return 1;
  return 1 - smooth(phase - 3);
}

function foldedSamples(progress: number): Sample[] {
  if (progress === 0) return ground;
  if (progress === 1) return alternative;
  const from = progress < 0.5 ? ground : open;
  const to = progress < 0.5 ? open : alternative;
  const t = smooth(progress < 0.5 ? progress * 2 : (progress - 0.5) * 2);
  return from.map((sample, index) => ({
    center: mix(sample.center, to[index].center, t),
    across: mix(sample.across, to[index].across, t),
  }));
}

const light = unit([-0.45, -0.65, 0.8]);
function shade(samples: Sample[], index: number): string {
  const before = samples[Math.max(0, index - 1)];
  const after = samples[Math.min(samples.length - 1, index + 1)];
  const tangent = subtract(after.center, before.center);
  let normal = unit(cross(tangent, samples[index].across));
  if (normal[2] < 0) normal = multiply(normal, -1);
  const intensity = clamp(0.16 + Math.max(0, dot(normal, light)) * 0.84);
  const dark = [17, 60, 86];
  const pale = [151, 202, 223];
  return `rgb(${dark.map((v, i) => Math.round(v + (pale[i] - v) * intensity)).join(',')})`;
}

const pointText = ([x, y]: Point) => `${x.toFixed(2)} ${y.toFixed(2)}`;
function curveSegment(points: readonly Point[], index: number): string {
  const before = points[Math.max(0, index - 1)];
  const start = points[index];
  const end = points[index + 1];
  const after = points[Math.min(points.length - 1, index + 2)];
  return `C${pointText([start[0] + (end[0] - before[0]) / 6, start[1] + (end[1] - before[1]) / 6])} ${pointText([end[0] - (after[0] - start[0]) / 6, end[1] - (after[1] - start[1]) / 6])} ${pointText(end)}`;
}

export function chainPath(points: readonly Point[]): string {
  return `M${pointText(points[0])}${points
    .slice(1)
    .map((_, i) => curveSegment(points, i))
    .join('')}`;
}

/** Project an illustrative ribbon into SVG; no WebGL or measured pathway is implied. */
export function foldRibbon(progress: number, step = 2) {
  const samples = foldedSamples(progress).filter(
    (_, i) => i % step === 0 || i === SAMPLES - 1
  );
  const points = samples.map(({ center }) => project(center));
  const left = samples.map(({ center, across }) =>
    project(add(center, across))
  );
  const right = samples
    .map(({ center, across }) => project(subtract(center, across)))
    .reverse();
  const colors = samples.map((_, i) => shade(samples, i));
  const ribbons: RibbonSegment[] = samples.slice(1).map((_, i) => ({
    index: i,
    path: `M${pointText(left[i])}${curveSegment(left, i)}L${pointText(right[samples.length - i - 2])}${curveSegment(right, samples.length - i - 2)}Z`,
    depth: (samples[i].center[2] + samples[i + 1].center[2]) / 2,
    color: colors[i],
    endColor: colors[i + 1],
    start: points[i],
    end: points[i + 1],
  }));
  ribbons.sort((a, b) => a.depth - b.depth || a.index - b.index);
  return {
    path: chainPath(points),
    ribbons,
    termini: [points[0], points[points.length - 1]],
  };
}
