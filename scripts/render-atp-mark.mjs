// Regenerate the static ATP illustration from the checked-in RCSB CCD geometry.
// node scripts/render-atp-mark.mjs
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const molecule = JSON.parse(
  await readFile(new URL('data/atp-illustration.json', root), 'utf8')
);
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const sub = (a, b) => a.map((value, i) => value - b[i]);
const unit = (a) => a.map((value) => value / Math.hypot(...a));
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const original = new Map(molecule.atoms.map((atom) => [atom.id, atom]));
// View the adenine face obliquely so both fused rings and the phosphate branch
// remain legible. This fixed, right-handed camera retains the source geometry.
const horizontal = unit(
  sub(original.get('PG').position, original.get('N1').position)
);
const normal = unit(
  cross(
    sub(original.get('C6').position, original.get('C4').position),
    sub(original.get('N3').position, original.get('C4').position)
  )
);
const vertical = unit(cross(normal, horizontal));
const depth = unit(cross(horizontal, vertical));
// Turn the molecule slightly to separate all three phosphate groups in the
// projection without flattening the adenine rings into an edge-on view.
const turn = -0.6;
const viewHorizontal = horizontal.map(
  (value, i) => value * Math.cos(turn) + depth[i] * Math.sin(turn)
);
const viewDepth = depth.map(
  (value, i) => value * Math.cos(turn) - horizontal[i] * Math.sin(turn)
);
const angle = -0.52;
const projected = molecule.atoms.map((atom) => {
  const x = dot(viewHorizontal, atom.position),
    y = dot(vertical, atom.position);
  return {
    ...atom,
    point: [
      x * Math.cos(angle) - y * Math.sin(angle),
      x * Math.sin(angle) + y * Math.cos(angle),
      dot(viewDepth, atom.position),
    ],
  };
});
const min = [0, 1].map((axis) =>
  Math.min(...projected.map((atom) => atom.point[axis]))
);
const max = [0, 1].map((axis) =>
  Math.max(...projected.map((atom) => atom.point[axis]))
);
const scale = Math.min(108 / (max[0] - min[0]), 92 / (max[1] - min[1]));
const atoms = new Map(
  projected.map((atom) => [
    atom.id,
    {
      ...atom,
      point: [
        64 + (atom.point[0] - (min[0] + max[0]) / 2) * scale,
        54 + (atom.point[1] - (min[1] + max[1]) / 2) * scale,
        atom.point[2],
      ],
    },
  ])
);
const f = (value) => value.toFixed(2);
const xy = (point) => `${f(point[0])},${f(point[1])}`;
const path = (points) => 'M' + points.map(xy).join('L');
const drawings = [];
const rings = [
  ['N9', 'C8', 'N7', 'C5', 'C4'],
  ['C5', 'C6', 'N1', 'C2', 'N3', 'C4'],
  ["C1'", "O4'", "C4'", "C3'", "C2'"],
];
// Translucent ring faces echo the folded surfaces of the site's protein drawing.
for (const ring of rings) {
  const points = ring.map((id) => atoms.get(id).point);
  drawings.push({
    z: Math.min(...points.map((p) => p[2])) - 1,
    svg: `<path d="${path(points)}Z" fill="url(#ring-face)" stroke="#779ab4" stroke-width=".65"/>`,
  });
}
for (const bond of molecule.bonds) {
  const a = atoms.get(bond.from).point,
    b = atoms.get(bond.to).point;
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const offset = bond.order === 'DOUB' ? 1.1 : 0;
  const dx = (-(b[1] - a[1]) / length) * offset,
    dy = ((b[0] - a[0]) / length) * offset;
  for (const sign of offset ? [-1, 1] : [0]) {
    const p = [a[0] + dx * sign, a[1] + dy * sign],
      q = [b[0] + dx * sign, b[1] + dy * sign];
    drawings.push({
      z: (a[2] + b[2]) / 2 - 0.25,
      svg: `<path d="${path([p, q])}" stroke="#6f95af" stroke-width="${offset ? 1.45 : 2.6}"/><path d="${path(
        [
          [p[0] - 0.35, p[1] - 0.35],
          [q[0] - 0.35, q[1] - 0.35],
        ]
      )}" stroke="#e1edf3" stroke-width="${offset ? 0.4 : 0.75}"/>`,
    });
  }
}
for (const atom of atoms.values()) {
  const radius = { C: 1.65, N: 2.1, O: 2.55, P: 3.55 }[atom.element];
  drawings.push({
    z: atom.point[2],
    svg: `<circle cx="${f(atom.point[0])}" cy="${f(atom.point[1])}" r="${radius}" fill="url(#atom-${atom.element})" stroke="#648ba8" stroke-width=".55"/>`,
  });
}
const palettes = {
  C: ['#dbe8f0', '#abc6d9'],
  N: ['#c5ddea', '#83abc7'],
  O: ['#e7f0f5', '#b5d1e2'],
  P: ['#c2dceb', '#78a7c8'],
};
const gradients = Object.entries(palettes)
  .map(
    ([element, [light, shade]]) =>
      `<radialGradient id="atom-${element}" cx="30%" cy="24%" r="85%"><stop stop-color="${light}"/><stop offset=".65" stop-color="${shade}"/><stop offset="1" stop-color="#7096b2"/></radialGradient>`
  )
  .join('\n');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" fill="none" stroke-linecap="round" stroke-linejoin="round">
<title>ATP molecular illustration</title>
<desc>Static two-dimensional illustration of adenosine triphosphate, drawn from RCSB Chemical Component Dictionary ATP model coordinates. Hydrogens are omitted and colors follow the site's blue palette. Source: https://www.rcsb.org/ligand/ATP</desc>
<defs>
<linearGradient id="ring-face" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e3eef5" stop-opacity=".9"/><stop offset="1" stop-color="#9ebfd7" stop-opacity=".85"/></linearGradient>
${gradients}
</defs>
${drawings
  .sort((a, b) => a.z - b.z)
  .map((item) => item.svg)
  .join('\n')}
<text x="85" y="118" fill="#326284" font-family="Arial, sans-serif" font-size="16" font-weight="500" letter-spacing=".5">ATP</text>
</svg>\n`;
await writeFile(new URL('public/images/brand/atp-mark.svg', root), svg);
console.log(
  `Rendered static ATP mark: ${atoms.size} atoms, ${molecule.bonds.length} bonds.`
);
