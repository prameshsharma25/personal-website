import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { cellAtlasPreviewPose } from '../lib/cell-atlas/preview-motion';
import CellAtlasLearningCards, {
  cellAtlasSteps,
  type CellAtlasCalloutTarget,
  type CellAtlasPreviewStep,
} from './CellAtlasLearningCards';
import styles from '../styles/ProteinCellAtlasPreview.module.css';

type Point3 = [number, number, number];

export default function ProteinCellAtlasPreview() {
  const stageRef = useRef<HTMLDivElement>(null);
  const calloutSvgRef = useRef<SVGSVGElement>(null);
  const calloutLineRef = useRef<SVGLineElement>(null);
  const calloutPointRef = useRef<SVGCircleElement>(null);
  const calloutLabelRef = useRef<HTMLDivElement>(null);
  const [selectedStep, setSelectedStep] =
    useState<CellAtlasPreviewStep>('anatomy');
  const [previewStep, setPreviewStep] = useState<CellAtlasPreviewStep | null>(
    null
  );
  const activeStep = previewStep ?? selectedStep;
  const [unavailable, setUnavailable] = useState(false);
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setEnabled(true);
          observer.disconnect();
        }
      },
      { rootMargin: '150px' }
    );
    if (stageRef.current) observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, []);
  const activeStepRef = useRef(activeStep);
  const renderSceneRef = useRef<(() => void) | null>(null);
  activeStepRef.current = activeStep;
  const callout = cellAtlasSteps[activeStep].callout;

  useEffect(() => {
    renderSceneRef.current?.();
  }, [activeStep]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !enabled) return;
    const compact = matchMedia('(max-width: 700px)').matches;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
    camera.position.set(0, 2.1, 13.2);
    camera.lookAt(0, -0.08, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !compact,
        powerPreference: 'low-power',
      });
    } catch {
      setUnavailable(true);
      return;
    }
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, compact ? 1 : 1.5)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.domElement.className = styles.canvas;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    stage.appendChild(renderer.domElement);

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const sphereGeometry = new THREE.SphereGeometry(
      1,
      compact ? 16 : 24,
      compact ? 12 : 18
    );
    geometries.add(sphereGeometry);

    const material = (
      color: THREE.ColorRepresentation,
      options: THREE.MeshPhysicalMaterialParameters = {}
    ) => {
      const nextMaterial = new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.42,
        metalness: 0,
        clearcoat: 0.28,
        clearcoatRoughness: 0.34,
        ...options,
      });
      materials.add(nextMaterial);
      return nextMaterial;
    };

    const addMesh = (
      parent: THREE.Object3D,
      geometry: THREE.BufferGeometry,
      nextMaterial: THREE.Material
    ) => {
      geometries.add(geometry);
      materials.add(nextMaterial);
      const mesh = new THREE.Mesh(geometry, nextMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    const addSphere = (
      parent: THREE.Object3D,
      position: Point3,
      scale: Point3,
      color: THREE.ColorRepresentation,
      options: THREE.MeshPhysicalMaterialParameters = {}
    ) => {
      const mesh = addMesh(parent, sphereGeometry, material(color, options));
      mesh.position.set(...position);
      mesh.scale.set(...scale);
      return mesh;
    };

    const addTube = (
      parent: THREE.Object3D,
      points: Point3[],
      radius: number,
      color: THREE.ColorRepresentation,
      segments = 36,
      options: THREE.MeshPhysicalMaterialParameters = {}
    ) => {
      const curve = new THREE.CatmullRomCurve3(
        points.map((point) => new THREE.Vector3(...point))
      );
      const geometry = new THREE.TubeGeometry(
        curve,
        segments,
        radius,
        8,
        false
      );
      return addMesh(parent, geometry, material(color, options));
    };

    const addRibbon = (
      parent: THREE.Object3D,
      points: Point3[],
      width: number,
      thickness: number,
      color: THREE.ColorRepresentation
    ) => {
      const curve = new THREE.CatmullRomCurve3(
        points.map((point) => new THREE.Vector3(...point))
      );
      const segments = 42;
      const radialSegments = 10;
      const frames = curve.computeFrenetFrames(segments, false);
      const positions: number[] = [];
      const indices: number[] = [];

      for (let i = 0; i <= segments; i++) {
        const center = curve.getPointAt(i / segments);
        for (let j = 0; j <= radialSegments; j++) {
          const angle = (j / radialSegments) * Math.PI * 2;
          const offset = frames.normals[i]
            .clone()
            .multiplyScalar(Math.cos(angle) * width)
            .add(
              frames.binormals[i]
                .clone()
                .multiplyScalar(Math.sin(angle) * thickness)
            );
          positions.push(
            center.x + offset.x,
            center.y + offset.y,
            center.z + offset.z
          );

          if (i < segments && j < radialSegments) {
            const current = i * (radialSegments + 1) + j;
            const next = current + radialSegments + 1;
            indices.push(
              current,
              next,
              current + 1,
              next,
              next + 1,
              current + 1
            );
          }
        }
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(positions, 3)
      );
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return addMesh(
        parent,
        geometry,
        material(color, { side: THREE.DoubleSide, roughness: 0.3 })
      );
    };

    scene.add(new THREE.HemisphereLight('#fffaf0', '#648e85', 1.65));
    const keyLight = new THREE.DirectionalLight('#fff2dc', 2.7);
    keyLight.position.set(-5, 8, 9);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#b9e2df', 1.25);
    fillLight.position.set(7, 2, 5);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight('#b8a4f0', 34, 18, 2);
    rimLight.position.set(-4, 3, -5);
    scene.add(rimLight);

    const cell = new THREE.Group();
    const initialPose = cellAtlasPreviewPose(activeStepRef.current, 0);
    cell.rotation.set(initialPose.pitch, initialPose.yaw, initialPose.roll);
    scene.add(cell);

    const membraneGeometry = new THREE.SphereGeometry(
      1,
      compact ? 40 : 64,
      compact ? 28 : 40
    );
    const rearMembrane = addMesh(
      cell,
      membraneGeometry,
      material('#64b8a5', {
        transparent: true,
        opacity: 0.17,
        depthWrite: false,
        side: THREE.BackSide,
        roughness: 0.5,
      })
    );
    rearMembrane.scale.set(4.05, 2.72, 3.18);
    const frontMembrane = addMesh(
      cell,
      membraneGeometry,
      material('#8ad5bd', {
        transparent: true,
        opacity: 0.035,
        depthWrite: false,
        side: THREE.FrontSide,
        roughness: 0.4,
      })
    );
    frontMembrane.scale.copy(rearMembrane.scale);

    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const x = 3.08 * Math.cos(angle);
      const y = 1.48 * Math.sin(angle);
      const z =
        3.18 *
        Math.sqrt(
          Math.max(0.05, 1 - (x * x) / 4.05 ** 2 - (y * y) / 2.72 ** 2)
        );
      const normal = new THREE.Vector3(
        x / 4.05 ** 2,
        y / 2.72 ** 2,
        z / 3.18 ** 2
      ).normalize();
      const channel = addMesh(
        cell,
        new THREE.CylinderGeometry(0.075, 0.09, 0.32, 12),
        material('#4b9e9b', { roughness: 0.25 })
      );
      channel.position.set(x, y, z);
      channel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    }

    const nucleus = new THREE.Group();
    nucleus.position.set(-0.25, 0.42, 0.42);
    cell.add(nucleus);
    addSphere(nucleus, [0, 0, 0], [1.32, 1.1, 1.04], '#9674d1', {
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      roughness: 0.24,
    });
    addSphere(nucleus, [0, 0, 0.04], [1.21, 1.0, 0.95], '#c4a8f0', {
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.BackSide,
    });

    for (let i = 0; i < 18; i++) {
      const phi = Math.acos(-1 + (2 * (i + 0.5)) / 18);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const x = 1.32 * Math.sin(phi) * Math.cos(theta);
      const y = 1.1 * Math.cos(phi);
      const z = 1.04 * Math.sin(phi) * Math.sin(theta);
      if (z < 0.25) continue;
      const normal = new THREE.Vector3(
        x / 1.32 ** 2,
        y / 1.1 ** 2,
        z / 1.04 ** 2
      ).normalize();
      const pore = addMesh(
        nucleus,
        new THREE.TorusGeometry(0.05, 0.011, 6, 14),
        material('#eadbff', { roughness: 0.28 })
      );
      pore.position.set(x, y, z);
      pore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    }

    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      addTube(
        nucleus,
        [
          [-0.58, 0.34 * Math.sin(angle), 0.24 * Math.cos(angle)],
          [-0.3, 0.45 * Math.sin(angle + 0.8), 0.46 * Math.cos(angle + 0.8)],
          [0.12, 0.34 * Math.sin(angle + 1.5), 0.55 * Math.cos(angle + 1.5)],
          [0.52, 0.38 * Math.sin(angle + 2.1), 0.28 * Math.cos(angle + 2.1)],
        ],
        0.018,
        i % 2 ? '#e8d2ff' : '#a38adb',
        20
      );
    }

    addSphere(nucleus, [0.28, -0.13, 0.72], [0.4, 0.35, 0.34], '#7653b1', {
      roughness: 0.22,
      clearcoat: 1,
    });
    addSphere(nucleus, [0.2, -0.04, 0.84], [0.2, 0.18, 0.12], '#b99be6', {
      transparent: true,
      opacity: 0.55,
    });

    const functionalSystem = new THREE.Group();
    cell.add(functionalSystem);

    const roughER = new THREE.Group();
    roughER.position.set(-0.12, -0.58, 0.82);
    functionalSystem.add(roughER);
    const roughPaths: Point3[][] = [
      [
        [-1.52, 0.22, -0.05],
        [-1.18, 0.48, 0.04],
        [-0.58, 0.52, 0.08],
        [0.08, 0.34, 0.12],
        [0.72, 0.02, 0.11],
        [1.2, -0.18, 0.05],
      ],
      [
        [-1.44, -0.18, 0.08],
        [-1.02, 0.12, 0.18],
        [-0.4, 0.12, 0.21],
        [0.24, -0.12, 0.23],
        [0.82, -0.42, 0.15],
        [1.22, -0.58, 0.07],
      ],
      [
        [-1.1, -0.62, 0.12],
        [-0.62, -0.42, 0.2],
        [-0.08, -0.46, 0.25],
        [0.48, -0.68, 0.21],
        [0.9, -0.9, 0.09],
      ],
      [
        [-0.6, -0.92, 0.04],
        [-0.22, -0.78, 0.14],
        [0.24, -0.82, 0.2],
        [0.65, -0.98, 0.12],
      ],
    ];

    roughPaths.forEach((path, pathIndex) => {
      addRibbon(
        roughER,
        path,
        0.115 - pathIndex * 0.01,
        0.026,
        pathIndex % 2 ? '#e99446' : '#f2ad58'
      );
      const curve = new THREE.CatmullRomCurve3(
        path.map((point) => new THREE.Vector3(...point))
      );
      for (let i = 0; i < 9; i++) {
        const point = curve.getPointAt((i + 0.35) / 9.7);
        addSphere(
          roughER,
          [point.x, point.y + 0.12, point.z + 0.06],
          [0.032, 0.027, 0.028],
          '#d5ac5b',
          { roughness: 0.3 }
        );
        addSphere(
          roughER,
          [point.x + 0.024, point.y + 0.15, point.z + 0.07],
          [0.021, 0.018, 0.019],
          '#f5dc9b'
        );
      }
    });

    const smoothER = new THREE.Group();
    smoothER.position.set(1.5, -0.38, 0.12);
    functionalSystem.add(smoothER);
    const smoothPaths: Point3[][] = [
      [
        [-0.84, -0.26, 0.02],
        [-0.55, 0.08, 0.11],
        [-0.12, 0.23, 0.17],
        [0.34, 0.12, 0.14],
        [0.82, -0.18, 0.02],
      ],
      [
        [-0.52, 0.4, -0.14],
        [-0.16, 0.63, -0.08],
        [0.24, 0.55, 0.02],
        [0.62, 0.28, 0.08],
      ],
      [
        [-0.44, -0.52, 0.1],
        [-0.08, -0.28, 0.2],
        [0.32, -0.34, 0.16],
        [0.72, -0.58, 0.04],
      ],
      [
        [-0.9, 0.02, -0.22],
        [-0.98, 0.3, -0.18],
        [-0.66, 0.55, -0.11],
        [-0.3, 0.56, -0.05],
      ],
    ];
    smoothPaths.forEach((path, index) =>
      addTube(smoothER, path, 0.047, index % 2 ? '#55adbb' : '#72c7c2', 32, {
        roughness: 0.28,
        clearcoat: 0.9,
      })
    );

    const golgi = new THREE.Group();
    golgi.position.set(-2.34, -0.48, 0.58);
    functionalSystem.add(golgi);
    for (let layer = 0; layer < 5; layer++) {
      const y = (layer - 2) * 0.14;
      const z = (layer - 2) * 0.055;
      addRibbon(
        golgi,
        [
          [-0.72, y - 0.08, z],
          [-0.54, y + 0.12, z],
          [-0.2, y + 0.2, z],
          [0.18, y + 0.16, z],
          [0.52, y + 0.02, z],
          [0.7, y - 0.16, z],
        ],
        0.088,
        0.035,
        layer % 2 ? '#dfb94f' : '#efd16a'
      );
    }

    for (let i = 0; i < 13; i++) {
      const side = i % 2 ? 1 : -1;
      const y = -0.34 + Math.floor(i / 2) * 0.1;
      addSphere(
        golgi,
        [side * (0.72 + (i % 3) * 0.045), y, 0.08 + (i % 4) * 0.035],
        [0.045, 0.045, 0.045],
        i % 2 ? '#f4d778' : '#e8bd60'
      );
    }

    // Open the front of each mitochondrion so its inner membrane is visible.
    const mitochondrionShell = new THREE.SphereGeometry(
      1,
      compact ? 24 : 32,
      20,
      Math.PI,
      Math.PI
    );
    const createMitochondrion = (
      position: Point3,
      rotation: number,
      scale: number
    ) => {
      const mitochondrion = new THREE.Group();
      mitochondrion.position.set(...position);
      mitochondrion.rotation.z = rotation;
      mitochondrion.scale.setScalar(scale);
      functionalSystem.add(mitochondrion);
      const shell = addMesh(
        mitochondrion,
        mitochondrionShell,
        material('#b75d43', {
          side: THREE.DoubleSide,
          roughness: 0.48,
        })
      );
      shell.scale.set(0.92, 0.48, 0.4);
      const matrix = addMesh(
        mitochondrion,
        mitochondrionShell,
        material('#efaa6b', {
          side: THREE.DoubleSide,
          roughness: 0.48,
        })
      );
      matrix.scale.set(0.84, 0.4, 0.33);
      matrix.position.z = 0.025;
      const rim = new THREE.CatmullRomCurve3(
        Array.from({ length: 48 }, (_, index) => {
          const angle = (index / 48) * Math.PI * 2;
          return new THREE.Vector3(
            0.9 * Math.cos(angle),
            0.46 * Math.sin(angle),
            0
          );
        }),
        true
      );
      addMesh(
        mitochondrion,
        new THREE.TubeGeometry(rim, 48, 0.025, 6, true),
        material('#cb7751', { roughness: 0.45 })
      );

      for (let i = 0; i < 6; i++) {
        const x = -0.56 + i * 0.22;
        addTube(
          mitochondrion,
          [
            [x - 0.07, -0.19, 0.22],
            [x - 0.12, -0.06, 0.25],
            [x, 0.04, 0.26],
            [x + 0.1, 0.14, 0.23],
            [x + 0.1, 0.2, 0.18],
          ],
          0.025,
          i % 2 ? '#ffe4b4' : '#ffd18e',
          18
        );
      }

      addTube(
        mitochondrion,
        [
          [-0.36, 0.05, 0.08],
          [-0.15, 0.18, 0.12],
          [0.12, 0.1, 0.13],
          [0.31, -0.08, 0.08],
        ],
        0.018,
        '#a64f58',
        20
      );
    };
    createMitochondrion([-2.1, -1.08, 1.05], -0.3, 0.92);
    createMitochondrion([1.96, -1.02, 0.95], 0.52, 0.84);

    const lysosome = new THREE.Group();
    lysosome.position.set(-2.92, 0.36, 0.7);
    cell.add(lysosome);
    addSphere(lysosome, [0, 0, 0], [0.34, 0.34, 0.34], '#d56db1', {
      roughness: 0.2,
    });
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2;
      addSphere(
        lysosome,
        [Math.cos(angle) * 0.16, Math.sin(angle) * 0.15, 0.12],
        [0.035, 0.035, 0.035],
        '#ffd3eb'
      );
    }

    const peroxisome = new THREE.Group();
    peroxisome.position.set(2.82, -0.6, -0.58);
    cell.add(peroxisome);
    addSphere(peroxisome, [0, 0, 0], [0.3, 0.29, 0.29], '#9dbf66');
    addSphere(peroxisome, [0.04, 0.02, 0.16], [0.14, 0.13, 0.12], '#e2edac', {
      roughness: 0.36,
    });

    const cytoskeleton = new THREE.Group();
    cell.add(cytoskeleton);
    const filamentPaths: Point3[][] = [
      [
        [-3.25, 0.48, 0.16],
        [-2.15, 0.82, 0.34],
        [-0.96, 0.75, 0.52],
        [0.42, 0.94, 0.36],
        [1.68, 0.76, 0.02],
        [3.22, 0.36, -0.36],
      ],
      [
        [-3.2, -0.45, 0.28],
        [-2.1, -0.14, 0.54],
        [-0.8, -0.3, 0.42],
        [0.52, -0.12, 0.18],
        [1.84, -0.42, -0.18],
        [3.2, -0.78, -0.38],
      ],
      [
        [-2.8, 1.46, -0.4],
        [-1.68, 1.3, -0.52],
        [-0.45, 1.5, -0.28],
        [0.72, 1.35, 0.08],
        [2.1, 1.28, 0.28],
      ],
      [
        [-2.65, -1.55, -0.3],
        [-1.52, -1.36, -0.52],
        [-0.35, -1.52, -0.36],
        [0.9, -1.32, -0.08],
        [2.5, -1.48, 0.14],
      ],
    ];
    filamentPaths.forEach((path, index) =>
      addTube(
        cytoskeleton,
        path,
        index < 2 ? 0.024 : 0.015,
        index % 2 ? '#73aeca' : '#c294d3',
        52,
        { roughness: 0.36 }
      )
    );

    const centrosome = new THREE.Group();
    centrosome.position.set(2.76, 0.52, -0.5);
    cell.add(centrosome);
    const centrioleMaterial = material('#d6ae48', { roughness: 0.3 });
    const centrioleGeometry = new THREE.CylinderGeometry(0.018, 0.018, 0.5, 7);
    geometries.add(centrioleGeometry);
    for (let pair = 0; pair < 2; pair++) {
      const centriole = new THREE.Group();
      centriole.position.set(
        pair === 0 ? -0.13 : 0.13,
        pair === 0 ? 0 : 0.08,
        0
      );
      centriole.rotation.set(pair === 0 ? 0.25 : Math.PI / 2, 0.2, pair * 0.5);
      centrosome.add(centriole);
      for (let i = 0; i < 9; i++) {
        const angle = (i / 9) * Math.PI * 2;
        for (let member = 0; member < 3; member++) {
          const rod = addMesh(centriole, centrioleGeometry, centrioleMaterial);
          const radius = 0.1 + member * 0.025;
          rod.position.set(
            Math.cos(angle) * radius,
            (member - 1) * 0.012,
            Math.sin(angle) * radius
          );
        }
      }
    }

    const freeRibosomePositions: Point3[] = [
      [-3.1, 0.1, 0.25],
      [-2.8, 1.28, 0.42],
      [-2.75, -1.52, 0.3],
      [-1.62, 1.9, -0.2],
      [-1.28, -1.86, -0.35],
      [-0.86, 1.84, 0.66],
      [0.56, 1.92, -0.25],
      [1.1, 1.7, 0.45],
      [2.12, 1.58, -0.25],
      [3.12, 0.12, 0.4],
      [2.38, -1.68, -0.35],
      [1.02, -1.95, -0.4],
      [0.24, -1.92, 0.72],
      [-2.45, 0.8, -0.48],
      [2.92, 1.05, 0.08],
      [-3.22, -0.82, -0.1],
    ];
    freeRibosomePositions.forEach((position, index) => {
      addSphere(
        cell,
        position,
        [0.034, 0.029, 0.03],
        index % 2 ? '#f1d38b' : '#d6b15f'
      );
      addSphere(
        cell,
        [position[0] + 0.026, position[1] + 0.025, position[2] + 0.012],
        [0.022, 0.02, 0.02],
        '#fff0c4'
      );
    });

    [
      [-1.64, 0.7, 1.02, 0.09],
      [-1.44, -1.64, 0.96, 0.08],
      [-2.7, -0.04, -0.48, 0.075],
      [1.12, 0.32, 1.38, 0.085],
      [0.82, -1.78, 0.84, 0.08],
      [2.85, 0.28, -0.15, 0.075],
      [0.18, 1.56, 0.82, 0.07],
      [-0.9, -1.86, -0.22, 0.075],
      [1.9, 1.24, 0.3, 0.065],
      [-2.0, 0.6, -0.65, 0.07],
    ].forEach(([x, y, z, radius], index) =>
      addSphere(
        cell,
        [x, y, z],
        [radius, radius, radius],
        index % 2 ? '#77c9c5' : '#e6b968'
      )
    );

    // Small transport vesicles give the interior motion without spinning the cell.
    const transportPaths = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.08, -0.86, 1.08),
        new THREE.Vector3(-1.34, -0.5, 1.34),
        new THREE.Vector3(-1.66, -0.2, 1.18),
        new THREE.Vector3(-1.96, -0.25, 0.94),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-2.92, -0.38, 0.82),
        new THREE.Vector3(-3.16, 0.05, 1.02),
        new THREE.Vector3(-3.28, 0.58, 1.15),
        new THREE.Vector3(-3.45, 0.9, 1.3),
      ]),
    ];
    const transportVesicles = transportPaths.flatMap((path, pathIndex) =>
      [0, 0.5].map((phase) => ({
        path,
        phase,
        mesh: addSphere(
          cell,
          [0, 0, 0],
          [0.06, 0.06, 0.06],
          pathIndex ? '#e8bd60' : '#e99446',
          { roughness: 0.4 }
        ),
      }))
    );

    const collectMaterials = (root: THREE.Object3D) => {
      const collected = new Set<THREE.MeshPhysicalMaterial>();
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const attachedMaterials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const attachedMaterial of attachedMaterials) {
          if (attachedMaterial instanceof THREE.MeshPhysicalMaterial)
            collected.add(attachedMaterial);
        }
      });
      return collected;
    };
    const nucleusMaterials = collectMaterials(nucleus);
    const functionalMaterials = collectMaterials(functionalSystem);
    const membraneMaterials = [
      rearMembrane.material,
      frontMembrane.material,
    ] as THREE.MeshPhysicalMaterial[];
    let renderedStep: CellAtlasPreviewStep | null = null;

    const motionPreference = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    );
    let reducedMotion = motionPreference.matches;
    let visible = false;
    let tabVisible = !document.hidden;
    let elapsed = 0;
    let previousElapsed = 0;
    let previousFrameTime: number | null = null;
    let frame: number | null = null;
    let frameCount = 0;
    const frameInterval = 1000 / (compact ? 24 : 30);
    const getCalloutPosition = (target: CellAtlasCalloutTarget) => {
      const position = new THREE.Vector3();
      if (target === 'nucleus')
        return nucleus.localToWorld(position.set(-0.32, 0.28, 0.94));
      if (target === 'golgi')
        return golgi.localToWorld(position.set(-0.15, 0.14, 0.17));
      return cell.localToWorld(position.set(3.45, 0.9, 1.3));
    };
    const updateCallout = (target: CellAtlasCalloutTarget) => {
      const svg = calloutSvgRef.current;
      const line = calloutLineRef.current;
      const point = calloutPointRef.current;
      const label = calloutLabelRef.current;
      if (!svg || !line || !point || !label) return;

      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (!width || !height) return;
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

      const projected = getCalloutPosition(target).project(camera);
      const targetX = THREE.MathUtils.clamp(
        ((projected.x + 1) / 2) * width,
        0,
        width
      );
      const targetY = THREE.MathUtils.clamp(
        ((1 - projected.y) / 2) * height,
        0,
        height
      );
      const stageBounds = stage.getBoundingClientRect();
      const labelBounds = label.getBoundingClientRect();
      const left = labelBounds.left - stageBounds.left;
      const right = labelBounds.right - stageBounds.left;
      const top = labelBounds.top - stageBounds.top;
      const bottom = labelBounds.bottom - stageBounds.top;
      const sourceX = THREE.MathUtils.clamp(targetX, left, right);
      let sourceY = THREE.MathUtils.clamp(targetY, top, bottom);

      if (
        targetX >= left &&
        targetX <= right &&
        targetY >= top &&
        targetY <= bottom
      ) {
        sourceY = bottom;
      }

      line.setAttribute('x1', `${sourceX}`);
      line.setAttribute('y1', `${sourceY}`);
      line.setAttribute('x2', `${targetX}`);
      line.setAttribute('y2', `${targetY}`);
      point.setAttribute('cx', `${targetX}`);
      point.setAttribute('cy', `${targetY}`);
    };
    const renderFrame = () => {
      const delta = Math.min(Math.max(elapsed - previousElapsed, 0), 0.1);
      previousElapsed = elapsed;
      const step = activeStepRef.current;

      if (renderedStep !== step) {
        for (const nextMaterial of nucleusMaterials) {
          nextMaterial.emissive.set(step === 'anatomy' ? '#b69ae8' : '#000000');
          nextMaterial.emissiveIntensity = step === 'anatomy' ? 0.12 : 0;
        }
        for (const nextMaterial of functionalMaterials) {
          nextMaterial.emissive.set(
            step === 'function' ? '#d5b666' : '#000000'
          );
          nextMaterial.emissiveIntensity = step === 'function' ? 0.1 : 0;
        }
        for (const nextMaterial of membraneMaterials) {
          nextMaterial.emissive.set(
            step === 'navigation' ? '#55a88f' : '#000000'
          );
          nextMaterial.emissiveIntensity = step === 'navigation' ? 0.12 : 0;
        }
        stage.dataset.previewStep = step;
        renderedStep = step;
      }

      const pose = cellAtlasPreviewPose(step, elapsed, reducedMotion);

      if (reducedMotion) {
        cell.rotation.set(pose.pitch, pose.yaw, pose.roll);
      } else {
        cell.rotation.y = THREE.MathUtils.damp(
          cell.rotation.y,
          pose.yaw,
          3,
          delta
        );
        cell.rotation.x = THREE.MathUtils.damp(
          cell.rotation.x,
          pose.pitch,
          3,
          delta
        );
      }
      for (const { mesh, path, phase } of transportVesicles) {
        const progress = ((reducedMotion ? 0 : elapsed) / 16 + phase) % 1;
        mesh.position.copy(path.getPointAt(progress));
        const taper = Math.min(progress / 0.12, (1 - progress) / 0.12, 1);
        mesh.scale.setScalar(0.06 * Math.max(taper, 0));
      }
      cell.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      updateCallout(cellAtlasSteps[step].callout.target);
      renderer.render(scene, camera);
      stage.dataset.renderCount = String(++frameCount);
      stage.dataset.viewYaw = cell.rotation.y.toFixed(4);
    };
    renderSceneRef.current = renderFrame;

    const animate = (now: number) => {
      frame = null;
      const sinceLastFrame =
        previousFrameTime === null ? frameInterval : now - previousFrameTime;
      if (sinceLastFrame >= frameInterval) {
        elapsed += Math.min(sinceLastFrame, 100) / 1000;
        previousFrameTime = now;
        renderFrame();
      }
      if (!reducedMotion && visible && tabVisible)
        frame = requestAnimationFrame(animate);
    };
    const stopAnimation = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      previousFrameTime = null;
    };
    const startAnimation = () => {
      if (reducedMotion || !visible || !tabVisible || frame !== null) return;
      previousFrameTime = null;
      frame = requestAnimationFrame(animate);
    };
    const onMotionPreferenceChange = () => {
      reducedMotion = motionPreference.matches;
      if (reducedMotion) {
        stopAnimation();
        renderFrame();
      } else {
        startAnimation();
      }
    };
    const onVisibilityChange = () => {
      tabVisible = !document.hidden;
      if (tabVisible) {
        renderFrame();
        startAnimation();
      } else {
        stopAnimation();
      }
    };
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries[entries.length - 1]?.isIntersecting ?? false;
        if (visible) {
          renderFrame();
          startAnimation();
        } else {
          stopAnimation();
        }
      },
      { threshold: 0.1 }
    );
    intersectionObserver.observe(stage);
    motionPreference.addEventListener('change', onMotionPreferenceChange);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const resize = () => {
      const width = Math.max(stage.clientWidth, 1);
      const height = Math.max(stage.clientHeight, 1);
      camera.aspect = width / height;
      // Fit the broad, front-facing cell without clipping it on narrow screens.
      const distance = Math.max(
        13.2,
        4.5 / (Math.tan(THREE.MathUtils.degToRad(17)) * camera.aspect * 0.82)
      );
      camera.position.set(0, distance * 0.16, distance);
      camera.lookAt(0, -0.08, 0);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderFrame();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    resize();

    return () => {
      renderSceneRef.current = null;
      stopAnimation();
      intersectionObserver.disconnect();
      motionPreference.removeEventListener('change', onMotionPreferenceChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver.disconnect();
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((nextMaterial) => nextMaterial.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [enabled]);

  return (
    <figure
      className={styles.preview}
      aria-label={
        unavailable
          ? 'Animal cell guide'
          : 'Interactive 3D model of an animal cell'
      }
    >
      <div
        className={styles.cellStage}
        ref={stageRef}
        data-testid="cell-atlas-3d-stage"
        aria-hidden="true"
      />
      {unavailable && (
        <div
          className={`${styles.cellStage} ${styles.unavailable}`}
          role="status"
        >
          <p>
            The 3D preview needs WebGL. You can still explore the cell guide
            below.
          </p>
        </div>
      )}
      <div
        className={styles.calloutLayer}
        hidden={unavailable}
        data-step={activeStep}
        data-target={callout.target}
        data-testid="cell-atlas-model-callout"
      >
        <svg
          ref={calloutSvgRef}
          className={styles.calloutSvg}
          aria-hidden="true"
        >
          <line
            ref={calloutLineRef}
            className={styles.calloutLine}
            data-testid="cell-atlas-callout-line"
            data-target={callout.target}
          />
          <circle ref={calloutPointRef} className={styles.calloutPoint} r="4" />
        </svg>
        <div
          ref={calloutLabelRef}
          className={styles.calloutLabel}
          data-step={activeStep}
          data-testid="cell-atlas-callout-text"
        >
          {callout.title}
        </div>
      </div>
      <div className={styles.guideOverlay}>
        <CellAtlasLearningCards
          activeStep={activeStep}
          selectedStep={selectedStep}
          onStepChange={setSelectedStep}
          onStepPreview={setPreviewStep}
        />
      </div>
      <figcaption className={styles.caption}>
        {!unavailable && <span className={styles.liveDot} />}
        Cell Atlas · {unavailable ? 'Cell Guide' : 'Live 3D Model'}
      </figcaption>
    </figure>
  );
}
