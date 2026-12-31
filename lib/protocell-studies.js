import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Two different scales: an amphiphile enclosure, then RNA primer extension.
// Conceptual molecular geometry; neither scene is an atomistic simulation.
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const yAxis = v(0, 1, 0);
function material(color, opacity = 1) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.35,
    metalness: 0.08,
    clearcoat: 0.6,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity === 1,
  });
}
function bond(a, b, radius = 0.016, sides = 6) {
  const direction = b.clone().sub(a);
  const geometry = new THREE.CylinderGeometry(
    radius,
    radius,
    direction.length(),
    sides
  );
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(yAxis, direction.normalize())
  );
  geometry.translate(...a.clone().lerp(b, 0.5).toArray());
  return geometry;
}
function merge(parts) {
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return geometry;
}

export function createMembraneStudy(compact = false) {
  const group = new THREE.Group();
  group.name = 'Fatty-acid membrane assembly';
  const shell = new THREE.Group();
  group.add(shell);
  const count = compact ? 680 : 1300;
  const headGeometry = new THREE.SphereGeometry(0.035, compact ? 8 : 12, 8);
  // A single hydrocarbon tail, appropriate for the simple fatty-acid scene.
  const chain = Array.from({ length: 7 }, (_, i) =>
    v(i % 2 ? 0.012 : -0.012, -0.025 - i * 0.018, 0)
  );
  const tailGeometry = merge(
    chain.slice(1).map((p, i) => bond(chain[i], p, 0.009, 5))
  );
  const heads = new THREE.InstancedMesh(
    headGeometry,
    material('#9acbdf'),
    count * 2
  );
  const tails = new THREE.InstancedMesh(
    tailGeometry,
    material('#367b9c'),
    count * 2
  );
  shell.add(heads, tails);
  const dummy = new THREE.Object3D();
  const directions = [];
  // Open front quarter exposes both leaflets and their inward-facing tails.
  const opening = 2.22;
  for (let i = 0; i < count; i++) {
    const theta = Math.acos(1 - ((i + 0.5) / count) * (1 - Math.cos(opening)));
    const phi = i * 2.39996323;
    const normal = v(
      Math.sin(theta) * Math.cos(phi),
      Math.sin(theta) * Math.sin(phi),
      -Math.cos(theta)
    );
    for (let side = 0; side < 2; side++) {
      dummy.position.copy(normal).multiplyScalar(side ? 1.45 : 1.7);
      dummy.quaternion.setFromUnitVectors(
        yAxis,
        normal.clone().multiplyScalar(side ? -1 : 1)
      );
      dummy.updateMatrix();
      heads.setMatrixAt(i * 2 + side, dummy.matrix);
      tails.setMatrixAt(i * 2 + side, dummy.matrix);
    }
    directions.push(normal);
  }
  // The cutaway rim is made from the same molecules, not an opaque disk.
  const rimCount = compact ? 100 : 160;
  const rimHeads = new THREE.InstancedMesh(
    headGeometry,
    heads.material,
    rimCount * 2
  );
  const rimTails = new THREE.InstancedMesh(
    tailGeometry,
    tails.material,
    rimCount * 2
  );
  for (let i = 0; i < rimCount; i++) {
    const phi = (i / rimCount) * Math.PI * 2;
    const normal = v(
      Math.sin(opening) * Math.cos(phi),
      Math.sin(opening) * Math.sin(phi),
      -Math.cos(opening)
    );
    for (let side = 0; side < 2; side++) {
      dummy.position.copy(normal).multiplyScalar(side ? 1.45 : 1.7);
      dummy.quaternion.setFromUnitVectors(
        yAxis,
        normal.clone().multiplyScalar(side ? -1 : 1)
      );
      dummy.updateMatrix();
      rimHeads.setMatrixAt(i * 2 + side, dummy.matrix);
      rimTails.setMatrixAt(i * 2 + side, dummy.matrix);
    }
  }
  shell.add(rimHeads, rimTails);
  // Dispersed solutes keep the interior visibly aqueous, without RNA in scene 3.
  const solutes = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.021, 1),
    material('#adc9d5', 0.5),
    compact ? 55 : 110
  );
  const solutePositions = [];
  for (let i = 0; i < solutes.count; i++) {
    const p = directions[(i * 5) % count]
      .clone()
      .multiplyScalar(0.3 + (i % 11) / 12);
    solutePositions.push(p);
  }
  shell.add(solutes);
  const freeCount = compact ? 12 : 20;
  const freeHeads = new THREE.InstancedMesh(
    headGeometry,
    material('#c8e5ed'),
    freeCount
  );
  const freeTails = new THREE.InstancedMesh(
    tailGeometry,
    tails.material,
    freeCount
  );
  shell.add(freeHeads, freeTails);
  const destination = new THREE.Vector3();
  const initialOrientation = new THREE.Quaternion();
  const finalOrientation = new THREE.Quaternion();
  function update(time, reduced = false) {
    const t = reduced ? 4 : time;
    // Keep the opening facing the reader as the membrane gently undulates.
    shell.rotation.set(
      0.17 + Math.sin(t * 0.1) * 0.025,
      -0.28 + Math.sin(t * 0.07) * 0.045,
      -0.13
    );
    shell.position.set(-0.08, 0.3, 0);
    solutePositions.forEach((p, i) => {
      dummy.position.set(
        p.x + Math.sin(t * 0.3 + i) * 0.08,
        p.y + Math.cos(t * 0.25 + i) * 0.08,
        p.z
      );
      dummy.quaternion.identity();
      dummy.scale.setScalar(0.7 + (i % 3) * 0.25);
      dummy.updateMatrix();
      solutes.setMatrixAt(i, dummy.matrix);
    });
    solutes.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < freeCount; i++) {
      const phase = (t / 14 + i / freeCount) % 1;
      const phi = i * 2.39996323;
      const n = v(
        Math.sin(opening) * Math.cos(phi),
        Math.sin(opening) * Math.sin(phi),
        -Math.cos(opening)
      );
      destination.copy(n).multiplyScalar(1.7);
      const arrival = smooth(0.12, 0.8, phase);
      dummy.position
        .copy(destination)
        .addScaledVector(n, (1 - arrival) * (0.4 + (i % 3) * 0.15));
      dummy.position.z += (1 - arrival) * 0.28;
      initialOrientation.setFromEuler(
        new THREE.Euler(i * 0.7, t * 0.12 + i, i)
      );
      finalOrientation.setFromUnitVectors(yAxis, n);
      dummy.quaternion
        .copy(initialOrientation)
        .slerp(finalOrientation, arrival);
      dummy.scale.setScalar(
        smooth(0, 0.1, phase) * (1 - smooth(0.88, 1, phase))
      );
      dummy.updateMatrix();
      freeHeads.setMatrixAt(i, dummy.matrix);
      freeTails.setMatrixAt(i, dummy.matrix);
    }
    freeHeads.instanceMatrix.needsUpdate = true;
    freeTails.instanceMatrix.needsUpdate = true;
  }
  update(0, true);
  return { group, update };
}

function nucleotideGeometry(purine, compact) {
  const parts = [];
  const segments = compact ? 6 : 10;
  const atom = (p, radius = 0.026) =>
    parts.push(
      new THREE.SphereGeometry(radius, segments, 6).translate(...p.toArray())
    );
  const ring = (center, radius, count, angle = 0) => {
    const points = Array.from({ length: count }, (_, i) =>
      v(
        center.x + Math.cos(angle + (i / count) * Math.PI * 2) * radius,
        center.y + Math.sin(angle + (i / count) * Math.PI * 2) * radius,
        center.z
      )
    );
    points.forEach((p, i) => {
      atom(p);
      parts.push(bond(p, points[(i + 1) % count], 0.014));
    });
  };
  ring(v(0, 0, 0), 0.085, 5, 0.2); // Ribose ring.
  ring(v(0.27, 0, 0), 0.115, 6, Math.PI / 6);
  if (purine) ring(v(0.43, 0, 0), 0.085, 5, Math.PI);
  parts.push(bond(v(0.07, 0, 0), v(0.17, 0, 0)));
  parts.push(bond(v(-0.055, -0.055, 0), v(-0.13, -0.11, 0)));
  atom(v(-0.13, -0.11, 0), 0.044); // Phosphate.
  atom(v(-0.17, -0.14, 0.028), 0.022);
  atom(v(-0.14, -0.105, -0.045), 0.022);
  return merge(parts);
}

// A short, illustrative primer-extension cycle. A blue template persists;
// golden nucleotides dock one at a time at the end of its complementary strand.
// Experiments on RNA copying in vesicles: doi:10.1126/science.1241888.
export function createRNAStudy(compact = false) {
  const group = new THREE.Group();
  group.name = 'RNA template and growing complementary strand';
  const molecule = new THREE.Group();
  group.add(molecule);
  const blue = material('#83c6e5');
  const gold = material('#edbc72', 0.999);
  const pairing = new THREE.LineDashedMaterial({
    color: '#d5e4e4',
    transparent: true,
    opacity: 0.5,
    dashSize: 0.025,
    gapSize: 0.025,
  });
  const geometries = [
    nucleotideGeometry(false, compact),
    nucleotideGeometry(true, compact),
  ];
  const count = 14;
  const template = [];
  const copy = [];
  const links = [];
  const pairs = [];
  const targets = [];
  const sourceQuaternion = new THREE.Quaternion();
  const visiblePositions = [];
  for (let i = 0; i < count; i++) {
    // A gently twisted duplex, with the unpaired template continuing above it.
    const theta = i * 0.36 + 0.35;
    const y = (i - (count - 1) / 2) * 0.25;
    const a = v(-Math.cos(theta) * 0.59, y, Math.sin(theta) * 0.59);
    const b = v(Math.cos(theta) * 0.59, y, -Math.sin(theta) * 0.59);
    const left = new THREE.Mesh(geometries[i % 2], blue);
    left.position.copy(a);
    left.rotation.y = theta;
    molecule.add(left);
    template.push(left);
    const right = new THREE.Mesh(geometries[(i + 1) % 2], gold);
    right.position.copy(b);
    right.rotation.y = theta + Math.PI;
    right.rotateX(Math.PI);
    targets.push({ position: b, orientation: right.quaternion.clone() });
    molecule.add(right);
    copy.push(right);
    visiblePositions.push(b.clone());
    if (i > 0) {
      molecule.add(
        new THREE.Mesh(bond(template[i - 1].position, a, 0.026, 8), blue)
      );
      const connection = new THREE.Mesh(
        bond(targets[i - 1].position, b, 0.026, 8),
        gold
      );
      molecule.add(connection);
      links.push(connection);
    }
    const bridge = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        a.clone().multiply(v(0.13, 1, 0.13)),
        b.clone().multiply(v(0.13, 1, 0.13)),
      ]),
      pairing
    );
    bridge.computeLineDistances();
    molecule.add(bridge);
    pairs.push(bridge);
  }
  // A few unbound building blocks create depth around the much larger template.
  const looseMaterial = material('#b2c9d3', 0.5);
  const loose = [];
  for (let i = 0; i < (compact ? 5 : 8); i++) {
    const unit = new THREE.Mesh(geometries[i % 2], looseMaterial);
    unit.scale.setScalar(0.65);
    molecule.add(unit);
    loose.push(unit);
  }
  function update(time, reduced = false) {
    const t = reduced ? 7.2 : time;
    const cycle = t % 20;
    // Begin with a short primer, extend, hold, then fade before replaying.
    const progress = 3 + Math.min(11, Math.max(0, cycle - 1) / 1.2);
    const attached = Math.min(count, Math.floor(progress));
    const docking = progress - attached;
    gold.opacity = (1 - smooth(17.5, 19.5, cycle)) * smooth(0, 0.6, cycle);
    pairing.opacity = gold.opacity * 0.5;
    molecule.rotation.set(0.08, -0.3 + Math.sin(t * 0.08) * 0.07, -0.43);
    molecule.position.set(-0.05, 0.25, 0);
    for (let i = 0; i < count; i++) {
      const target = targets[i];
      const unit = copy[i];
      unit.visible = i <= attached;
      unit.position.copy(target.position);
      unit.quaternion.copy(target.orientation);
      if (i === attached) {
        const approach = smooth(0, 0.85, docking);
        unit.position.x += (1 - approach) * 1.15;
        unit.position.y += (1 - approach) * 0.4;
        unit.position.z += (1 - approach) * 0.7;
        sourceQuaternion.setFromEuler(new THREE.Euler(0.6, -0.8, 0.5));
        unit.quaternion
          .copy(sourceQuaternion)
          .slerp(target.orientation, approach);
      }
      visiblePositions[i].copy(unit.position);
      pairs[i].visible = i < attached;
      if (i > 0) links[i - 1].visible = i < attached;
    }
    loose.forEach((unit, i) => {
      const side = i % 2 ? 1 : -1;
      unit.position.set(
        side * (1.25 + (i % 3) * 0.16) + Math.sin(t * 0.15 + i) * 0.1,
        -1.35 + i * 0.4 + Math.cos(t * 0.12 + i) * 0.12,
        -0.7 - i * 0.15
      );
      unit.rotation.set(i * 0.5 + t * 0.04, i + t * 0.06, i * 1.1);
    });
    return { attached, visiblePositions };
  }
  update(0, true);
  return { group, update };
}
