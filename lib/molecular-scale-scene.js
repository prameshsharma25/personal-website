import * as THREE from 'three';

// A biconcave red-cell surface and a stylized vascular figure, drawn together
// in one lightweight canvas. The adjacent protein uses deposited PDB coordinates.
export function mountScaleAnatomy(
  mount,
  onReady = () => {},
  onError = () => {}
) {
  const compact = matchMedia('(max-width: 700px)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-3.4, 3.4, 2.2, -2.2, 0.1, 30);
  camera.position.set(0, 0, 12);
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: !compact,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  mount.appendChild(renderer.domElement);
  const events = new AbortController();
  const listen = (target, event, handler) =>
    target.addEventListener(event, handler, { signal: events.signal });
  const materials = new Set(),
    geometries = new Set();
  const surface = (color, opacity = 1) => {
    const material = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.4,
      metalness: 0,
      clearcoat: 0.3,
      transparent: opacity < 1,
      opacity,
      depthWrite: opacity === 1,
      side: THREE.DoubleSide,
    });
    materials.add(material);
    return material;
  };
  const mesh = (parent, geometry, material) => {
    geometries.add(geometry);
    const object = new THREE.Mesh(geometry, material);
    parent.add(object);
    return object;
  };
  const sphere = new THREE.SphereGeometry(
    1,
    compact ? 20 : 32,
    compact ? 16 : 24
  );
  const ellipsoid = (parent, at, scale, material) => {
    const object = mesh(parent, sphere, material);
    object.position.set(...at);
    object.scale.set(...scale);
    return object;
  };
  const tube = (parent, points, radius, material) => {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p))
    );
    mesh(
      parent,
      new THREE.TubeGeometry(curve, compact ? 32 : 48, radius, 6, false),
      material
    );
    return curve;
  };
  scene.add(new THREE.HemisphereLight('#fff8ed', '#3e6581', 2.1));
  const key = new THREE.DirectionalLight('#ffffff', 3.3);
  key.position.set(-4, 7, 8);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#b9e0f0', 1.5);
  fill.position.set(5, -1, 4);
  scene.add(fill);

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
  const cells = new THREE.Group();
  scene.add(cells);
  const cellMaterial = surface('#457fa3');
  const mainCell = mesh(cells, redCell, cellMaterial);
  mainCell.rotation.set(0.53, -0.38, -0.3);
  mainCell.scale.setScalar(0.98);
  const distantCell = mesh(cells, redCell, surface('#9bbccb'));
  distantCell.position.set(0.6, 0.77, -0.7);
  distantCell.scale.setScalar(0.48);
  distantCell.rotation.set(0.95, 0.32, 0.45);
  const thirdCell = mesh(cells, redCell, surface('#6b9cb8'));
  thirdCell.position.set(-0.55, -0.83, -0.35);
  thirdCell.scale.setScalar(0.38);
  thirdCell.rotation.set(0.8, -0.3, -0.48);

  const human = new THREE.Group();
  scene.add(human);
  const tissue = surface('#91b4ca', 0.27);
  const outline = new THREE.Shape();
  outline.moveTo(-0.15, 1.35);
  outline.bezierCurveTo(-0.19, 1.16, -0.44, 1.21, -0.56, 1.02);
  outline.bezierCurveTo(-0.69, 0.72, -0.7, 0.2, -0.8, -0.26);
  outline.bezierCurveTo(-0.87, -0.44, -0.82, -0.59, -0.72, -0.47);
  outline.lineTo(-0.59, 0.06);
  outline.bezierCurveTo(-0.51, 0.39, -0.47, 0.55, -0.43, 0.66);
  outline.bezierCurveTo(-0.43, 0.3, -0.28, 0.13, -0.34, -0.15);
  outline.bezierCurveTo(-0.46, -0.38, -0.37, -0.7, -0.35, -0.93);
  outline.lineTo(-0.31, -1.7);
  outline.bezierCurveTo(-0.4, -1.81, -0.39, -1.89, -0.16, -1.86);
  outline.lineTo(-0.1, -0.93);
  outline.lineTo(0, -0.44);
  outline.lineTo(0.1, -0.93);
  outline.lineTo(0.16, -1.86);
  outline.bezierCurveTo(0.39, -1.89, 0.4, -1.81, 0.31, -1.7);
  outline.lineTo(0.35, -0.93);
  outline.bezierCurveTo(0.37, -0.7, 0.46, -0.38, 0.34, -0.15);
  outline.bezierCurveTo(0.28, 0.13, 0.43, 0.3, 0.43, 0.66);
  outline.bezierCurveTo(0.47, 0.55, 0.51, 0.39, 0.59, 0.06);
  outline.lineTo(0.72, -0.47);
  outline.bezierCurveTo(0.82, -0.59, 0.87, -0.44, 0.8, -0.26);
  outline.bezierCurveTo(0.7, 0.2, 0.69, 0.72, 0.56, 1.02);
  outline.bezierCurveTo(0.44, 1.21, 0.19, 1.16, 0.15, 1.35);
  outline.closePath();
  const body = mesh(
    human,
    new THREE.ExtrudeGeometry(outline, {
      depth: 0.1,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.035,
      bevelThickness: 0.07,
      curveSegments: 16,
    }),
    tissue
  );
  body.position.z = -0.06;
  ellipsoid(human, [0, 1.63, 0], [0.24, 0.29, 0.2], tissue);
  const lung = surface('#729bb6', 0.35);
  ellipsoid(human, [-0.21, 0.74, 0.14], [0.15, 0.28, 0.085], lung);
  ellipsoid(human, [0.21, 0.74, 0.14], [0.15, 0.28, 0.085], lung);
  const heartMaterial = surface('#225d8c');
  const heart = new THREE.Group();
  human.add(heart);
  heart.position.set(0.06, 0.63, 0.3);
  heart.rotation.z = 0.3;
  ellipsoid(heart, [-0.04, 0.025, 0], [0.065, 0.09, 0.04], heartMaterial);
  ellipsoid(heart, [0.04, 0.02, 0], [0.065, 0.08, 0.04], heartMaterial);
  ellipsoid(heart, [0, -0.04, 0], [0.06, 0.1, 0.04], heartMaterial);

  const arteries = surface('#2a6898'),
    veins = surface('#81adc5');
  const routes = [
    [
      [0.03, 0.62, 0.25],
      [0.03, 0.94, 0.25],
      [-0.02, 1.16, 0.25],
      [-0.07, 1.47, 0.2],
      [-0.05, 1.7, 0.17],
    ],
    [
      [0.04, 0.65, 0.24],
      [-0.04, 0.35, 0.26],
      [-0.04, 0.02, 0.25],
      [0, -0.26, 0.23],
    ],
    [
      [-0.03, 1.02, 0.24],
      [-0.35, 1.06, 0.24],
      [-0.5, 0.85, 0.24],
      [-0.57, 0.37, 0.22],
      [-0.7, -0.33, 0.17],
    ],
    [
      [0.02, 1.02, 0.24],
      [0.35, 1.06, 0.24],
      [0.5, 0.85, 0.24],
      [0.57, 0.37, 0.22],
      [0.7, -0.33, 0.17],
    ],
    [
      [0, -0.2, 0.24],
      [-0.21, -0.4, 0.24],
      [-0.25, -0.91, 0.23],
      [-0.21, -1.3, 0.19],
      [-0.22, -1.76, 0.15],
    ],
    [
      [0, -0.2, 0.24],
      [0.21, -0.4, 0.24],
      [0.25, -0.91, 0.23],
      [0.21, -1.3, 0.19],
      [0.22, -1.76, 0.15],
    ],
  ];
  const flowPaths = [];
  routes.forEach((points, index) => {
    const path = tube(human, points, index < 2 ? 0.016 : 0.011, arteries);
    flowPaths.push(path);
    tube(
      human,
      points.map(([x, y, z]) => [x + (index % 2 ? -0.04 : 0.04), y, z - 0.035]),
      0.011,
      veins
    );
    for (const [fraction, direction] of [
      [0.35, -1],
      [0.57, 1],
      [0.76, -1],
    ]) {
      const p = path.getPointAt(fraction);
      const reach = index < 2 ? 0.13 : 0.06;
      tube(
        human,
        [
          [p.x, p.y, p.z],
          [p.x + reach * direction, p.y - 0.04, p.z],
          [p.x + reach * direction * 1.3, p.y - 0.16, p.z - 0.04],
        ],
        0.005,
        veins
      );
    }
  });
  const pulseMaterial = surface('#d5edf7');
  const pulses = flowPaths.map((path, i) => ({
    path,
    phase: i * 0.17,
    mesh: ellipsoid(human, [0, 0, 0], [0.025, 0.025, 0.025], pulseMaterial),
  }));

  let frame = 0,
    elapsed = 0,
    last = null,
    visible = true,
    disposed = false;
  const userRotation = new THREE.Vector2();
  let drag = null;
  mount.style.touchAction = 'pan-y pinch-zoom';
  function render() {
    mainCell.rotation.set(
      0.53 + userRotation.y,
      -0.38 + userRotation.x + Math.sin(elapsed * 0.2) * 0.06,
      -0.3
    );
    distantCell.position.y = 0.77 + Math.sin(elapsed * 0.23) * 0.04;
    thirdCell.position.y = -0.83 + Math.sin(elapsed * 0.2 + 1) * 0.035;
    heart.scale.setScalar(1 + Math.sin(elapsed * 1.8) * 0.045);
    pulses.forEach(({ path, phase, mesh }) =>
      mesh.position.copy(path.getPointAt((elapsed * 0.06 + phase) % 1))
    );
    renderer.render(scene, camera);
    mount.dataset.renderCount = String(
      Number(mount.dataset.renderCount || 0) + 1
    );
  }
  function tick(now) {
    frame = 0;
    if (disposed || !visible || document.hidden) return;
    const delta = last === null ? 50 : now - last;
    if (delta >= 50) {
      elapsed += Math.min(delta, 100) / 1000;
      last = now;
      render();
    }
    if (!reduced.matches) frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = null;
    if (!disposed && visible && !document.hidden) {
      render();
      if (!reduced.matches) frame = requestAnimationFrame(tick);
    }
  }
  const observer = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    sync();
  });
  observer.observe(mount);
  listen(document, 'visibilitychange', sync);
  listen(reduced, 'change', sync);
  listen(renderer.domElement, 'webglcontextlost', (event) => {
    event.preventDefault();
    onError();
  });
  listen(mount, 'pointerdown', (event) => {
    if (
      event.button !== 0 ||
      event.clientX > mount.getBoundingClientRect().left + mount.clientWidth / 2
    )
      return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    mount.setPointerCapture(event.pointerId);
  });
  listen(mount, 'pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    userRotation.x += (event.clientX - drag.x) * 0.012;
    userRotation.y += (event.clientY - drag.y) * 0.012;
    drag.x = event.clientX;
    drag.y = event.clientY;
    render();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    listen(mount, event, () => {
      drag = null;
    });
  listen(mount, 'keydown', (event) => {
    if (
      !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(
        event.key
      )
    )
      return;
    event.preventDefault();
    if (event.key === 'Home') userRotation.set(0, 0);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
      userRotation.x += event.key === 'ArrowLeft' ? -0.18 : 0.18;
    else userRotation.y += event.key === 'ArrowUp' ? -0.18 : 0.18;
    render();
  });
  const resize = new ResizeObserver(() => {
    const width = Math.max(1, mount.clientWidth),
      height = Math.max(1, mount.clientHeight);
    const aspect = width / height;
    const vertical = Math.max(4.3, 5.5 / aspect),
      horizontal = vertical * aspect;
    camera.left = -horizontal / 2;
    camera.right = horizontal / 2;
    camera.top = vertical / 2;
    camera.bottom = -vertical / 2;
    camera.updateProjectionMatrix();
    cells.position.x = -horizontal / 4;
    human.position.x = horizontal / 4;
    renderer.setSize(width, height, false);
    render();
    onReady();
  });
  resize.observe(mount);
  sync();
  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      events.abort();
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
