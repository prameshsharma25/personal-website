type Point = readonly [number, number];

const RESIDUES = 72;
export const FOLD_CYCLE_MS = 12000;

function curve(start: Point, control: Point, end: Point): Point[] {
  return Array.from({ length: 25 }, (_, index) => {
    const t = index / 24;
    return [
      (1 - t) ** 2 * start[0] + 2 * (1 - t) * t * control[0] + t ** 2 * end[0],
      (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * control[1] + t ** 2 * end[1],
    ];
  });
}

// Equal arc-length samples keep each drawn residue's identity through the morph.
function sampleChain(points: Point[]): Point[] {
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    distances.push(
      distances[i - 1] +
        Math.hypot(
          points[i][0] - points[i - 1][0],
          points[i][1] - points[i - 1][1]
        )
    );
  }
  let segment = 1;
  return Array.from({ length: RESIDUES }, (_, index) => {
    const distance = (index / (RESIDUES - 1)) * distances[distances.length - 1];
    while (segment < distances.length - 1 && distances[segment] < distance)
      segment++;
    const span = distances[segment] - distances[segment - 1];
    const t = span ? (distance - distances[segment - 1]) / span : 0;
    return [
      points[segment - 1][0] +
        (points[segment][0] - points[segment - 1][0]) * t,
      points[segment - 1][1] +
        (points[segment][1] - points[segment - 1][1]) * t,
    ];
  });
}

function coil(x: number, startY: number, endY: number): Point[] {
  return Array.from({ length: 181 }, (_, index) => {
    const t = index / 180;
    return [x + 25 * Math.sin(t * Math.PI * 6), startY + (endY - startY) * t];
  });
}

function strand(x: number, startY: number, endY: number): Point[] {
  return Array.from({ length: 61 }, (_, index) => {
    const t = index / 60;
    return [x + 2.5 * Math.sin(t * Math.PI * 12), startY + (endY - startY) * t];
  });
}

/** Conceptual 2D folds, not coordinates or a measured folding pathway. */
export const groundFold = sampleChain([
  ...curve([119, 234], [151, 244], [174, 220]),
  ...coil(174, 220, 76),
  ...curve([174, 76], [240, 28], [306, 76]),
  ...coil(306, 76, 220),
  ...curve([306, 220], [333, 246], [357, 234]),
]);

export const alternativeFold = sampleChain([
  ...curve([102, 239], [128, 244], [128, 220]),
  ...strand(128, 220, 74),
  ...curve([128, 74], [165, 35], [202, 74]),
  ...strand(202, 74, 220),
  ...curve([202, 220], [239, 261], [276, 220]),
  ...strand(276, 220, 74),
  ...curve([276, 74], [313, 35], [350, 74]),
  ...strand(350, 74, 220),
  ...curve([350, 220], [350, 245], [378, 239]),
]);

const openChain = sampleChain(
  Array.from({ length: 181 }, (_, index) => {
    const t = index / 180;
    return [88 + t * 304, 155 + 56 * Math.sin(t * Math.PI * 3)];
  })
);

function smooth(t: number) {
  return t * t * (3 - 2 * t);
}

export function foldProgress(time: number): number {
  const phase = (time % FOLD_CYCLE_MS) / 3000;
  if (phase < 1) return 0;
  if (phase < 2) return smooth(phase - 1);
  if (phase < 3) return 1;
  return 1 - smooth(phase - 3);
}

export function foldedChain(progress: number): Point[] {
  const from = progress < 0.5 ? groundFold : openChain;
  const to = progress < 0.5 ? openChain : alternativeFold;
  const t = smooth(progress < 0.5 ? progress * 2 : (progress - 0.5) * 2);
  return from.map(([x, y], index) => [
    x + (to[index][0] - x) * t,
    y + (to[index][1] - y) * t,
  ]);
}

/** A smooth backbone through the same ordered points used for the residue dots. */
export function chainPath(points: readonly Point[]): string {
  let path = `M${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const before = points[Math.max(0, i - 1)];
    const start = points[i];
    const end = points[i + 1];
    const after = points[Math.min(points.length - 1, i + 2)];
    path += `C${(start[0] + (end[0] - before[0]) / 6).toFixed(2)} ${(start[1] + (end[1] - before[1]) / 6).toFixed(2)} ${(
      end[0] -
      (after[0] - start[0]) / 6
    ).toFixed(
      2
    )} ${(end[1] - (after[1] - start[1]) / 6).toFixed(2)} ${end[0].toFixed(2)} ${end[1].toFixed(2)}`;
  }
  return path;
}
