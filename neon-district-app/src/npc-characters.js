import * as THREE from 'three/webgpu';
import {
  attribute,
  positionLocal,
  normalLocal,
  vec3,
  select,
  sin,
  cos,
} from 'three/tsl';
import {
  mergeGeometries,
  interleaveAttributes,
} from 'three/addons/utils/BufferGeometryUtils.js';
import { OUTFITS, HAIR_STYLES } from './npc-design.mjs';

// Original, shared character meshes. A small set of garment/hair geometries is
// instanced; palettes and articulated poses are per-instance attributes on both
// WebGPU and its WebGL backend. No per-person textures or frame-time geometry allocations.
const geometryCache = new Map();
const C = { fixed: 0, skin: 1, coat: 2, pants: 3, accent: 4, hair: 5 };
const color = new THREE.Color(),
  matrix = new THREE.Matrix4(),
  dummy = new THREE.Object3D();
function builder() {
  const parts = [];
  function add(
    geo,
    {
      at = [0, 0, 0],
      scale = [1, 1, 1],
      rotate = [0, 0, 0],
      color: hex = 0xffffff,
      channel = C.fixed,
      joint = 0,
      feature = 0,
    } = {}
  ) {
    geo = geo.toNonIndexed();
    dummy.position.set(...at);
    dummy.rotation.set(...rotate);
    dummy.scale.set(...scale);
    dummy.updateMatrix();
    geo.applyMatrix4(dummy.matrix);
    const count = geo.attributes.position.count,
      colors = new Float32Array(count * 3);
    color.setHex(hex);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const anatomy = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      anatomy[i * 3] = channel;
      anatomy[i * 3 + 1] = joint;
      anatomy[i * 3 + 2] = feature;
    }
    geo.setAttribute('anatomy', new THREE.BufferAttribute(anatomy, 3));
    // The shader uses vertex colours rather than texture coordinates.
    geo.deleteAttribute('uv');
    parts.push(geo);
  }
  return {
    add,
    box(w, h, d, x, y, z, options = {}) {
      add(new THREE.BoxGeometry(w, h, d), { at: [x, y, z], ...options });
    },
    oval(rx, ry, rz, x, y, z, options = {}) {
      const small = Math.max(rx, ry, rz) < 0.12;
      add(new THREE.SphereGeometry(1, small ? 6 : 10, small ? 4 : 7), {
        at: [x, y, z],
        scale: [rx, ry, rz],
        ...options,
      });
    },
    tube(rt, rb, h, x, y, z, options = {}) {
      add(new THREE.CylinderGeometry(rt, rb, h, 8), {
        at: [x, y, z],
        ...options,
      });
    },
    finish() {
      const merged = mergeGeometries(parts);
      parts.forEach((g) => g.dispose());
      const names = Object.keys(merged.attributes),
        attrs = interleaveAttributes(names.map((n) => merged.attributes[n]));
      names.forEach((n, i) => merged.setAttribute(n, attrs[i]));
      merged.computeBoundingSphere();
      return merged;
    },
  };
}
function band(b, x, y, z, w, h, angle, channel, color = 0xffffff, joint = 0) {
  b.box(w, h, 0.025, x, y, z, { channel, color, joint, rotate: [0, 0, angle] });
}
const glyphs = {
  P: ['110', '101', '110', '100', '100'],
  O: ['111', '101', '101', '101', '111'],
  L: ['100', '100', '100', '100', '111'],
  I: ['111', '010', '010', '010', '111'],
  C: ['111', '100', '100', '100', '111'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  D: ['110', '101', '101', '101', '110'],
  S: ['111', '100', '111', '001', '111'],
  R: ['110', '101', '110', '101', '101'],
  V: ['101', '101', '101', '101', '010'],
  T: ['111', '010', '010', '010', '010'],
  Y: ['101', '101', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  M: ['101', '111', '111', '101', '101'],
};
function lettering(b, text, y, z, size = 0.013) {
  const width = (text.length * 4 - 1) * size;
  [...text].forEach((letter, i) =>
    glyphs[letter]?.forEach((row, r) =>
      [...row].forEach((v, c) => {
        if (v === '1')
          b.box(
            size * 0.87,
            size * 0.87,
            0.006,
            Math.sign(z) * (-width / 2 + (i * 4 + c + 0.5) * size),
            y + (2 - r) * size,
            z,
            { color: 0xe0e8df }
          );
      })
    )
  );
}
function face(b) {
  const head = new THREE.SphereGeometry(1, 12, 9),
    p = head.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < -0.1) p.setX(i, p.getX(i) * (1 + (y + 0.1) * 0.23));
  }
  head.computeVertexNormals();
  b.add(head, {
    at: [0, 2.025, 0],
    scale: [0.225, 0.275, 0.2],
    channel: C.skin,
    joint: 1,
  });
  for (const s of [-1, 1]) {
    b.oval(0.045, 0.075, 0.035, s * 0.222, 2.015, 0.006, {
      channel: C.skin,
      joint: 1,
    });
    b.oval(0.05, 0.022, 0.012, s * 0.087, 2.055, -0.185, {
      color: 0xd5d0bd,
      joint: 1,
    });
    b.oval(0.018, 0.021, 0.013, s * 0.084, 2.054, -0.197, {
      color: 0x20252a,
      joint: 1,
    });
    band(
      b,
      s * 0.084,
      2.1,
      -0.187,
      0.105,
      0.018,
      -s * 0.06,
      C.hair,
      0xffffff,
      1
    );
    b.box(0.11, 0.06, 0.025, s * 0.089, 2.055, -0.213, {
      color: 0x242d33,
      joint: 1,
      feature: 1,
    });
    b.box(0.085, 0.035, 0.03, s * 0.089, 2.055, -0.23, {
      color: 0x71918f,
      joint: 1,
      feature: 1,
    });
  }
  b.box(0.058, 0.012, 0.015, 0, 2.062, -0.221, {
    color: 0x242d33,
    joint: 1,
    feature: 1,
  });
  b.oval(0.038, 0.078, 0.056, 0, 2.015, -0.193, { channel: C.skin, joint: 1 });
  b.oval(0.068, 0.018, 0.013, 0, 1.922, -0.175, {
    channel: C.skin,
    color: 0x9f6863,
    joint: 1,
  });
  b.oval(0.12, 0.085, 0.065, 0, 1.884, -0.125, {
    channel: C.hair,
    joint: 1,
    feature: 2,
  });
  b.tube(0.085, 0.1, 0.15, 0, 1.77, 0, { channel: C.skin });
}
function bodyGeometry(style) {
  const key = `body:${style}`;
  if (geometryCache.has(key)) return geometryCache.get(key);
  const b = builder(),
    formal = style === 'haori' || style === 'kimono',
    uniform = ['police', 'federal', 'security'].includes(style),
    long = ['kimono', 'raincoat', 'medic'].includes(style);
  // Elliptical, tapered torso with a waist and visible neck, rather than a box.
  b.add(new THREE.CylinderGeometry(0.36, 0.29, 0.67, 8), {
    at: [0, 1.37, 0],
    scale: [1, 1, 0.56],
    channel: C.coat,
  });
  b.oval(0.32, 0.18, 0.19, 0, 1.01, 0, { channel: formal ? C.coat : C.pants });
  face(b);
  for (const s of [-1, 1]) {
    const arm = s < 0 ? 2 : 3,
      leg = s < 0 ? 4 : 5,
      shin = s < 0 ? 6 : 7;
    b.oval(0.14, 0.15, 0.14, s * 0.33, 1.65, 0, {
      channel: C.coat,
      joint: arm,
    });
    if (formal) {
      b.box(0.34, 0.72, 0.35, s * 0.43, 1.34, 0.035, {
        channel: C.coat,
        joint: arm,
      });
      band(b, s * 0.43, 1.0, -0.15, 0.34, 0.032, 0, C.accent, 0xffffff, arm);
    } else {
      b.tube(0.13, 0.105, 0.38, s * 0.4, 1.46, 0, {
        channel: C.coat,
        joint: arm,
        rotate: [0, 0, s * 0.07],
      });
      b.tube(0.105, 0.088, 0.34, s * 0.42, 1.115, 0, {
        channel: C.coat,
        joint: arm,
      });
      b.box(0.19, 0.055, 0.19, s * 0.42, 0.958, 0, {
        channel: uniform ? C.coat : C.accent,
        joint: arm,
      });
    }
    b.oval(0.085, 0.115, 0.068, s * 0.42, formal ? 0.89 : 0.835, -0.018, {
      channel: uniform ? C.fixed : C.skin,
      color: uniform ? 0x242b31 : 0xffffff,
      joint: arm,
    });
    const wide = style === 'haori',
      robe = style === 'kimono';
    if (robe) {
      b.box(0.38, 0.45, 0.43, s * 0.185, 0.755, 0, {
        channel: C.coat,
        joint: leg,
      });
      b.box(0.4, 0.36, 0.45, s * 0.195, 0.35, 0, {
        channel: C.coat,
        joint: shin,
      });
      band(
        b,
        s * 0.195,
        0.21,
        -0.234,
        0.39,
        0.055,
        0,
        C.accent,
        0xffffff,
        shin
      );
    } else {
      b.tube(
        wide ? 0.245 : 0.145,
        wide ? 0.25 : 0.122,
        0.45,
        s * 0.17,
        0.755,
        0,
        { channel: C.pants, joint: leg }
      );
      b.tube(wide ? 0.25 : 0.125, wide ? 0.245 : 0.1, 0.43, s * 0.17, 0.32, 0, {
        channel: C.pants,
        joint: shin,
      });
      if (wide)
        for (const offset of [-0.13, 0, 0.13]) {
          b.box(0.014, 0.43, 0.015, s * 0.17 + offset, 0.755, -0.238, {
            color: 0xc2c5c4,
            joint: leg,
          });
          b.box(0.014, 0.4, 0.015, s * 0.17 + offset, 0.32, -0.235, {
            color: 0xc2c5c4,
            joint: shin,
          });
        }
    }
    b.box(
      formal ? 0.22 : 0.235,
      0.12,
      formal ? 0.32 : 0.39,
      s * 0.17,
      0.09,
      -0.07,
      { color: formal ? 0x4d3e32 : 0x20272d, joint: shin }
    );
    if (formal)
      b.box(0.17, 0.085, 0.22, s * 0.17, 0.16, -0.045, {
        color: 0xdbdfd7,
        joint: shin,
      });
    else
      b.box(0.24, 0.035, 0.4, s * 0.17, 0.034, -0.07, {
        color: 0x858f91,
        joint: shin,
      });
  }
  if (long && style !== 'kimono') {
    for (const s of [-1, 1])
      b.box(0.29, 0.48, 0.36, s * 0.162, 0.84, 0, {
        channel: C.coat,
        joint: s < 0 ? 4 : 5,
      });
  }
  // Clothing construction and the details that distinguish each occupation.
  if (formal) {
    band(b, 0.105, 1.58, -0.218, 0.075, 0.32, -0.6, C.fixed, 0xe6dfcc);
    band(b, -0.11, 1.54, -0.237, 0.085, 0.43, 0.6, C.fixed, 0xe6dfcc);
    // Wearer's left panel is outermost (left-over-right); haori stays open.
    band(b, 0.15, 1.51, -0.245, 0.052, 0.38, -0.6, C.accent);
    band(b, -0.135, 1.48, -0.26, 0.06, 0.47, 0.6, C.accent);
    b.box(0.64, style === 'kimono' ? 0.23 : 0.1, 0.42, 0, 1.07, -0.005, {
      channel: C.accent,
    });
    if (style === 'kimono') {
      b.box(0.31, 0.24, 0.13, 0, 1.08, 0.27, { channel: C.accent });
      b.box(0.1, 0.27, 0.15, 0, 1.08, 0.29, { color: 0xe8d2a2 });
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++) {
          b.box(
            0.04,
            0.11,
            0.012,
            s * (0.08 + i * 0.075),
            0.61 - i * 0.07,
            -0.229,
            {
              channel: C.accent,
              joint: i < 2 ? (s < 0 ? 4 : 5) : s < 0 ? 6 : 7,
              rotate: [0, 0, 0.7],
            }
          );
        }
    } else {
      for (const s of [-1, 1]) {
        b.box(0.18, 0.63, 0.045, s * 0.245, 1.32, -0.216, { channel: C.coat });
        b.oval(0.032, 0.032, 0.008, s * 0.25, 1.57, -0.245, {
          color: 0xe6e3d9,
        });
      }
      b.box(0.23, 0.017, 0.02, 0, 1.4, -0.26, { color: 0xe0d6bd });
      b.oval(0.04, 0.045, 0.014, 0, 1.38, -0.26, { color: 0xd7c7a6 });
    }
  } else if (style === 'suit' || style === 'security' || style === 'medic') {
    b.box(0.27, 0.5, 0.025, 0, 1.43, -0.205, {
      color: style === 'medic' ? 0x709b95 : 0xd9ded9,
    });
    for (const s of [-1, 1])
      band(b, s * 0.15, 1.52, -0.23, 0.1, 0.39, s * 0.4, C.coat, 0xb8c1c4);
    if (style !== 'medic') {
      band(b, 0, 1.41, -0.228, 0.052, 0.3, 0, C.accent);
      b.oval(0.045, 0.045, 0.016, 0, 1.59, -0.23, { channel: C.accent });
    }
    b.box(0.105, 0.15, 0.016, -0.22, 1.43, -0.245, {
      color: style === 'medic' ? 0xd0e4dc : 0x38454e,
    });
    if (style === 'medic') {
      b.box(0.062, 0.018, 0.008, -0.22, 1.43, -0.258, { color: 0x398875 });
      b.box(0.018, 0.065, 0.008, -0.22, 1.43, -0.258, { color: 0x398875 });
    }
  } else {
    band(b, 0, 1.38, -0.215, 0.025, 0.58, 0, C.fixed, 0xabb4b3);
    for (const s of [-1, 1])
      b.box(0.17, 0.16, 0.035, s * 0.18, 1.4, -0.22, {
        channel: C.coat,
        color: 0xbbc5c5,
      });
    b.box(0.44, 0.04, 0.025, 0, 1.14, -0.19, { channel: C.accent });
  }
  if (style === 'apron') {
    b.box(0.49, 0.67, 0.035, 0, 1.16, -0.23, { channel: C.accent });
    b.box(0.3, 0.19, 0.035, 0, 1.02, -0.258, { channel: C.coat });
    for (const s of [-1, 1])
      band(b, s * 0.18, 1.59, -0.22, 0.045, 0.29, s * 0.15, C.accent);
  }
  if (style === 'workwear' || style === 'courier' || style === 'raincoat') {
    for (const s of [-1, 1]) {
      band(b, s * 0.23, 1.44, -0.23, 0.04, 0.44, s * 0.04, C.fixed, 0xd7dcbd);
      b.box(0.18, 0.2, 0.09, s * 0.27, 0.7, -0.02, {
        channel: C.coat,
        joint: s < 0 ? 4 : 5,
      });
    }
    b.box(0.63, 0.045, 0.035, 0, 1.16, -0.22, { color: 0xd7dcbd });
  }
  if (style === 'techwear' || style === 'raincoat') {
    b.oval(0.27, 0.16, 0.15, 0, 1.64, 0.16, {
      channel: C.coat,
      color: 0xa9b4bc,
    });
    band(b, -0.18, 1.4, -0.247, 0.07, 0.66, -0.5, C.fixed, 0x222c33);
  }
  if (uniform) {
    b.box(0.57, 0.48, 0.065, 0, 1.38, -0.235, {
      channel: C.coat,
      color: 0xa8b4c1,
    });
    for (const s of [-1, 1]) {
      b.box(0.2, 0.045, 0.18, s * 0.25, 1.72, 0, { color: 0xc5b586 });
      b.box(0.11, 0.14, 0.035, s * 0.18, 1.31, -0.281, { color: 0x263643 });
      b.box(0.12, 0.18, 0.1, s * 0.31, 1.01, -0.07, { color: 0x20272e });
    }
    b.box(0.65, 0.085, 0.39, 0, 1.01, 0, { color: 0x20272e });
    b.box(0.1, 0.066, 0.022, 0, 1.01, -0.218, { color: 0xa9b3b9 });
    b.oval(0.048, 0.063, 0.012, 0.19, 1.57, -0.292, { channel: C.accent });
    b.box(0.1, 0.14, 0.06, -0.23, 1.57, -0.28, { color: 0x1d272c });
    b.box(0.014, 0.12, 0.014, -0.26, 1.69, -0.29, { color: 0x182024 });
    b.box(0.12, 0.24, 0.11, 0.36, 0.93, 0.03, { color: 0x1a242d });
    lettering(
      b,
      style === 'police' ? 'POLICE' : style === 'federal' ? 'FED' : 'SEC',
      1.43,
      -0.278
    );
    lettering(
      b,
      style === 'police' ? 'POLICE' : style === 'federal' ? 'FED' : 'SEC',
      1.44,
      0.211,
      0.021
    );
    if (style !== 'security') {
      b.oval(0.255, 0.075, 0.225, 0, 2.25, 0, { channel: C.coat, joint: 1 });
      b.box(0.31, 0.035, 0.2, 0, 2.225, -0.18, { color: 0x1c2733, joint: 1 });
      b.box(0.3, 0.04, 0.02, 0, 2.245, -0.2, { channel: C.accent, joint: 1 });
      b.oval(0.032, 0.04, 0.014, 0, 2.29, -0.205, {
        channel: C.accent,
        joint: 1,
      });
    } else
      b.box(0.035, 0.09, 0.04, 0.24, 2.02, 0, { channel: C.accent, joint: 1 });
  }
  // A real pack silhouette and straps, optional per person, not every commuter.
  b.box(0.4, 0.48, 0.2, 0, 1.37, 0.26, { channel: C.accent, feature: 3 });
  b.box(0.33, 0.15, 0.04, 0, 1.22, 0.375, { color: 0x38454c, feature: 3 });
  for (const s of [-1, 1])
    b.box(0.055, 0.55, 0.04, s * 0.23, 1.41, -0.218, {
      color: 0x29363d,
      feature: 3,
    });
  const geometry = b.finish();
  geometryCache.set(key, geometry);
  return geometry;
}
function hairGeometry(style) {
  const key = `hair:${style}`;
  if (geometryCache.has(key)) return geometryCache.get(key);
  const b = builder(),
    opt = { channel: C.hair, joint: 1, feature: 4 };
  b.add(new THREE.SphereGeometry(1, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.43), {
    at: [0, 2.035, 0.01],
    scale: [0.237, 0.275, 0.213],
    ...opt,
  });
  if (style === 'crop' || style === 'sidepart') {
    for (let i = 0; i < 5; i++)
      b.oval(
        0.06,
        0.045,
        0.13,
        -0.13 + i * 0.06,
        style === 'crop' ? 2.235 : 2.255 - i * 0.008,
        -0.05,
        {
          ...opt,
          rotate: [0, 0, style === 'crop' ? 0 : -0.2],
        }
      );
  } else if (style === 'bob') {
    for (const s of [-1, 1])
      b.oval(0.068, 0.19, 0.18, s * 0.204, 2.01, 0.035, opt);
    b.oval(0.215, 0.15, 0.07, 0, 1.99, 0.17, opt);
  } else if (style === 'bun' || style === 'ponytail') {
    b.oval(0.12, 0.12, 0.12, 0, 2.16, 0.22, opt);
    if (style === 'ponytail')
      b.oval(0.08, 0.25, 0.09, 0, 1.95, 0.24, { ...opt, rotate: [-0.2, 0, 0] });
    else
      b.box(0.27, 0.018, 0.02, 0, 2.16, 0.235, {
        color: 0xbba168,
        joint: 1,
        feature: 4,
      });
  } else if (style === 'coils' || style === 'waves') {
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4,
        ring = Math.floor(i / 5),
        r = ring === 0 ? 0.11 : 0.205;
      b.oval(
        style === 'coils' ? 0.09 : 0.075,
        0.09,
        0.085,
        Math.cos(a) * r,
        2.27 - ring * 0.075,
        Math.sin(a) * r,
        { ...opt }
      );
    }
  } else if (style === 'locs') {
    for (let i = 0; i < 11; i++) {
      const a = 0.4 + i * 0.5;
      b.tube(
        0.028,
        0.035,
        Math.sin(a) < -0.3 ? 0.13 : 0.29,
        Math.cos(a) * 0.23,
        Math.sin(a) < -0.3 ? 2.18 : 2.03,
        Math.sin(a) * 0.21 + 0.05,
        { ...opt, rotate: [0.12, 0, Math.cos(a) * 0.15] }
      );
    }
  } else if (style === 'wrap') {
    b.oval(0.25, 0.15, 0.235, 0, 2.23, 0.025, opt);
    for (let i = 0; i < 3; i++)
      b.tube(
        0.241 - i * 0.02,
        0.24 - i * 0.02,
        0.035,
        0,
        2.21 + i * 0.055,
        0.025,
        { ...opt, scale: [1, 1, 0.94] }
      );
    b.oval(0.09, 0.11, 0.09, -0.13, 2.28, 0.15, opt);
  }
  const geometry = b.finish();
  geometryCache.set(key, geometry);
  return geometry;
}

// Deform in model space BEFORE Three applies the instance matrix. positionNode
// runs after instancing and would rotate distant people around the city origin.
class CharacterMaterial extends THREE.MeshStandardNodeMaterial {
  setupPosition(builder) {
    positionLocal.assign(this.characterPosition).toStack();
    normalLocal.assign(this.characterNormal).toStack();
    return super.setupPosition(builder);
  }
}
let material;
function characterMaterial() {
  if (material) return material;
  material = new CharacterMaterial({ roughness: 0.82, metalness: 0.035 });
  const anatomy = attribute('anatomy', 'vec3'),
    pigment = anatomy.x;
  const tone = select(
    pigment.equal(1),
    attribute('skinTone', 'vec3'),
    select(
      pigment.equal(2),
      attribute('coatTone', 'vec3'),
      select(
        pigment.equal(3),
        attribute('pantsTone', 'vec3'),
        select(
          pigment.equal(4),
          attribute('accentTone', 'vec3'),
          select(pigment.equal(5), attribute('hairTone', 'vec3'), vec3(1))
        )
      )
    )
  );
  material.colorNode = attribute('color', 'vec3').mul(tone);
  const joint = anatomy.y,
    feature = anatomy.z,
    motion = attribute('motion', 'vec4'),
    arms = attribute('armPose', 'vec3'),
    face = attribute('faceShape', 'vec4');
  const extras = vec3(
    face.w.mod(2),
    face.w.div(2).floor().mod(2),
    face.w.div(4).floor().mod(2)
  );
  const seated = motion.y;
  const rotateX = (p, a, y) =>
    vec3(
      p.x,
      p.y
        .sub(y)
        .mul(cos(a))
        .sub(p.z.mul(sin(a)))
        .add(y),
      p.y
        .sub(y)
        .mul(sin(a))
        .add(p.z.mul(cos(a)))
    );
  const left = joint.equal(4).or(joint.equal(6)),
    right = joint.equal(5).or(joint.equal(7));
  const capped = face.w.div(8).floor().mod(2);
  const base = select(
    feature.equal(4).and(capped.equal(1)),
    vec3(positionLocal.x, positionLocal.y.min(2.22), positionLocal.z),
    positionLocal
  );
  let p = select(
    joint.equal(1),
    base
      .sub(vec3(0, 2.025, 0))
      .mul(face.xyz)
      .add(vec3(0, 2.025, 0)),
    base
  );
  p = select(
    joint.equal(6).or(joint.equal(7)),
    rotateX(p, seated.mul(-1.35), 0.52),
    p
  );
  p = select(
    left,
    rotateX(p, motion.x.add(seated.mul(1.35)), 0.98),
    select(right, rotateX(p, motion.x.negate().add(seated.mul(1.35)), 0.98), p)
  );
  p = select(
    joint.equal(2),
    rotateX(p, arms.x.add(seated.mul(0.6)), 1.65),
    select(joint.equal(3), rotateX(p, arms.y.add(seated.mul(0.6)), 1.65), p)
  );
  p = select(joint.equal(2).or(joint.equal(3)), p.mul(arms.z.oneMinus()), p);
  const shown = select(
    feature.equal(1),
    extras.x,
    select(
      feature.equal(2),
      extras.y,
      select(feature.equal(3), extras.z, motion.w)
    )
  );
  // The station bench is 0.45 m high. Lift the pelvis and extend the lower
  // leg only while seated, keeping the feet on the floor instead of inside it.
  p = select(
    joint.equal(6).or(joint.equal(7)),
    vec3(
      p.x,
      p.y.sub(
        seated
          .mul(0.2)
          .mul(positionLocal.y.negate().add(0.52).div(0.43).clamp(0, 1))
      ),
      p.z
    ),
    p
  );
  material.characterPosition = vec3(
    p.x.mul(motion.z),
    p.y.sub(seated.mul(0.25)),
    p.z
  )
    .mul(shown)
    .mul(motion.w);
  let n = select(joint.equal(1), normalLocal.div(face.xyz), normalLocal);
  n = select(
    joint.equal(6).or(joint.equal(7)),
    rotateX(n, seated.mul(-1.35), 0),
    n
  );
  n = select(
    left,
    rotateX(n, motion.x.add(seated.mul(1.35)), 0),
    select(right, rotateX(n, motion.x.negate().add(seated.mul(1.35)), 0), n)
  );
  n = select(
    joint.equal(2),
    rotateX(n, arms.x.add(seated.mul(0.6)), 0),
    select(joint.equal(3), rotateX(n, arms.y.add(seated.mul(0.6)), 0), n)
  );
  material.characterNormal = vec3(n.x.div(motion.z), n.y, n.z).normalize();
  return material;
}
const attributeSizes = {
  skinTone: 3,
  coatTone: 3,
  pantsTone: 3,
  accentTone: 3,
  hairTone: 3,
  faceShape: 4,
  motion: 4,
  armPose: 3,
};
function instanceGeometry(source, capacity) {
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(source.index);
  for (const [key, value] of Object.entries(source.attributes))
    geometry.setAttribute(key, value);
  geometry.boundingSphere = source.boundingSphere?.clone();
  const stride = Object.values(attributeSizes).reduce((a, b) => a + b, 0),
    buffer = new THREE.InstancedInterleavedBuffer(
      new Float32Array(capacity * stride),
      stride
    ).setUsage(THREE.DynamicDrawUsage);
  let offset = 0;
  for (const [key, size] of Object.entries(attributeSizes)) {
    geometry.setAttribute(
      key,
      new THREE.InterleavedBufferAttribute(buffer, size, offset)
    );
    offset += size;
  }
  geometry.userData.instanceBuffer = buffer;
  return geometry;
}
export function createCharacterBatch(
  parent,
  {
    capacity = 400,
    name = 'characters',
    outfits = OUTFITS,
    hairStyles = HAIR_STYLES,
  } = {}
) {
  const root = new THREE.Group();
  root.name = name;
  parent.add(root);
  const batches = new Map(),
    slots = [],
    designBatches = new WeakMap();
  for (const style of outfits) make(`body:${style}`, bodyGeometry(style));
  for (const style of hairStyles) make(`hair:${style}`, hairGeometry(style));
  function make(key, source) {
    const geometry = instanceGeometry(source, capacity),
      mesh = new THREE.InstancedMesh(geometry, characterMaterial(), capacity);
    mesh.name = `${name}/${key}`;
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
    batches.set(key, { mesh, count: 0, identities: new Array(capacity) });
  }
  const paletteColor = new THREE.Color();
  let count = 0,
    updates = 0;
  function palette(batch, slot, design) {
    if (batch.identities[slot] === design) return;
    batch.identities[slot] = design;
    for (const [key, value] of Object.entries({
      skinTone: design.skin,
      coatTone: design.coat,
      pantsTone: design.trousers,
      accentTone: design.accent,
      hairTone: design.hairColor,
    })) {
      paletteColor.setHex(value);
      batch.mesh.geometry.attributes[key].setXYZ(
        slot,
        paletteColor.r,
        paletteColor.g,
        paletteColor.b
      );
    }
    batch.mesh.geometry.attributes.faceShape.setXYZW(
      slot,
      ...design.face,
      (design.glasses ? 1 : 0) +
        (design.beard ? 2 : 0) +
        (design.bag ? 4 : 0) +
        (['police', 'federal'].includes(design.outfit) ? 8 : 0)
    );
  }
  return {
    root,
    capacity,
    begin() {
      count = 0;
      for (const b of batches.values()) b.count = 0;
    },
    write(design, pose) {
      if (count >= capacity)
        throw new Error(`${name}: character capacity exceeded`);
      const handle =
        slots[count] ?? (slots[count] = { parts: [{}, {}], design });
      handle.design = design;
      count++;
      const scale = (pose.scale ?? 1) * design.height;
      dummy.position.set(pose.x || 0, pose.y || 0, pose.z || 0);
      dummy.rotation.set(pose.tilt || 0, pose.yaw || 0, pose.roll || 0, 'YXZ');
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      matrix.copy(dummy.matrix);
      const step = pose.stride || 0,
        formal = design.outfit === 'kimono';
      let meshes = designBatches.get(design);
      if (!meshes) {
        meshes = [
          batches.get(`body:${design.outfit}`),
          batches.get(`hair:${design.hair}`),
        ];
        if (meshes.some((b) => !b)) throw new Error('Unknown character mesh');
        designBatches.set(design, meshes);
      }
      for (let part = 0; part < meshes.length; part++) {
        const b = meshes[part];
        const slot = b.count++;
        b.mesh.setMatrixAt(slot, matrix);
        palette(b, slot, design);
        b.mesh.geometry.attributes.motion.setXYZW(
          slot,
          step * (formal ? 0.42 : 1),
          pose.seated ? 1 : 0,
          design.build,
          pose.visible === false ? 0 : 1
        );
        b.mesh.geometry.attributes.armPose.setXYZ(
          slot,
          pose.armLeft ?? -step * 0.7,
          pose.armRight ?? step * 0.7,
          pose.hideArms ? 1 : 0
        );
        handle.parts[part].batch = b;
        handle.parts[part].slot = slot;
      }
      return handle;
    },
    end() {
      updates++;
      for (const b of batches.values()) {
        b.mesh.count = b.count;
        b.mesh.visible = b.count > 0;
        if (!b.count) continue;
        b.mesh.instanceMatrix.clearUpdateRanges();
        b.mesh.instanceMatrix.addUpdateRange(0, b.count * 16);
        b.mesh.instanceMatrix.needsUpdate = true;
        const buffer = b.mesh.geometry.userData.instanceBuffer;
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, b.count * buffer.stride);
        buffer.needsUpdate = true;
      }
    },
    pose(handle, pose = {}) {
      if (!handle) return;
      for (const { batch: b, slot } of handle.parts) {
        const a = b.mesh.geometry.attributes.armPose,
          m = b.mesh.geometry.attributes.motion;
        if (pose.hideArms !== undefined) a.setZ(slot, pose.hideArms ? 1 : 0);
        if (pose.stride !== undefined) {
          const step = pose.stride;
          m.setX(slot, step * (handle.design.outfit === 'kimono' ? 0.42 : 1));
          a.setX(slot, -step * 0.7);
          a.setY(slot, step * 0.7);
        }
        a.needsUpdate = true;
        m.needsUpdate = true;
      }
    },
    diagnostics() {
      return {
        count,
        capacity,
        drawBatches: [...batches.values()].filter((b) => b.count > 0).length,
        maxBatches: batches.size,
        updates,
      };
    },
  };
}

export function createCharacter(design, scale = 1) {
  const group = new THREE.Group();
  group.name = `person/${design.id}`;
  const batch = createCharacterBatch(group, {
    capacity: 1,
    name: design.id,
    outfits: [design.outfit],
    hairStyles: [design.hair],
  });
  batch.begin();
  // Keep accessories attached later (for example the sheathed katana) in
  // the same scaled coordinate system as the body.
  group.scale.setScalar(scale * design.height);
  const handle = batch.write(design, { scale: 1 / design.height });
  batch.end();
  group.userData.character = {
    design,
    batch,
    handle,
    scale: scale * design.height,
  };
  group.userData.personName = design.id;
  group.userData.meleeArms = [];
  return group;
}
export function animateCharacter(group, stride = 0, hideArms = false) {
  const character = group.userData.character;
  if (!character) return;
  character.batch.pose(character.handle, { stride, hideArms });
}
export function characterGeometryInventory() {
  return [...geometryCache].map(([key, g]) => ({
    key,
    vertices: g.attributes.position.count,
    triangles: g.attributes.position.count / 3,
  }));
}
