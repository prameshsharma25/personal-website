import * as THREE from 'three/webgpu';
import { chooseFlatlineCamera, clipFlatlineCamera } from './flatline.mjs';

export function createFlatlinePresentation(scene) {
  const root = new THREE.Group();
  root.name = 'courier-flatline';
  root.visible = false;
  scene.add(root);
  const body = new THREE.Group();
  body.name = 'articulated-courier';
  root.add(body);
  const cube = new THREE.BoxGeometry(1, 1, 1),
    sphere = new THREE.SphereGeometry(1, 12, 8),
    tube = new THREE.CylinderGeometry(1, 1, 1, 8);
  const material = (color, roughness = 0.65, metalness = 0.1) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive: color,
      emissiveIntensity: 0.32,
    });
  const jacket = material(0x498f96),
    armor = material(0x536471, 0.4, 0.55),
    cloth = material(0x283b4a),
    glove = material(0x364448),
    skin = material(0xa87b69),
    helmet = material(0x294a54, 0.3, 0.65);
  const visor = new THREE.MeshBasicMaterial({ color: 0x71e4db }),
    trim = new THREE.MeshBasicMaterial({ color: 0xd7849f });
  const contactSamples = [];
  function mesh(parent, geometry, mat, x, y, z, sx, sy, sz, radius = 0) {
    const m = new THREE.Mesh(geometry, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    if (radius) contactSamples.push({ object: m, radius });
    return m;
  }
  function joint(parent, x, y, z, name) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.name = name;
    parent.add(g);
    return g;
  }
  mesh(body, cube, cloth, 0, 0, 0, 0.43, 0.25, 0.31, 0.18);
  const spine = joint(body, 0, 0.1, 0, 'spine');
  mesh(spine, cube, jacket, 0, 0.27, 0, 0.56, 0.58, 0.35, 0.26);
  mesh(spine, cube, armor, 0, 0.48, 0.02, 0.7, 0.16, 0.42);
  mesh(spine, cube, trim, 0, 0.29, 0.185, 0.46, 0.055, 0.025);
  mesh(spine, cube, armor, 0, 0.18, -0.27, 0.43, 0.48, 0.22, 0.2);
  for (const x of [-0.2, 0.2])
    mesh(spine, cube, cloth, x, 0.26, 0.2, 0.055, 0.55, 0.035);
  const neck = joint(spine, 0, 0.62, 0, 'head');
  mesh(neck, sphere, skin, 0, 0.17, 0, 0.22, 0.27, 0.23, 0.24);
  mesh(neck, sphere, helmet, 0, 0.22, -0.025, 0.255, 0.27, 0.255);
  mesh(neck, cube, visor, 0, 0.22, 0.215, 0.38, 0.11, 0.065);
  mesh(neck, cube, trim, 0.24, 0.31, 0.02, 0.035, 0.05, 0.18);
  const limbs = [];
  for (const side of [-1, 1]) {
    const shoulder = joint(spine, side * 0.36, 0.46, 0, `${side}-shoulder`);
    mesh(shoulder, sphere, armor, 0, 0, 0, 0.145, 0.15, 0.15, 0.14);
    mesh(shoulder, tube, jacket, 0, -0.16, 0, 0.105, 0.32, 0.105);
    const elbow = joint(shoulder, 0, -0.33, 0, `${side}-elbow`);
    mesh(elbow, sphere, armor, 0, 0, 0, 0.11, 0.11, 0.11, 0.11);
    mesh(elbow, tube, jacket, 0, -0.14, 0, 0.09, 0.28, 0.09);
    mesh(elbow, cube, glove, 0, -0.32, 0.025, 0.15, 0.18, 0.18, 0.12);
    const thigh = joint(body, side * 0.15, -0.1, 0, `${side}-hip`);
    mesh(thigh, tube, cloth, 0, -0.2, 0, 0.13, 0.4, 0.13);
    const knee = joint(thigh, 0, -0.4, 0, `${side}-knee`);
    mesh(knee, sphere, armor, 0, 0, 0.04, 0.135, 0.14, 0.15, 0.13);
    mesh(knee, tube, cloth, 0, -0.18, 0, 0.1, 0.36, 0.1);
    mesh(knee, cube, glove, 0, -0.37, 0.075, 0.21, 0.17, 0.34, 0.15);
    limbs.push({ side, shoulder, elbow, thigh, knee });
  }
  const fill = new THREE.PointLight(0x99cbd0, 12, 5, 2);
  root.add(fill);
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 64;
  const ctx = shadowCanvas.getContext('2d'),
    gradient = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(0,0,0,.6)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas),
    shadowGeometry = new THREE.PlaneGeometry(2.8, 2.8);
  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  root.add(shadow);
  const resources = [
    cube,
    sphere,
    tube,
    shadowGeometry,
    jacket,
    armor,
    cloth,
    glove,
    skin,
    helmet,
    visor,
    trim,
    shadowMaterial,
    shadowTexture,
  ].map((resource) => resource.uuid);
  let context = null,
    draws = 0,
    firstCamera = null,
    rollSide = 1;
  const bound = new THREE.Vector3(),
    desired = new THREE.Vector3(),
    look = new THREE.Vector3(),
    cameraOffset = new THREE.Vector3();
  const clamp = THREE.MathUtils.clamp,
    lerp = THREE.MathUtils.lerp;
  function start(options, camera) {
    context = options;
    root.visible = true;
    body.visible = true;
    draws = 0;
    // Prefer the side with room to lie down; do not roll through a nearby wall.
    rollSide = 1;
    const side = {
      x: Math.cos(options.heading),
      z: -Math.sin(options.heading),
    };
    if (
      options.blocked?.(options.x - side.x, options.z - side.z, options.floor)
    )
      rollSide = -1;
    pose(0, 0);
    const target = {
      x: options.x,
      y: Math.max(options.floor + 0.85, body.position.y - 0.05),
      z: options.z,
    };
    const selected = chooseFlatlineCamera(
      target,
      options.heading,
      options.cameraBoxes || options.boxes,
      options.compact
    );
    firstCamera = new THREE.Vector3(
      selected.position.x,
      selected.position.y,
      selected.position.z
    );
    cameraOffset
      .copy(firstCamera)
      .sub(new THREE.Vector3(target.x, target.y, target.z));
    camera.position.copy(firstCamera);
    camera.lookAt(target.x, target.y, target.z);
  }
  function pose(progress, worldTime) {
    if (!context) return;
    const p = clamp(progress, 0, 1),
      fold = Math.sin(p * Math.PI);
    const drift = Math.min(0.75, worldTime * Math.min(2, context.speed * 0.16));
    const dx = -Math.sin(context.heading) * drift,
      dz = -Math.cos(context.heading) * drift;
    const move = !context.blocked?.(
      context.x + dx,
      context.z + dz,
      context.floor
    );
    const fallingFeet = Math.max(
      context.floor,
      (context.startFeet ?? context.floor) - 12.75 * worldTime * worldTime
    );
    body.position.set(
      context.x + (move ? dx : 0),
      fallingFeet + lerp(0.98, 0.35, p),
      context.z + (move ? dz : 0)
    );
    body.rotation.set(
      -0.12 * fold,
      context.heading,
      rollSide * lerp(0, 1.48, p),
      'YXZ'
    );
    spine.rotation.x = -0.38 * fold + 0.08 * p;
    neck.rotation.x = 0.14 * p;
    neck.rotation.z = -rollSide * 0.17 * p;
    for (const l of limbs) {
      l.shoulder.rotation.x = -0.35 * fold + (0.15 + l.side * 0.1) * p;
      l.shoulder.rotation.z =
        l.side * (0.12 + 0.2 * fold) + rollSide * 0.65 * p;
      l.elbow.rotation.x = -(0.1 + 1.1 * p + (l.side < 0 ? 0.25 : 0) * fold);
      l.thigh.rotation.x = -0.65 * fold - (l.side < 0 ? 0.35 : 0.7) * p;
      l.thigh.rotation.z = l.side * 0.12 * p;
      l.knee.rotation.x = 0.9 * fold + (l.side < 0 ? 0.55 : 1.0) * p;
    }
    body.updateMatrixWorld(true);
    let lowest = Infinity;
    for (const sample of contactSamples) {
      sample.object.getWorldPosition(bound);
      lowest = Math.min(lowest, bound.y - sample.radius);
    }
    if (lowest < context.floor + 0.025)
      body.position.y += context.floor + 0.025 - lowest;
    body.updateMatrixWorld(true);
    fill.position.set(
      body.position.x,
      body.position.y + 1.7,
      body.position.z + 1
    );
    shadow.position.set(
      body.position.x,
      context.floor + 0.018,
      body.position.z
    );
    shadow.material.opacity = clamp(
      1 - (fallingFeet - context.floor) / 4,
      0,
      1
    );
  }
  function update(frame, camera) {
    if (!context) return;
    pose(frame.collapse, frame.worldTime);
    const t = frame.cameraProgress;
    look.set(
      body.position.x,
      Math.max(context.floor + lerp(0.85, 0.55, t), body.position.y - 0.05),
      body.position.z
    );
    const turn = frame.reducedMotion ? 0 : 0.12 * t;
    desired.set(
      look.x +
        cameraOffset.x * Math.cos(turn) +
        cameraOffset.z * Math.sin(turn),
      look.y + cameraOffset.y + t * 0.45,
      look.z + cameraOffset.z * Math.cos(turn) - cameraOffset.x * Math.sin(turn)
    );
    if (frame.reducedMotion) desired.copy(firstCamera);
    const safe = clipFlatlineCamera(look, desired, context.boxes);
    camera.position.set(safe.x, safe.y, safe.z);
    camera.lookAt(look);
    draws++;
  }
  return {
    root,
    start,
    update,
    reset() {
      root.visible = false;
      context = null;
      draws = 0;
    },
    diagnostics: () => ({
      visible: root.visible,
      frames: draws,
      resources,
      body: {
        x: body.position.x,
        y: body.position.y,
        z: body.position.z,
        roll: body.rotation.z,
      },
      articulatedJoints: limbs.length * 4 + 2,
    }),
    dispose() {
      root.removeFromParent();
      for (const g of [cube, sphere, tube, shadowGeometry]) g.dispose();
      for (const m of [
        jacket,
        armor,
        cloth,
        glove,
        skin,
        helmet,
        visor,
        trim,
        shadowMaterial,
      ])
        m.dispose();
      shadowTexture.dispose();
    },
  };
}
