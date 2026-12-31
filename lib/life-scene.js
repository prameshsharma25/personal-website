import * as THREE from 'three';

// Illustrative reconstructions, not molecular-dynamics simulations.
function random(seed = 31) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const noise = `
  float hash(vec3 p) { p=fract(p*.3183099+vec3(.1,.2,.3)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float noise3(vec3 x) {
    vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float fbm(vec3 p) { return .55*noise3(p)+.27*noise3(p*2.03)+.12*noise3(p*4.07)+.06*noise3(p*8.13); }
`;
function surface(color, opacity = 1) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.36,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.28,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity === 1,
    side: THREE.DoubleSide,
  });
}
function tube(points, radius, material, segments = 70) {
  return new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points),
      segments,
      radius,
      6,
      false
    ),
    material
  );
}
function particleField(count, extent, color, rng, size = 0.04) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rng() - 0.5) * extent;
    positions[i * 3 + 1] = (rng() - 0.5) * extent * 0.7;
    positions[i * 3 + 2] = (rng() - 0.5) * extent * 0.8;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      color: { value: new THREE.Color(color) },
      size: { value: size },
    },
    vertexShader: `uniform float size; varying float depth; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); depth=clamp(8./-p.z,.25,1.); gl_PointSize=clamp(size*450./-p.z,1.,7.); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform vec3 color; varying float depth; void main(){float d=length(gl_PointCoord-.5)*2.; if(d>1.)discard; gl_FragColor=vec4(color,(1.-smoothstep(.1,1.,d))*.6*depth);}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geometry, material);
}
function makeMembrane(compact, color = '#82b7d4', cutaway = true) {
  const geometry = new THREE.SphereGeometry(
    1,
    compact ? 48 : 80,
    compact ? 32 : 56
  );
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      ripple: { value: 1 },
      pinch: { value: 0 },
      alpha: { value: 1 },
      tint: { value: new THREE.Color(color) },
      cutaway: { value: cutaway ? 1 : 0 },
    },
    vertexShader: `uniform float time; uniform float pinch; uniform float ripple; varying vec3 local; varying vec3 norm; varying vec3 eye;
      void main(){vec3 p=position; float deformation=1.+ripple*(.012*sin(p.x*12.+time*.32)*sin(p.y*9.-time*.23)+.008*sin(p.z*15.+time*.18));
      p*=deformation; p.x*=1.+pinch*.7; p.yz*=1.-pinch*.94*exp(-position.x*position.x*10.);
      local=position; norm=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(p,1.);eye=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `${noise}
      uniform float alpha; uniform vec3 tint; uniform float cutaway; varying vec3 local; varying vec3 norm; varying vec3 eye;
      void main(){if(cutaway>.5 && local.z>.5 && local.x>-.18 && local.y>-.25)discard;
      float facing=abs(dot(normalize(norm),normalize(eye)));float rim=pow(1.-facing,2.4);
      float grain=fbm(local*50.);float light=max(0.,dot(normalize(norm),normalize(vec3(-.6,.8,1.))));
      vec3 c=tint*(.55+light*.65)+vec3(.48,.67,.78)*rim;
      gl_FragColor=vec4(c,alpha*(.07+.58*rim+grain*.07));}`,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geometry, material);
}
function makeRNA(offset, color, compact) {
  const group = new THREE.Group();
  const points = [];
  for (let i = 0; i < 85; i++) {
    const a = (i / 84) * Math.PI * 5;
    points.push(
      v(
        Math.sin(a) * (0.5 + 0.13 * Math.cos(a * 2)),
        (i / 84 - 0.5) * 1.45,
        Math.cos(a) * 0.27 + Math.sin(a * 2) * 0.14
      )
    );
  }
  group.add(tube(points, 0.024, surface(color), compact ? 90 : 150));
  const beads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.039, 6, 5),
    surface('#c7d9df'),
    points.length
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < points.length; i++) {
    dummy.position.copy(points[i]);
    dummy.updateMatrix();
    beads.setMatrixAt(i, dummy.matrix);
  }
  group.add(beads);
  const bases = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.018, 0.018, 1, 6),
    surface('#d2ad76'),
    27
  );
  let baseIndex = 0;
  for (let i = 2; i < points.length - 2; i += 3) {
    const p = points[i],
      end = p.clone().multiply(v(0.7, 1, 0.35)),
      direction = end.clone().sub(p);
    dummy.position.copy(p).lerp(end, 0.5);
    dummy.quaternion.setFromUnitVectors(
      v(0, 1, 0),
      direction.clone().normalize()
    );
    dummy.scale.set(1, direction.length(), 1);
    dummy.updateMatrix();
    bases.setMatrixAt(baseIndex++, dummy.matrix);
  }
  bases.count = baseIndex;
  group.add(bases);
  group.rotation.set(0.25, offset, 0.6);
  return group;
}
function makeProtocell(compact, rng) {
  const group = new THREE.Group();
  const membrane = makeMembrane(compact);
  group.add(membrane);
  const rim = new THREE.Mesh(
    new THREE.SphereGeometry(0.976, 40, 28),
    surface('#4a86a8', 0.06)
  );
  group.add(rim);
  // Double layer of amphiphiles along the open edge of the cutaway.
  const n = compact ? 750 : 1500;
  const heads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.014, 8, 6),
    surface('#79a9bf', 0.28),
    n * 2
  );
  const tailPoints = [],
    dummy = new THREE.Object3D();
  let used = 0;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n,
      a = i * 2.39996323;
    const p = v(
      Math.sqrt(1 - y * y) * Math.cos(a),
      y,
      Math.sqrt(1 - y * y) * Math.sin(a)
    );
    if (p.z > 0.5 && p.x > -0.18 && p.y > -0.25) continue;
    for (const r of [1, 0.946]) {
      dummy.position.copy(p).multiplyScalar(r);
      dummy.updateMatrix();
      heads.setMatrixAt(used++, dummy.matrix);
    }
    if (i % 2 === 0)
      tailPoints.push(
        p.clone().multiplyScalar(0.985),
        p.clone().multiplyScalar(0.96)
      );
  }
  heads.count = used;
  group.add(heads);
  const tails = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(tailPoints),
    new THREE.LineBasicMaterial({
      color: '#6a9ebc',
      transparent: true,
      opacity: 0.4,
    })
  );
  group.add(tails);
  const strands = [];
  for (let i = 0; i < 3; i++) {
    const strand = makeRNA(i * 1.8, i === 0 ? '#d7b781' : '#83b3c7', compact);
    strand.scale.setScalar(0.48);
    strand.position.set((i - 1) * 0.36, Math.sin(i * 3) * 0.2, (i - 1) * 0.12);
    group.add(strand);
    strands.push(strand);
  }
  const molecules = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.016, 1),
    surface('#b5c8cb'),
    compact ? 70 : 160
  );
  const centers = [];
  for (let i = 0; i < molecules.count; i++) {
    const p = v(rng() - 0.5, rng() - 0.5, rng() - 0.5)
      .normalize()
      .multiplyScalar(Math.pow(rng(), 1 / 3) * 0.86);
    centers.push(p);
    dummy.position.copy(p);
    dummy.scale.setScalar(0.5 + rng());
    dummy.updateMatrix();
    molecules.setMatrixAt(i, dummy.matrix);
  }
  group.add(molecules);
  return { group, membrane, heads, tails, rim, strands, molecules, centers };
}
function galaxy(compact, rng) {
  const group = new THREE.Group();
  const field = particleField(compact ? 850 : 2200, 20, '#c7e2f5', rng, 0.04);
  group.add(field);
  const count = compact ? 1800 : 4200,
    positions = new Float32Array(count * 3),
    colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = Math.pow(rng(), 0.7) * 3.6,
      arm = ((i % 3) * 2 * Math.PI) / 3,
      a = arm + r * 1.65 + (rng() - 0.5) * 0.95;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = (rng() - 0.5) * 0.15 * (1 + r * 0.2);
    positions[i * 3 + 2] = Math.sin(a) * r;
    const color = new THREE.Color().lerpColors(
      new THREE.Color('#f6d6a1'),
      new THREE.Color('#477cac'),
      r / 3.8
    );
    colors.set([color.r, color.g, color.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const disk = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 0.017,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  disk.rotation.set(0.95, 0, -0.2);
  group.add(disk);
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.ShaderMaterial({
      uniforms: {},
      vertexShader: `varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `${noise} varying vec2 uv0;void main(){vec2 p=(uv0-.5)*8.;float r=length(p);float a=atan(p.y,p.x);float arm=pow(.5+.5*cos(a*3.-r*4.95),5.);float cloud=fbm(vec3(p*3.,.5));float fade=exp(-r*r*.24);float center=exp(-r*r*3.);float strength=(arm*.32+cloud*.13)*fade+center*.95;vec3 color=mix(vec3(.22,.43,.62),vec3(.95,.81,.62),exp(-r*r*.9));gl_FragColor=vec4(color,strength);}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  glow.rotation.x = -Math.PI / 2;
  const cloudGroup = new THREE.Group();
  cloudGroup.rotation.copy(disk.rotation);
  cloudGroup.add(glow);
  group.add(cloudGroup);
  return { group, disk, field, cloudGroup };
}
function earlyEarth(compact) {
  const group = new THREE.Group();
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, compact ? 48 : 80, 48),
    new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: `varying vec3 n; varying vec3 pos; varying vec3 eye; void main(){n=normalize(normalMatrix*normal);pos=position;vec4 p=modelViewMatrix*vec4(position,1.);eye=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
      fragmentShader: `${noise} uniform float time;varying vec3 n;varying vec3 pos;varying vec3 eye;
      void main(){vec3 q=normalize(pos);float land=fbm(q*3.8+2.5);float crust=smoothstep(.53,.58,land);
      vec3 ocean=mix(vec3(.015,.075,.12),vec3(.035,.18,.24),land);vec3 rock=mix(vec3(.16,.12,.09),vec3(.39,.3,.19),fbm(q*24.));
      vec3 c=mix(ocean,rock,crust);float cloud=smoothstep(.57,.7,fbm(q*7.+vec3(time*.012,0,0)));
      c=mix(c,vec3(.72,.79,.8),cloud*.8);float light=dot(normalize(n),normalize(vec3(-1.,.5,1.)));float day=smoothstep(-.2,.55,light);
      float spec=pow(max(0.,dot(reflect(-normalize(vec3(-1.,.5,1.)),normalize(n)),normalize(eye))),60.)*(1.-crust)*.65;
      float rim=pow(1.-max(0.,dot(normalize(n),normalize(eye))),3.);
      gl_FragColor=vec4(c*(.09+day*1.4)+vec3(.35,.6,.75)*rim*day+spec,1.);}`,
    })
  );
  group.add(globe);
  const atmosphere = makeMembrane(compact, '#4d9acb', false);
  atmosphere.scale.setScalar(1.568);
  atmosphere.material.uniforms.ripple.value = 0;
  group.add(atmosphere);
  return { group, globe };
}
function modernCell(compact) {
  const group = new THREE.Group(),
    membrane = makeMembrane(compact, '#80adcf', false);
  group.add(membrane);
  const nucleus = new THREE.Mesh(
    new THREE.SphereGeometry(0.43, 24, 18),
    surface('#577aa7', 0.27)
  );
  group.add(nucleus);
  const chromosomes = new THREE.Group();
  group.add(chromosomes);
  for (let i = 0; i < 4; i++) {
    const material = surface(i % 2 ? '#87b8d7' : '#e0bd8a'),
      chr = new THREE.Group();
    chr.add(
      tube(
        [v(-0.06, -0.15, 0), v(0, 0, 0), v(0.06, 0.15, 0)],
        0.035,
        material,
        12
      )
    );
    chr.add(
      tube(
        [v(0.06, -0.15, 0), v(0, 0, 0), v(-0.06, 0.15, 0)],
        0.035,
        material,
        12
      )
    );
    chr.position.set((i - 1.5) * 0.19, 0.1 * Math.sin(i), 0.1);
    chr.rotation.z = (i - 1.5) * 0.3;
    chromosomes.add(chr);
  }
  const chromatin = new THREE.Group();
  const chromatinMaterial = surface('#7d9eae', 0.75);
  for (let i = 0; i < 5; i++) {
    const points = [];
    for (let j = 0; j < 35; j++) {
      const a = j * 0.32 + i;
      points.push(
        v(Math.sin(a) * 0.3, Math.cos(a * 1.6) * 0.29, Math.sin(a * 0.8) * 0.28)
      );
    }
    chromatin.add(tube(points, 0.008, chromatinMaterial, 55));
  }
  group.add(chromatin);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4,
      organelle = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 12, 10),
        surface('#537f99', 0.5)
      );
    organelle.position.set(
      Math.cos(a) * 0.65,
      Math.sin(a) * 0.62,
      Math.sin(a * 2) * 0.35
    );
    organelle.scale.set(1.6, 0.65, 0.7);
    organelle.rotation.z = a;
    group.add(organelle);
  }
  return { group, membrane, nucleus, chromosomes, chromatin };
}
function makeMitochondrion(compact) {
  const group = new THREE.Group(),
    skin = makeMembrane(compact, '#39769b', true);
  skin.scale.set(1.6, 0.72, 0.7);
  group.add(skin);
  const cristae = surface('#386b94', 0.88);
  for (let i = 0; i < 9; i++) {
    const geometry = new THREE.PlaneGeometry(1, 1, 12, 12),
      position = geometry.attributes.position;
    for (let j = 0; j < position.count; j++) {
      const u = position.getX(j),
        w = position.getY(j);
      position.setXYZ(
        j,
        (i - 4) * 0.27 + Math.cos(w * Math.PI * 1.5) * 0.095,
        u * 0.92,
        w * 0.92 + Math.sin(u * Math.PI) * 0.07
      );
    }
    geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry, cristae));
  }
  return group;
}
function dividingMitochondrion(compact) {
  const group = new THREE.Group(),
    mother = makeMitochondrion(compact);
  const children = [mother.clone(), mother.clone()];
  group.add(mother, ...children);
  children.forEach((child) => {
    child.visible = false;
    child.scale.setScalar(0.65);
  });
  group.userData.fission = { mother, children };
  return group;
}
function makeGolgi() {
  const group = new THREE.Group();
  for (let layer = 0; layer < 6; layer++) {
    const shape = new THREE.Shape();
    shape.moveTo(-1.1, -0.12);
    shape.bezierCurveTo(-0.6, 0.4, 0.6, 0.4, 1.1, -0.12);
    shape.bezierCurveTo(0.7, -0.02, -0.7, -0.02, -1.1, -0.12);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.27,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.07,
      bevelThickness: 0.07,
      curveSegments: 18,
    });
    const sheet = new THREE.Mesh(
      geo,
      surface(layer % 2 ? '#6292b1' : '#3a729a', 0.85)
    );
    sheet.position.set(0, (layer - 2.5) * 0.24, -0.14);
    sheet.rotation.y = (layer - 3) * 0.05;
    group.add(sheet);
  }
  return group;
}
function makeNucleus(compact) {
  const group = new THREE.Group(),
    shell = makeMembrane(compact, '#5e86ab');
  shell.scale.setScalar(1.5);
  group.add(shell);
  const nucleolus = new THREE.Mesh(
    new THREE.SphereGeometry(0.39, 24, 20),
    surface('#36628c')
  );
  const nucleolarPosition = nucleolus.geometry.attributes.position;
  for (let i = 0; i < nucleolarPosition.count; i++) {
    const p = v().fromBufferAttribute(nucleolarPosition, i);
    const r =
      1 + 0.035 * Math.sin(p.x * 65) * Math.sin(p.y * 57) * Math.cos(p.z * 60);
    p.multiplyScalar(r);
    nucleolarPosition.setXYZ(i, p.x, p.y, p.z);
  }
  nucleolus.geometry.computeVertexNormals();
  nucleolus.material.roughness = 0.65;
  nucleolus.position.set(0.28, -0.12, 0.4);
  group.add(nucleolus);
  const material = surface('#7299b9', 0.65);
  for (let i = 0; i < 8; i++) {
    const points = [];
    for (let j = 0; j < 24; j++) {
      const a = j * 0.4 + i;
      points.push(
        v(
          Math.sin(a * 1.13) * (0.7 + Math.sin(a * 0.65 + i) * 0.19),
          Math.cos(a * 1.17) * 0.85,
          Math.sin(a * 0.6) * 0.65
        )
      );
    }
    group.add(tube(points, 0.017, material, 140));
  }
  const pores = new THREE.InstancedMesh(
    new THREE.TorusGeometry(0.064, 0.015, 5, 12),
    surface('#537fa0'),
    44
  );
  const dummy = new THREE.Object3D();
  let count = 0;
  for (let i = 0; i < 44; i++) {
    const y = 1 - (2 * (i + 0.5)) / 44,
      a = i * 2.399963;
    const p = v(
      Math.sqrt(1 - y * y) * Math.cos(a),
      y,
      Math.sqrt(1 - y * y) * Math.sin(a)
    );
    if (p.z > 0.5 && p.x > -0.18 && p.y > -0.25) continue;
    dummy.position.copy(p).multiplyScalar(1.5);
    dummy.quaternion.setFromUnitVectors(v(0, 0, 1), p);
    dummy.updateMatrix();
    pores.setMatrixAt(count++, dummy.matrix);
  }
  pores.count = count;
  group.add(pores);
  return group;
}

/** One renderer per section. Nothing loads from an external service. */
export function mountLifeScene(
  mount,
  mode = 'journey',
  onFailure = () => {},
  onReady = () => {}
) {
  const compact = matchMedia('(max-width: 700px)').matches,
    rng = random();
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: !compact,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  mount.appendChild(renderer.domElement);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
  camera.position.set(0, 0, 8);
  if (mode === 'journey') scene.background = new THREE.Color('#071723');
  if (mode === 'portrait') scene.background = new THREE.Color('#e4edf1');
  scene.add(new THREE.HemisphereLight('#c5e8fb', '#24394d', 1.65));
  const key = new THREE.DirectionalLight('#ecf5fa', 3.1);
  key.position.set(-4, 4, 6);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#6dabc9', 1.9);
  fill.position.set(5, -2, 3);
  scene.add(fill);
  const rim = new THREE.DirectionalLight('#c4dcf0', 2.2);
  rim.position.set(0, 2, -5);
  scene.add(rim);
  const dust = particleField(
    compact ? 120 : 360,
    14,
    mode === 'journey' ? '#7199af' : '#4b7c9f',
    rng,
    0.045
  );
  scene.add(dust);
  let stages = [],
    portraitBounds,
    proto,
    space,
    earth,
    modern = [],
    floaters = [];
  if (mode === 'journey') {
    space = galaxy(compact, rng);
    earth = earlyEarth(compact);
    proto = makeProtocell(compact, rng);
    const cellStage = new THREE.Group();
    proto.group.scale.setScalar(1.78);
    cellStage.add(proto.group);
    const daughters = [];
    for (let i = 0; i < 2; i++) {
      const child = makeProtocell(true, random(i + 5));
      child.group.scale.setScalar(1.12);
      cellStage.add(child.group);
      daughters.push(child);
    }
    proto.daughters = daughters;
    const modernStage = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const cell = modernCell(compact);
      modern.push(cell);
      modernStage.add(cell.group);
    }
    stages = [space.group, earth.group, cellStage, modernStage];
    stages.forEach((g) => scene.add(g));
  } else if (mode === 'portrait') {
    // A contained cell cutaway for the About card, rather than a crop of
    // the full-page landscape. Keep every structure inside the membrane.
    const cell = new THREE.Group();
    const membrane = makeMembrane(compact, '#85abc1', false);
    membrane.material.uniforms.alpha.value = 0.6;
    membrane.scale.set(3.4, 2.45, 1.8);
    cell.add(membrane);
    const nucleus = makeNucleus(compact);
    nucleus.position.set(-0.85, 0.15, 0);
    nucleus.rotation.set(0.1, -0.15, -0.12);
    cell.add(nucleus);
    const mitochondrion = makeMitochondrion(compact);
    mitochondrion.scale.setScalar(0.7);
    mitochondrion.position.set(1.65, -0.75, 0.2);
    mitochondrion.rotation.set(0.5, -0.25, -0.45);
    cell.add(mitochondrion);
    const golgi = makeGolgi();
    golgi.scale.setScalar(0.68);
    golgi.position.set(1.4, 1, -0.2);
    golgi.rotation.set(0.4, -0.35, 0.12);
    cell.add(golgi);
    for (const [x, y, z, radius] of [
      [-2.3, 0.9, 0, 0.14],
      [-1.95, -1.35, 0.2, 0.19],
      [0.2, -1.75, 0.3, 0.14],
      [2.45, 0.2, -0.1, 0.16],
      [0.6, 1.7, -0.1, 0.12],
    ]) {
      const vesicle = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 24, 18),
        surface('#6597b6', 0.75)
      );
      vesicle.position.set(x, y, z);
      cell.add(vesicle);
    }
    scene.add(cell);
    portraitBounds = new THREE.Box3().setFromObject(cell);
    dust.visible = false;
  } else {
    const objects = [
      makeNucleus(compact),
      dividingMitochondrion(compact),
      makeGolgi(),
      dividingMitochondrion(compact),
      makeGolgi(),
    ];
    const positions = [
      [-3.8, 1, -1],
      [3.8, 1.9, 0],
      [-3.7, -2, 0],
      [4, -2.5, -1],
      [-4.3, 3, -2],
    ];
    objects.forEach((object, i) => {
      object.position.set(...positions[i]);
      object.rotation.set(0.2, i * 0.6, i % 2 ? 0.5 : -0.3);
      scene.add(object);
      floaters.push({
        object,
        base: object.position.clone(),
        depth: 0.4 + i * 0.15,
      });
    });
    for (let i = 0; i < 12; i++) {
      const vesicle = new THREE.Mesh(
        new THREE.SphereGeometry(0.09 + rng() * 0.13, 14, 10),
        surface('#6397b7', 0.6)
      );
      vesicle.userData.transport = i < 4;
      vesicle.position.set(
        (i % 2 ? 1 : -1) * (2.7 + rng() * 2),
        rng() * 7 - 3.5,
        rng() * 3 - 2
      );
      scene.add(vesicle);
      floaters.push({
        object: vesicle,
        base: vesicle.position.clone(),
        depth: 0.8 + rng(),
      });
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const points = [];
        for (let j = 0; j < 30; j++)
          points.push(
            v(
              side * (3.3 + Math.sin(j * 0.23 + i) * 0.5),
              j * 0.38 - 5,
              Math.sin(j * 0.2 + i) - 2
            )
          );
        scene.add(tube(points, 0.017, surface('#7399b4', 0.5), 90));
      }
  }
  let state = { chapter: 0, progress: 0, division: 'mitosis', running: false };
  let disposed = false,
    inView = false,
    frame = 0,
    last = 0,
    painted = 0,
    time = 0,
    frames = 0;
  let approach = 1,
    fittedDistance = 8.5;
  const dummyMotion = new THREE.Object3D();
  const pointer = new THREE.Vector2(),
    targetPointer = new THREE.Vector2();
  const preference = matchMedia('(prefers-reduced-motion: reduce)'),
    signal = new AbortController();
  const listen = (target, event, callback, options = {}) =>
    target.addEventListener(event, callback, {
      ...options,
      signal: signal.signal,
    });
  function apply(t) {
    pointer.lerp(targetPointer, 0.035);
    if (mode === 'journey') {
      const easing = smooth(0, 1, approach);
      camera.position.z =
        (state.chapter === 0 ? fittedDistance * 1.45 : fittedDistance) +
        (1 - easing) * 2;
      camera.lookAt(0, -0.22, 0);
      renderer.domElement.style.opacity = String(0.35 + easing * 0.65);
    }
    if (mode === 'journey') {
      const c = state.chapter;
      stages.forEach((g, i) => (g.visible = i === (c < 2 ? c : c < 5 ? 2 : 3)));
      dust.visible = c > 1;
      space.disk.rotation.y = t * 0.018;
      space.cloudGroup.rotation.y = t * 0.018;
      earth.globe.rotation.y = 0.5 + t * 0.025;
      earth.globe.material.uniforms.time.value = t;
      const cell = proto.group,
        dividing = c === 4,
        cycle = preference.matches ? 0.54 : (t % 22) / 22;
      const phase = dividing ? smooth(0.12, 0.78, cycle) : 0,
        split = dividing ? smooth(0.72, 0.87, cycle) : 0;
      cell.visible = split < 0.99;
      cell.rotation.set(
        0.12 + pointer.y * 0.08,
        0.3 + Math.sin(t * 0.045) * 0.14 + pointer.x * 0.1,
        -0.16
      );
      cell.scale.setScalar(c === 3 ? 1.9 : 1.62);
      cell.position.set(c === 3 ? -0.12 : 0, 0, 0);
      proto.membrane.material.uniforms.time.value = t;
      proto.membrane.material.uniforms.pinch.value = phase;
      proto.membrane.material.uniforms.alpha.value = 1 - split;
      proto.heads.visible = !dividing;
      proto.tails.visible = !dividing;
      proto.rim.visible = !dividing;
      proto.strands.forEach((strand, i) => {
        strand.rotation.y = i * 1.8 + Math.sin(t * 0.1 + i) * 0.12;
        strand.position.x = (i - 1) * (0.36 + phase * 0.32);
        strand.position.y = Math.sin(t * 0.14 + i * 3) * 0.08;
        strand.scale.setScalar(c === 2 ? 0.38 : 0.48);
        strand.visible = split < 0.6;
      });
      proto.molecules.visible = split < 0.5;
      proto.centers.forEach((base, i) => {
        dummyMotion.position
          .copy(base)
          .add(
            v(
              Math.sin(t * 0.24 + i) * 0.035,
              Math.cos(t * 0.19 + i * 2) * 0.035,
              Math.sin(t * 0.21 + i * 3) * 0.035
            )
          );
        dummyMotion.scale.setScalar(0.6 + (i % 5) * 0.15);
        dummyMotion.updateMatrix();
        proto.molecules.setMatrixAt(i, dummyMotion.matrix);
      });
      proto.molecules.instanceMatrix.needsUpdate = true;
      proto.daughters.forEach((daughter, i) => {
        daughter.group.visible = dividing && split > 0.01;
        daughter.group.position.set(
          (i ? 1 : -1) * (1.1 + split * 0.4),
          i ? 0.12 : -0.12,
          0
        );
        daughter.group.rotation.set(0.1, i ? 0.6 : -0.3, -0.15);
        daughter.group.scale.setScalar(0.9 + split * 0.22);
        daughter.membrane.material.uniforms.time.value = t;
        daughter.membrane.material.uniforms.alpha.value = split;
      });
      // A deliberate time jump to modern eukaryotic division, not an early-cell mechanism.
      const meiosis = state.division === 'meiosis',
        d = preference.matches ? 0.95 : (t % 24) / 24;
      const separating = smooth(0.15, 0.6, d),
        four = meiosis ? smooth(0.62, 0.92, d) : 0;
      modern.forEach((cell, i) => {
        cell.membrane.material.uniforms.time.value = t + i;
        if (i === 0) {
          cell.group.visible = separating < 0.9;
          cell.group.scale.setScalar(1.35);
          cell.membrane.material.uniforms.pinch.value = separating;
          cell.membrane.material.uniforms.alpha.value =
            1 - smooth(0.65, 1, separating);
          cell.nucleus.visible = separating < 0.2;
          cell.chromatin.visible = separating < 0.2;
          cell.chromosomes.visible = separating >= 0.2;
        } else {
          const k = i - 1,
            second = k > 1;
          cell.group.visible = separating > 0.5 && (!second || four > 0.05);
          cell.group.scale.setScalar(0.8);
          cell.group.position.set(
            (k % 2 ? 1 : -1) * separating * 1.3,
            (k < 2 ? 1 : -1) * four * 0.95,
            0
          );
          cell.membrane.material.uniforms.alpha.value = second
            ? four
            : smooth(0.5, 0.9, separating);
          cell.nucleus.visible = true;
          cell.chromatin.visible = true;
          cell.chromosomes.visible = false;
          cell.chromosomes.children.forEach(
            (chr, j) => (chr.visible = !meiosis || j % 2 === k % 2)
          );
        }
      });
    } else {
      floaters.forEach(({ object, base, depth }, i) => {
        object.position.copy(base);
        object.position.y +=
          Math.sin(t * 0.12 + i) * 0.14 + state.progress * depth * 2;
        object.position.x += Math.cos(t * 0.08 + i) * 0.1;
        const narrow = mode === 'about' && camera.aspect < 0.9;
        const horizontal = narrow ? 0.45 : 1;
        object.position.x *= horizontal;
        object.scale.setScalar(narrow ? 0.72 : 1);
        object.rotation.y = i * 0.6 + t * 0.015;
        if (object.userData.transport) {
          const path = (t * 0.025 + i * 0.21) % 1;
          object.position.x =
            (base.x + Math.sin(path * Math.PI) * 0.55) * horizontal;
          object.position.y =
            base.y + path * 2 - 1 + state.progress * depth * 2;
        }
        if (object.userData.fission) {
          const { mother, children } = object.userData.fission;
          const cycle = (t * 0.022 + i * 0.11) % 1;
          const division = smooth(0.25, 0.75, cycle);
          mother.visible = division < 0.96;
          mother.scale.set(
            1 + division * 0.25,
            1 - division * 0.22,
            1 - division * 0.22
          );
          children.forEach((child, k) => {
            child.visible = division >= 0.96;
            child.position.x = (k ? 1 : -1) * (0.8 + (cycle - 0.75) * 1.5);
          });
        }
      });
    }
    dust.rotation.y = t * 0.008;
    dust.position.y = Math.sin(t * 0.04) * 0.15;
  }
  function draw(now) {
    frame = 0;
    if (disposed || !inView || document.hidden) return;
    const running = state.running && !preference.matches;
    if (running && last) {
      const delta = Math.min((now - last) / 1000, 0.08);
      time += delta;
      approach = Math.min(1, approach + delta / 0.95);
    }
    last = now;
    if (now - painted >= 1000 / (compact ? 24 : 30) || !running) {
      painted = now;
      apply(time);
      renderer.render(scene, camera);
      mount.dataset.renderCount = String(++frames);
      if (frames === 1) onReady();
    }
    if (running) frame = requestAnimationFrame(draw);
  }
  function schedule() {
    if (!disposed && inView && !document.hidden && !frame)
      frame = requestAnimationFrame(draw);
  }
  function resize() {
    const { width, height } = mount.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z =
      mode === 'about' ? 10 : Math.max(8.5, 6.8 / camera.aspect);
    if (mode === 'portrait') {
      const size = portraitBounds.getSize(new THREE.Vector3());
      const center = portraitBounds.getCenter(new THREE.Vector3());
      const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
      const distance =
        Math.max(size.y / 2, size.x / (2 * camera.aspect)) / Math.tan(halfFov) +
        size.z / 2;
      camera.position.set(center.x, center.y, center.z + distance * 1.08);
      camera.lookAt(center);
    }
    fittedDistance = camera.position.z;
    camera.updateProjectionMatrix();
    schedule();
  }
  const observer = new IntersectionObserver(
    (entries) => {
      inView = entries[entries.length - 1]?.isIntersecting ?? false;
      last = 0;
      if (inView) schedule();
      else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    },
    { rootMargin: '80px' }
  );
  observer.observe(mount);
  const ro = new ResizeObserver(resize);
  ro.observe(mount);
  listen(document, 'visibilitychange', () => {
    last = 0;
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else schedule();
  });
  listen(preference, 'change', () => {
    last = 0;
    schedule();
  });
  listen(
    mount,
    'pointermove',
    (e) => {
      const r = mount.getBoundingClientRect();
      targetPointer.set(
        (e.clientX - r.left) / r.width - 0.5,
        (e.clientY - r.top) / r.height - 0.5
      );
    },
    { passive: true }
  );
  listen(mount, 'pointerleave', () => targetPointer.set(0, 0));
  listen(renderer.domElement, 'webglcontextlost', (event) => {
    event.preventDefault();
    onFailure();
  });
  resize();
  return {
    update(next) {
      if (next.chapter !== undefined && next.chapter !== state.chapter)
        approach = preference.matches || !next.running ? 1 : 0;
      state = { ...state, ...next };
      schedule();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      signal.abort();
      observer.disconnect();
      ro.disconnect();
      const geometries = new Set(),
        materials = new Set();
      scene.traverse((o) => {
        if (o.geometry) geometries.add(o.geometry);
        if (o.material)
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) =>
            materials.add(m)
          );
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
