// Regenerate the decorative About illustration without a browser or WebGL.
// node scripts/render-about-protein.mjs
// Source: chain A, PDB 1LYZ. Secondary structure comes from its HELIX/SHEET records.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const source = new URL('public/tools/protein-annotations/1LYZ.pdb', root);
const destination = new URL('public/images/about-protein-ribbon.svg', root);

const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const mul = (a, s) => a.map((v) => v * s);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const unit = (a) => mul(a, 1 / Math.max(Math.hypot(...a), 1e-9));
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
// Fixed orthographic basis, right-handed to preserve chirality.
const camera = [
  [-0.686334416, -0.610873618, -0.394687841],
  [0.676428123, -0.33679368, -0.654992375],
  [0.267189192, -0.716521765, 0.644365189],
];
const project = (p) => camera.map((axis) => dot(axis, p));

const residues = new Map(),
  sections = [];
for (const line of (await readFile(source, 'utf8')).split('\n')) {
  if (line.startsWith('HELIX') && line[19] === 'A')
    sections.push([
      Number(line.slice(21, 25)),
      Number(line.slice(33, 37)),
      'H',
    ]);
  if (line.startsWith('SHEET') && line[21] === 'A')
    sections.push([
      Number(line.slice(22, 26)),
      Number(line.slice(33, 37)),
      'E',
    ]);
  if (
    !line.startsWith('ATOM') ||
    line[21] !== 'A' ||
    ![' ', 'A'].includes(line[16])
  )
    continue;
  const id = Number(line.slice(22, 26));
  if (!residues.has(id)) residues.set(id, {});
  residues.get(id)[line.slice(12, 16).trim()] = project([
    Number(line.slice(30, 38)),
    Number(line.slice(38, 46)),
    Number(line.slice(46, 54)),
  ]);
}
const chain = [...residues.entries()].filter(([, a]) => a.CA);
const kinds = chain.map(
  ([id]) => sections.find(([a, b]) => a <= id && id <= b)?.[2] ?? 'C'
);
const backbone = chain.map(([, a]) => a.CA);
const points = backbone.map((p, i) =>
  i > 0 && i < backbone.length - 1 && kinds[i] !== 'H'
    ? mul(add(add(backbone[i - 1], mul(p, 2)), backbone[i + 1]), 0.25)
    : p
);
const frames = [];
for (let i = 0; i < points.length; i++) {
  const prev = points[Math.max(0, i - 1)],
    next = points[Math.min(points.length - 1, i + 1)];
  const tangent = unit(sub(next, prev));
  const peptide = sub(chain[i][1].O, chain[i][1].C);
  let frame = unit(
    kinds[i] === 'H'
      ? cross(tangent, add(sub(next, mul(points[i], 2)), prev))
      : sub(peptide, mul(tangent, dot(peptide, tangent)))
  );
  if (i && dot(frame, frames[i - 1]) < 0) frame = mul(frame, -1);
  frames.push(frame);
}
function spline(values, t) {
  const i = Math.min(Math.floor(t), values.length - 2),
    f = t - i;
  const [p0, p1, p2, p3] = [i - 1, i, i + 1, i + 2].map(
    (n) => values[Math.max(0, Math.min(values.length - 1, n))]
  );
  return p1.map(
    (v, j) =>
      0.5 *
      (2 * v +
        (-p0[j] + p2[j]) * f +
        (2 * p0[j] - 5 * v + 4 * p2[j] - p3[j]) * f ** 2 +
        (-p0[j] + 3 * v - 3 * p2[j] + p3[j]) * f ** 3)
  );
}
function ribbonWidth(t) {
  const i = Math.min(Math.round(t), kinds.length - 1);
  if (kinds[i] === 'H') return 1.05;
  if (kinds[i] === 'C') return 0.16;
  let end = i;
  while (end < kinds.length - 1 && kinds[end + 1] === 'E') end++;
  const remaining = end + 0.5 - t;
  return remaining > 1.5 ? 0.85 : Math.max(0, remaining) + 0.05;
}
const minimum = [0, 1, 2].map((axis) =>
  Math.min(...points.map((p) => p[axis]))
);
const maximum = [0, 1, 2].map((axis) =>
  Math.max(...points.map((p) => p[axis]))
);
const center = mul(add(minimum, maximum), 0.5);
const scale = Math.min(
  310 / (maximum[0] - minimum[0]),
  218 / (maximum[1] - minimum[1])
);
const xy = (p) =>
  `${(210 + (p[0] - center[0]) * scale).toFixed(2)},${(140 - (p[1] - center[1]) * scale).toFixed(2)}`;
const path = (vertices) => 'M' + vertices.map(xy).join('L');
const segments = [],
  samples = 12;
for (let k = 0; k < (points.length - 1) * samples; k++) {
  const t = k / samples,
    nt = (k + 1) / samples;
  const p = spline(points, t),
    q = spline(points, nt),
    tangent = unit(sub(q, p));
  const frameAt = (s) => {
    const f = spline(frames, s);
    return unit(sub(f, mul(tangent, dot(f, tangent))));
  };
  const a = frameAt(t),
    b = frameAt(nt);
  let element;
  if (kinds[Math.round((t + nt) / 2)] === 'C') {
    element = `<path d="${path([p, q])}" fill="none" stroke="#789cb7" stroke-width="2.1"/>`;
  } else {
    const normal = unit(cross(tangent, a)),
      light = (normal[2] + 1) / 2;
    const face = [166, 195, 216].map((v, i) =>
      Math.round(v + ([218, 231, 239][i] - v) * light)
    );
    const fill =
      '#' + face.map((v) => v.toString(16).padStart(2, '0')).join('');
    const left = [
      sub(p, mul(a, ribbonWidth(t))),
      sub(q, mul(b, ribbonWidth(nt))),
    ];
    const right = [
      add(p, mul(a, ribbonWidth(t))),
      add(q, mul(b, ribbonWidth(nt))),
    ];
    element =
      `<path d="${path([left[0], left[1], right[1], right[0]])}Z" fill="${fill}" stroke="${fill}" stroke-width=".4"/>` +
      `<path d="${path(left)}${path(right)}" fill="none" stroke="#648bb4" stroke-width=".7"/>`;
  }
  segments.push({ depth: (p[2] + q[2]) / 2, element });
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 280" stroke-linecap="round" stroke-linejoin="round">
<title>Lysozyme ribbon structure</title>
<desc>A two-dimensional ribbon projection of chain A from PDB 1LYZ, with alpha helices, beta strands, and connecting loops.</desc>
<g fill="none" stroke="#648bb4" stroke-width="1" opacity=".25">
<path d="M57 92C99 31 169 17 217 23M305 40C348 61 375 100 380 148M55 200C81 231 129 251 171 254M266 255C302 250 332 234 355 211" stroke-dasharray="2 9"/>
<path d="M48 145h20m-10-5v10M299 22h26m-13-5v10M307 252h24m-12-5v10"/>
</g>
${segments
  .sort((a, b) => a.depth - b.depth)
  .map(({ element }) => element)
  .join('\n')}
</svg>\n`;
await mkdir(new URL('./', destination), { recursive: true });
await writeFile(destination, svg);
console.log(
  `Rendered ${chain.length} residues → ${fileURLToPath(destination)}`
);
