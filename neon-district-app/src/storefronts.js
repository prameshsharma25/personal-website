import * as THREE from 'three/webgpu';

const PALETTES = {
  lower: ['#493b31', '#a38b69', '#d8b878'],
  neon: ['#222d3b', '#727d8b', '#f276b9'],
  kabuki: ['#392b27', '#a57c55', '#efb484'],
  federal: ['#62645a', '#b1aa8b', '#e1d5aa'],
  glass: ['#2c4048', '#9cb0ad', '#9de5d4'],
  central: ['#505e60', '#9ca89c', '#a9d8de'],
  signal: ['#343c40', '#967357', '#cbb5df'],
  residential: ['#344542', '#a3967c', '#c9d5ac'],
};

function identity(p) {
  const name = p.title.toUpperCase();
  const family = /AFTERGLOW/.test(name)
    ? 'listening'
    : /VOID RADIO/.test(name)
      ? 'radio'
      : /MIRAGE/.test(name)
        ? 'hotel'
        : p.district;
  const commonFederal = name === 'FEDERAL DISTRICT';
  const title = commonFederal ? 'RESERVE' : name;
  const detail = /AFTERGLOW/.test(name)
    ? 'LISTENING ROOM'
    : /VOID RADIO/.test(name)
      ? '99.7 / NIGHT FREQUENCY'
      : /MIRAGE/.test(name)
        ? 'ROOMS / NIGHT RECEPTION'
        : /NEXUS/.test(name)
          ? 'DATA EXCHANGE'
          : /KITSUNE/.test(name)
            ? 'NIGHT MARKET'
            : /SYN\/\/TH/.test(name)
              ? 'AUGMENTATION / CARE'
              : /NEON MART/.test(name)
                ? 'NEIGHBORHOOD SUPPLY'
                : /STACK/.test(name)
                  ? 'RESIDENCES / 09'
                  : /SPINDLE/.test(name)
                    ? 'SKY TRANSIT'
                    : /HELIOS/.test(name)
                      ? 'RESEARCH ANNEX'
                      : /OCTANT/.test(name)
                        ? 'EXCHANGE / PUBLIC LOBBY'
                        : commonFederal
                          ? 'CIVIC PRECINCT'
                          : p.enterable
                            ? 'PUBLIC ENTRANCE'
                            : 'PRIVATE PREMISES';
  return { family, title, detail, commonFederal };
}

// Fixed geometry is merged by city block into surface, luminous-detail and
// letter batches. No rectangular billboard canvas, scrolling text or lights.
class Builder {
  constructor() {
    this.positions = [];
    this.colors = [];
    this.uv = [];
    this.matrix = new THREE.Matrix4();
  }
  mesh(vertices, faces, color, uvs = null) {
    const c = new THREE.Color(color),
      v = new THREE.Vector3();
    for (const face of faces)
      for (let i = 1; i < face.length - 1; i++)
        for (const index of [face[0], face[i], face[i + 1]]) {
          v.fromArray(vertices[index]).applyMatrix4(this.matrix);
          this.positions.push(v.x, v.y, v.z);
          this.colors.push(c.r, c.g, c.b);
          this.uv.push(...(uvs?.[index] || [0, 0]));
        }
  }
  box(x, y, z, w, h, d, color, tilt = 0) {
    const vertices = [
      [-1, -1, -1],
      [1, -1, -1],
      [1, 1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
    ].map(([a, b, c]) => [
      x + (a * w) / 2,
      y + ((b * h) / 2) * Math.cos(tilt) - ((c * d) / 2) * Math.sin(tilt),
      z + ((b * h) / 2) * Math.sin(tilt) + ((c * d) / 2) * Math.cos(tilt),
    ]);
    this.mesh(
      vertices,
      [
        [3, 2, 1, 0],
        [4, 5, 6, 7],
        [0, 1, 5, 4],
        [1, 2, 6, 5],
        [2, 3, 7, 6],
        [3, 0, 4, 7],
      ],
      color
    );
  }
  beam(a, b, r, color) {
    const p = new THREE.Vector3(...a),
      q = new THREE.Vector3(...b),
      direction = q.clone().sub(p).normalize();
    let side = direction.clone().cross(new THREE.Vector3(0, 0, 1));
    if (side.lengthSq() < 0.001)
      side = direction.clone().cross(new THREE.Vector3(0, 1, 0));
    side.normalize().multiplyScalar(r);
    const up = direction.clone().cross(side).normalize().multiplyScalar(r);
    const vertices = [p, q].flatMap((v) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, y]) =>
        v.clone().addScaledVector(side, x).addScaledVector(up, y).toArray()
      )
    );
    this.mesh(
      vertices,
      [
        [3, 2, 1, 0],
        [4, 5, 6, 7],
        [0, 1, 5, 4],
        [1, 2, 6, 5],
        [2, 3, 7, 6],
        [3, 0, 4, 7],
      ],
      color
    );
  }
  ring(x, y, z, r, color, start = 0, arc = Math.PI * 2) {
    const steps = Math.ceil((24 * arc) / (Math.PI * 2));
    for (let i = 0; i < steps; i++) {
      const a = start + (i * arc) / steps,
        b = start + ((i + 1) * arc) / steps;
      this.beam(
        [x + Math.cos(a) * r, y + Math.sin(a) * r, z],
        [x + Math.cos(b) * r, y + Math.sin(b) * r, z],
        0.035,
        color
      );
    }
  }
  plane(x, y, z, w, h, color, uvs) {
    this.mesh(
      [
        [x - w / 2, y - h / 2, z],
        [x + w / 2, y - h / 2, z],
        [x + w / 2, y + h / 2, z],
        [x - w / 2, y + h / 2, z],
      ],
      [[0, 1, 2, 3]],
      color,
      uvs
    );
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(this.positions, 3)
    );
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

export function createStorefronts() {
  const pending = [],
    batches = [],
    owned = [];
  let atlas = null,
    atlasBytes = 0,
    triangles = 0;
  const surface = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.73,
    metalness: 0.22,
  });
  const light = new THREE.MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
  });
  const lettering = new THREE.MeshBasicMaterial({
    vertexColors: true,
    alphaTest: 0.4,
    side: THREE.FrontSide,
    toneMapped: false,
  });
  const materials = [surface, light, lettering];
  const records = [];
  function enqueue(p) {
    pending.push({
      ...p,
      y: p.y || 0,
      yaw: p.yaw ?? Math.PI,
      enterable: !!p.enterable,
      ...identity(p),
      ...(p.detail ? { detail: p.detail } : {}),
    });
  }
  function finalize(getChunkRoot, collisionBoxes) {
    // Allocate the atlas only once after all fronts are known. Transparent ink
    // becomes wall/fascia lettering; the building remains visible between glyphs.
    const labels = new Map();
    for (const p of pending) {
      p.labelKey = p.title + '|' + p.detail;
      if (!labels.has(p.labelKey)) labels.set(p.labelKey, labels.size);
    }
    const canvas = document.createElement('canvas'),
      cellW = 512,
      cellH = 128,
      columns = 4;
    canvas.width = cellW * columns;
    canvas.height = THREE.MathUtils.ceilPowerOfTwo(
      Math.max(128, Math.ceil(labels.size / columns) * cellH)
    );
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const [key, index] of labels) {
      const [title, detail] = key.split('|'),
        x = (index % columns) * cellW,
        y = Math.floor(index / columns) * cellH;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      let size = 60;
      const font = /AFTERGLOW|MIRAGE|RESERVE/.test(title)
        ? 'Georgia, serif'
        : 'Rajdhani, Arial, sans-serif';
      ctx.font = `600 ${size}px ${font}`;
      while (ctx.measureText(title).width > cellW - 28 && size > 22) {
        size -= 2;
        ctx.font = `600 ${size}px ${font}`;
      }
      ctx.fillText(title, x + cellW / 2, y + 73);
      ctx.font = '600 18px Rajdhani, Arial, sans-serif';
      ctx.fillText(detail, x + cellW / 2, y + 109, cellW - 32);
    }
    atlas = new THREE.CanvasTexture(canvas);
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = 4;
    atlas.name = 'architectural-storefront-lettering';
    atlasBytes = canvas.width * canvas.height * 4;
    lettering.map = atlas;
    lettering.needsUpdate = true;
    const grouped = new Map();
    for (const p of pending) {
      const root = getChunkRoot(p.x, p.z);
      if (!grouped.has(root.id)) grouped.set(root.id, { root, fronts: [] });
      grouped.get(root.id).fronts.push(p);
    }
    for (const group of grouped.values()) {
      const solid = new Builder(),
        lit = new Builder(),
        text = new Builder(),
        builders = [solid, lit, text];
      const root = new THREE.Group();
      root.name = 'architectural-storefronts';
      root.userData.grappleIgnore = true;
      for (const p of group.fronts) {
        const transform = new THREE.Matrix4().makeRotationY(p.yaw);
        transform.setPosition(p.x, p.y, p.z);
        for (const b of builders) b.matrix.copy(transform);
        const palette = PALETTES[p.district] || PALETTES.lower;
        let [body, trim, accent] = palette;
        if (p.family === 'listening') {
          body = '#272c2b';
          trim = '#94744d';
          accent = '#edba75';
        }
        if (p.family === 'hotel') {
          body = '#302e3d';
          trim = '#9891a3';
          accent = '#c7b4d9';
        }
        const width = Math.min(
            p.width * 0.76,
            p.family === 'listening' ? 13.4 : p.district === 'federal' ? 14 : 12
          ),
          half = width / 2;
        const canopyY = p.district === 'federal' ? 4.5 : 3.7;
        const projection =
          p.district === 'federal' ? 1.7 : p.district === 'kabuki' ? 1.3 : 2.1;
        const collider = (x, y, z, w, h, d, label, walkableTop = false) => {
          const corners = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([a, b]) =>
            new THREE.Vector3(x + (a * w) / 2, 0, z + (b * d) / 2).applyMatrix4(
              transform
            )
          );
          collisionBoxes.push({
            minX: Math.min(...corners.map((v) => v.x)),
            maxX: Math.max(...corners.map((v) => v.x)),
            minZ: Math.min(...corners.map((v) => v.z)),
            maxZ: Math.max(...corners.map((v) => v.z)),
            minY: p.y + y - h / 2,
            maxY: p.y + y + h / 2,
            walkableTop,
            label: 'Storefront / ' + label,
            storefrontId: p.x + ',' + p.z,
          });
        };
        if (!p.markOnly) {
          // Low portals fit inside the existing front boundary. Centre access
          // is kept clear and the canopy is solid above full standing height.
          solid.box(0, 1.65, 0.16, width, 3.3, 0.22, body);
          for (const side of [-1, 1]) {
            const x = side * (half - 0.14);
            solid.box(x, canopyY / 2, 0.38, 0.28, canopyY, 0.55, trim);
            const windowX = side * (half * 0.57),
              windowW = Math.max(1.2, half - 2);
            solid.box(windowX, 1.8, 0.3, windowW, 2.4, 0.12, '#263c40');
            lit.box(windowX, 2.68, 0.38, windowW - 0.12, 0.08, 0.035, accent);
            for (let i = 0; i < 3; i++)
              solid.box(
                windowX - windowW * 0.45 + i * windowW * 0.45,
                1.8,
                0.4,
                0.055,
                2.4,
                0.06,
                trim
              );
            solid.box(windowX, 0.48, 0.38, windowW, 0.16, 0.16, trim);
          }
          solid.box(0, 1.52, 0.34, 2.35, 3, 0.12, '#101f25');
          for (const x of [-1.23, 0, 1.23])
            solid.box(x, 1.57, 0.44, 0.07, 3.14, 0.09, trim);
          for (const x of [-0.18, 0.18])
            solid.box(x, 1.37, 0.53, 0.055, 0.62, 0.1, trim);
          solid.box(
            0,
            canopyY,
            0.3 + projection / 2,
            width + 0.35,
            0.23,
            projection + 0.6,
            body
          );
          solid.box(
            0,
            canopyY + 0.17,
            projection + 0.35,
            width + 0.55,
            0.14,
            0.12,
            trim
          );
          lit.box(
            0,
            canopyY - 0.14,
            projection * 0.75,
            width * 0.7,
            0.035,
            0.08,
            accent
          );
          collider(
            0,
            canopyY,
            0.3 + projection / 2,
            width + 0.35,
            0.23,
            projection + 0.6,
            p.title + ' canopy',
            true
          );
          if (p.district === 'kabuki') {
            for (const side of [-1, 1])
              for (let i = 0; i < 5; i++)
                solid.box(
                  side * (1.75 + i * 0.45),
                  1.8,
                  0.51,
                  0.055,
                  2.45,
                  0.1,
                  '#a77f58'
                );
            for (let i = 0; i < 3; i++)
              solid.box(
                (i - 1) * 0.72,
                2.77,
                0.62,
                0.67,
                0.68,
                0.035,
                i === 1 ? '#57453e' : '#8f4939'
              );
            for (const side of [-1, 1]) {
              solid.box(
                side * (half - 0.8),
                2.65,
                0.8,
                0.54,
                0.9,
                0.54,
                '#302521'
              );
              lit.box(
                side * (half - 0.8),
                2.65,
                1.08,
                0.38,
                0.62,
                0.025,
                '#e8b47b'
              );
            }
          } else if (p.family === 'listening') {
            for (let i = 0; i < 18; i++)
              solid.box(
                -half + (i * width) / 17,
                canopyY + 0.12,
                projection / 2,
                0.055,
                0.12,
                projection,
                trim
              );
            solid.box(-half + 0.9, 1.9, 0.5, 1.3, 1.6, 0.18, '#182321');
            lit.ring(
              -half + 0.9,
              2,
              0.64,
              0.46,
              accent,
              Math.PI * 0.2,
              Math.PI * 1.65
            );
            lit.ring(-half + 0.9, 2, 0.64, 0.25, '#c69864');
          } else if (p.district === 'signal' || p.family === 'radio') {
            for (const side of [-1, 1])
              for (let i = 0; i < 9; i++)
                solid.box(
                  side * (half * 0.57),
                  0.75 + i * 0.22,
                  0.48,
                  half - 2,
                  0.055,
                  0.09,
                  trim
                );
            solid.beam(
              [-half - 0.18, 0.2, 0.2],
              [-half - 0.18, canopyY + 0.4, 0.2],
              0.09,
              '#967357'
            );
            for (let i = 0; i < 3; i++)
              solid.box(
                -half - 0.18,
                0.8 + i * 1.1,
                0.34,
                0.32,
                0.12,
                0.14,
                trim
              );
          } else if (p.district === 'federal' || p.district === 'central') {
            for (const side of [-1, 1]) {
              solid.box(
                side * (half - 0.15),
                canopyY / 2,
                0.45,
                0.7,
                canopyY,
                0.8,
                trim
              );
              solid.box(side * (half - 0.15), 0.3, 0.52, 1, 0.6, 0.95, body);
              collider(
                side * (half - 0.15),
                canopyY / 2,
                0.45,
                0.7,
                canopyY,
                0.8,
                p.title + ' pier'
              );
            }
            solid.box(0, canopyY + 0.3, 0.5, width + 0.75, 0.35, 0.9, trim);
          } else if (p.district === 'residential') {
            for (const side of [-1, 1])
              for (let i = 0; i < 3; i++) {
                solid.box(
                  side * (half * 0.58),
                  1.15 + i * 0.38,
                  0.48,
                  1,
                  0.3,
                  0.12,
                  trim
                );
                solid.box(
                  side * (half * 0.58),
                  1.22 + i * 0.38,
                  0.55,
                  0.5,
                  0.025,
                  0.04,
                  '#202c2a'
                );
              }
          } else {
            for (const side of [-1, 1])
              solid.box(side * (half - 0.5), 2, 0.52, 0.09, 3.5, 0.32, trim);
          }
          // Public entry gets a small door-side light; closed scenery stays
          // closed scenery and does not advertise a new interaction.
          if (p.enterable)
            lit.box(1.48, 1.65, 0.55, 0.07, 0.5, 0.04, '#a4e1cd');
        }
        const titleY = p.markOnly ? 0 : canopyY + 1.05;
        const titleW = p.markOnly
            ? p.width
            : Math.min(width - 1, p.commonFederal ? 5.8 : 9.3),
          titleH = titleW / 4;
        const index = labels.get(p.labelKey),
          u = ((index % columns) * cellW) / canvas.width,
          v = (Math.floor(index / columns) * cellH) / canvas.height;
        const uw = cellW / canvas.width,
          vh = cellH / canvas.height;
        // A thin dark return under the ink gives channel letters readable
        // depth. Both faces are front-only, without mirrored rear text.
        const uv = [
          [u, 1 - v - vh],
          [u + uw, 1 - v - vh],
          [u + uw, 1 - v],
          [u, 1 - v],
        ];
        text.plane(
          0.035,
          titleY - 0.035,
          p.markOnly ? 0 : 0.72,
          titleW,
          titleH,
          '#253031',
          uv
        );
        text.plane(
          0,
          titleY,
          p.markOnly ? 0.045 : 0.79,
          titleW,
          titleH,
          p.district === 'federal' ? '#d8cba9' : accent,
          uv
        );
        if (!p.markOnly) {
          // Projected emblems have real brackets and a recognisable silhouette,
          // with no floating text-box panel behind them.
          const mx = half - 0.35,
            my = canopyY + 1.65,
            mz = 1.55;
          solid.beam([mx, my, 0.15], [mx, my, mz], 0.055, trim);
          if (p.family === 'listening' || p.family === 'hotel') {
            lit.ring(
              mx,
              my - 0.42,
              mz,
              0.56,
              accent,
              Math.PI * 0.12,
              Math.PI * 1.7
            );
            lit.beam(
              [mx - 0.28, my - 0.65, mz],
              [mx + 0.28, my - 0.25, mz],
              0.035,
              accent
            );
          } else if (p.family === 'radio' || p.district === 'signal') {
            for (const r of [0.2, 0.42, 0.64])
              lit.ring(
                mx,
                my - 0.42,
                mz,
                r,
                accent,
                Math.PI * 0.2,
                Math.PI * 0.9
              );
            lit.beam([mx, my - 0.9, mz], [mx, my - 0.4, mz], 0.04, accent);
          } else if (p.district === 'federal') {
            lit.ring(mx, my - 0.42, mz, 0.48, accent);
            for (const dx of [-0.2, 0, 0.2])
              solid.box(mx + dx, my - 0.42, mz, 0.07, 0.5, 0.12, trim);
          } else if (p.district === 'kabuki') {
            solid.box(mx, my - 0.45, mz, 0.42, 0.9, 0.42, body);
            lit.box(mx, my - 0.45, mz + 0.22, 0.3, 0.68, 0.04, accent);
          } else {
            const points = [
              [mx, my + 0.15, mz],
              [mx + 0.5, my - 0.4, mz],
              [mx, my - 0.95, mz],
              [mx - 0.5, my - 0.4, mz],
              [mx, my + 0.15, mz],
            ];
            for (let i = 1; i < points.length; i++)
              lit.beam(points[i - 1], points[i], 0.04, accent);
          }
        }
        records.push({
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
          title: p.title,
          family: p.family,
          district: p.district,
          enterable: p.enterable,
          markOnly: !!p.markOnly,
          width,
          canopyY: p.y + canopyY,
        });
      }
      for (let i = 0; i < builders.length; i++)
        if (builders[i].positions.length) {
          const geometry = builders[i].geometry(),
            mesh = new THREE.Mesh(geometry, materials[i]);
          owned.push(geometry);
          triangles += geometry.attributes.position.count / 3;
          mesh.name = [
            'storefront-structures',
            'storefront-luminous-details',
            'storefront-wall-lettering',
          ][i];
          mesh.userData.grappleIgnore = true;
          mesh.raycast = () => {};
          mesh.matrixAutoUpdate = false;
          root.add(mesh);
        }
      group.root.add(root);
      root.updateWorldMatrix(true, true);
      root.traverse((n) => {
        n.matrixAutoUpdate = false;
        n.matrixWorldAutoUpdate = false;
      });
      batches.push({ ...group, group: root });
    }
  }
  return {
    add: enqueue,
    finalize,
    update(player, quality = 'BALANCED') {
      const radius =
        quality === 'PERFORMANCE' ? 200 : quality === 'QUALITY' ? 330 : 275;
      for (const b of batches)
        b.group.visible = b.fronts.some(
          (p) => Math.hypot(player.x - p.x, player.z - p.z) < radius
        );
    },
    diagnostics() {
      return {
        frontages: records.filter((p) => !p.markOnly).length,
        marks: records.filter((p) => p.markOnly).length,
        styles: [...new Set(records.map((p) => p.family))],
        batches: batches.length,
        drawBatches: owned.length,
        visibleBatches: batches.filter((b) => b.root.visible && b.group.visible)
          .length,
        materials: materials.length,
        textures: atlas ? 1 : 0,
        textureBytes: atlasBytes,
        textureVersion: atlas?.version || 0,
        triangles,
        animated: false,
        lights: 0,
        billboardPanels: 0,
      };
    },
    fixtures() {
      return records.map((p) => ({ ...p }));
    },
    dispose() {
      for (const b of batches) b.group.removeFromParent();
      for (const g of owned) g.dispose();
      for (const m of materials) m.dispose();
      atlas?.dispose();
    },
  };
}
