import * as THREE from 'three';

export function createRedBloodCellGeometry(compact = false) {
  // Rotationally symmetric disc with a thin center and a thicker outer rim.
  const redCell = new THREE.BufferGeometry();
  const segments = compact ? 48 : 72,
    rings = compact ? 18 : 28;
  const positions = [],
    indices = [];
  for (let side = 0; side < 2; side++) {
    for (let ring = 0; ring <= rings; ring++) {
      const r = ring / rings;
      const thickness =
        0.5 *
        Math.sqrt(Math.max(0, 1 - r * r)) *
        (0.21 + 2.0 * r * r - 1.12 * r ** 4);
      for (let segment = 0; segment <= segments; segment++) {
        const angle = (segment / segments) * Math.PI * 2;
        positions.push(
          r * Math.cos(angle),
          r * Math.sin(angle),
          thickness * (side ? -1 : 1)
        );
        if (ring < rings && segment < segments) {
          const a =
            side * (rings + 1) * (segments + 1) +
            ring * (segments + 1) +
            segment;
          const b = a + segments + 1;
          if (side) indices.push(a, b, a + 1, b, b + 1, a + 1);
          else indices.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
  }
  redCell.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  );
  redCell.setIndex(indices);
  redCell.computeVertexNormals();
  return redCell;
}
