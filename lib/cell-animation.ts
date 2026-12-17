const ease = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};
const between = (value: number, start: number, end: number) =>
  ease((value - start) / (end - start));

type Point = [number, number];
// Coordinates share CellTransport's viewBox: ER → Golgi, Golgi → lysosome,
// and Golgi → plasma membrane. Each packet has a finite budding/fusion cycle.
const routes: [Point, Point, Point, Point][] = [
  [
    [330, 215],
    [510, 220],
    [535, 320],
    [400, 412],
  ],
  [
    [340, 580],
    [320, 650],
    [180, 690],
    [105, 626],
  ],
  [
    [440, 525],
    [535, 500],
    [530, 660],
    [572, 700],
  ],
];
function position(points: Point[], t: number): Point {
  const u = 1 - t;
  return [0, 1].map(
    (axis) =>
      u * u * u * points[0][axis] +
      3 * u * u * t * points[1][axis] +
      3 * u * t * t * points[2][axis] +
      t * t * t * points[3][axis]
  ) as Point;
}

// Cache DOM references once; the frame loop neither renders React nor reads layout.
export function createCellActivity(element: HTMLElement, seed: number) {
  const drift = element.querySelector<HTMLElement>('[data-cell-drift]')!;
  const cargo = Array.from(
    element.querySelectorAll<SVGGElement>('[data-cell-cargo]')
  ).map((node) => ({
    node,
    route: Number(node.dataset.route),
    offset: Number(node.dataset.offset),
  }));
  const particles = Array.from(
    element.querySelectorAll<SVGGElement>('[data-cell-particle]')
  );
  const fission = element.querySelector<SVGSVGElement>('[data-cell-fission]');
  const body = fission?.querySelector<SVGGElement>('[data-fission-body]');
  const outlines = fission
    ? Array.from(
        fission.querySelectorAll<SVGPathElement>(
          '[data-fission-outline], [data-fission-matrix], [data-fission-clip]'
        )
      )
    : [];
  const folds = fission
    ? Array.from(fission.querySelectorAll<SVGGElement>('[data-fission-folds]'))
    : [];

  return (seconds: number, moving: boolean) => {
    const time = moving ? seconds : 0;
    const phase = seed * 1.73;
    const x = moving
      ? Math.sin(time * 0.19 + phase) * 24 + Math.sin(time * 0.37 + phase) * 6
      : 0;
    const y = moving
      ? Math.cos(time * 0.16 + phase) * 19 + Math.sin(time * 0.28 + phase) * 5
      : 0;
    const turn = moving ? Math.sin(time * 0.12 + phase) * 4 : 0;
    drift.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${turn.toFixed(2)}deg)`;
    particles.forEach((particle, i) => {
      const x =
        25 +
        ((i * 73) % 350) +
        Math.sin(time * 0.4 + i) * 13 +
        Math.cos(time * 0.7 + i) * 4;
      const y =
        20 +
        ((i * 47) % 280) +
        Math.cos(time * 0.27 + i) * 15 +
        Math.sin(time * 0.53 + i) * 5;
      particle.setAttribute(
        'transform',
        `translate(${x.toFixed(2)} ${y.toFixed(2)})`
      );
    });
    cargo.forEach(({ node, route, offset }) => {
      const t = (time / (14 + route * 3) + offset + seed * 0.13) % 1;
      const [x, y] = position(routes[route], between(t, 0.09, 0.88));
      const size =
        0.12 + 0.88 * between(t, 0, 0.12) * (1 - between(t, 0.86, 1));
      node.setAttribute(
        'transform',
        `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${size.toFixed(3)})`
      );
      node.setAttribute(
        'opacity',
        String(between(t, 0, 0.04) * (1 - between(t, 0.96, 1)))
      );
    });
    if (!fission || !body) return;
    const p = (time / 36 + 0.24 + seed * 0.065) % 1;
    const growing = between(p, 0.08, 0.4);
    const pinching = between(p, 0.4, 0.64);
    const separated = p >= 0.64;
    const spread = separated ? 3 + between(p, 0.64, 0.94) * 43 : 0;
    const l = 139 - growing * 10 - spread;
    const r = 261 + growing * 10 + spread;
    const neck = 53 * (1 - pinching);
    const cap = (x: number, side: number) =>
      `M${x} 98C${x - 82} 98 ${x - 82} 222 ${x} 222C${x + side * 12} 222 ${x + side * 71} 207 ${x + side * 71} 160C${x + side * 71} 113 ${x + side * 12} 98 ${x} 98Z`;
    // A continuous two-lobed membrane narrows to a neck, then becomes two
    // closed membranes. Daughter organelles separate before the loop renews.
    const d = separated
      ? cap(l, 1) +
        ` M${r} 98C${r + 82} 98 ${r + 82} 222 ${r} 222C${r - 12} 222 ${r - 71} 207 ${r - 71} 160C${r - 71} 113 ${r - 12} 98 ${r} 98Z`
      : `M200 ${160 - neck}C177 ${160 - neck} ${l + 30} 98 ${l} 98C${l - 82} 98 ${l - 82} 222 ${l} 222C${l + 30} 222 177 ${160 + neck} 200 ${160 + neck}C223 ${160 + neck} ${r - 30} 222 ${r} 222C${r + 82} 222 ${r + 82} 98 ${r} 98C${r - 30} 98 223 ${160 - neck} 200 ${160 - neck}Z`;
    outlines.forEach((path) => path.setAttribute('d', d));
    folds[0].setAttribute('transform', `translate(${l} 160)`);
    folds[1].setAttribute('transform', `translate(${r} 160)`);
    body.setAttribute(
      'opacity',
      String(between(p, 0, 0.07) * (1 - between(p, 0.91, 1)))
    );
    const scale = 0.89 + 0.11 * growing;
    body.setAttribute(
      'transform',
      `translate(200 160) scale(${scale.toFixed(3)}) translate(-200 -160)`
    );
    fission.dataset.stage = separated
      ? 'separated'
      : pinching > 0
        ? 'constricting'
        : 'growing';
  };
}
