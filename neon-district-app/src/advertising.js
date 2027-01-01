import * as THREE from 'three/webgpu';
import { createBillboardGlowKit } from './billboard-glow.js';

// Original campaigns share immutable artwork across every street display.
// Only the selected material changes at a campaign cut; no per-frame canvas work.
export const CAMPAIGNS = Object.freeze([
  {
    id: 'aster',
    brand: 'ASTER',
    line: 'Made for\nthe long way.',
    detail: 'WEATHERWEAR / COLLECTION 09',
    image: 'fashion',
    bg: '#123eb0',
    ink: '#f2f0e8',
    face: 'sans',
    imageY: 0.23,
  },
  {
    id: 'sol',
    brand: 'SOL',
    line: 'A little\nafterglow.',
    detail: 'CITRUS SODA / SERVED COLD',
    image: 'drink',
    bg: '#ed521c',
    ink: '#fff3d3',
    face: 'sans',
    imageY: 0.38,
  },
  {
    id: 'baba',
    brand: 'BABA’S',
    line: 'Good nights\nstart here.',
    detail: 'NIGHT KITCHEN / LOWER GRID',
    image: 'food',
    bg: '#360d20',
    ink: '#ffe8bc',
    face: 'serif',
    imageY: 0.64,
  },
  {
    id: 'vanta',
    brand: 'VANTA',
    line: 'Your own\nquiet.',
    detail: 'SILENCE 01 / PERSONAL AUDIO',
    image: 'audio',
    bg: '#d9d5cc',
    ink: '#181b1b',
    face: 'sans',
    imageY: 0.4,
  },
  {
    id: 'kitsune',
    brand: 'KITSUNE',
    line: 'One more\nbowl.',
    detail: 'RAMEN CLUB / OPEN ALL NIGHT',
    image: 'food',
    bg: '#eedbb6',
    ink: '#8b2428',
    face: 'serif',
    imageY: 0.62,
  },
  {
    id: 'void',
    brand: 'VOID RADIO',
    line: '99.7',
    detail: 'OLD SIGNAL / LATE FREQUENCIES',
    bg: '#d6ed40',
    ink: '#18211b',
    face: 'sans',
  },
  {
    id: 'loop',
    brand: 'CITY LOOP',
    line: 'The night\nis connected.',
    detail: 'PUBLIC TRANSIT / FOLLOW ENTRANCE A',
    bg: '#e9e5da',
    ink: '#193a47',
    face: 'sans',
  },
  {
    id: 'reserve',
    brand: 'CIVIC RESERVE',
    line: 'Room to\nthink ahead.',
    detail: 'FEDERAL DISTRICT / PRIVATE BANKING',
    bg: '#203d35',
    ink: '#e4d9bd',
    face: 'serif',
  },
]);
const FORMATS = Object.freeze({
  landscape: [1024, 512],
  portrait: [512, 1024],
  square: [640, 640],
  ribbon: [1024, 256],
});
export function advertisingFormat(ratio) {
  return ratio >= 3.1
    ? 'ribbon'
    : ratio >= 1.45
      ? 'landscape'
      : ratio >= 0.72
        ? 'square'
        : 'portrait';
}
export function campaignPlaylist(theme = 'default') {
  const lists = {
    food: ['baba', 'sol', 'kitsune', 'baba'],
    japan: ['kitsune', 'aster', 'baba', 'kitsune'],
    luxury: ['reserve', 'aster', 'vanta', 'reserve'],
    data: ['vanta', 'void', 'aster', 'sol'],
    biotech: ['aster', 'vanta', 'reserve', 'loop'],
    news: ['loop', 'void', 'reserve', 'sol'],
    mobility: ['loop', 'sol', 'aster', 'vanta'],
    nightlife: ['void', 'kitsune', 'sol', 'aster'],
    music: ['void', 'vanta', 'aster', 'sol'],
    default: ['sol', 'aster', 'vanta', 'loop'],
  };
  return lists[theme] || lists.default;
}

function cover(ctx, image, x, y, w, h, anchorY = 0.5) {
  const ratio = Math.max(w / image.width, h / image.height),
    sw = w / ratio,
    sh = h / ratio;
  ctx.drawImage(
    image,
    (image.width - sw) * 0.5,
    (image.height - sh) * anchorY,
    sw,
    sh,
    x,
    y,
    w,
    h
  );
}
function fittedText(ctx, text, x, y, width, size, face = 'sans', weight = 800) {
  const family =
    face === 'serif' ? 'Georgia, serif' : 'Rajdhani, Arial, sans-serif';
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > width && size > 8) {
    size -= 1;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  ctx.fillText(text, x, y);
  return size;
}
function drawPrint(ctx, canvas, ad, images) {
  const w = canvas.width,
    h = canvas.height,
    portrait = w / h < 0.72,
    square = w / h >= 0.72 && w / h < 1.45,
    ribbon = w / h >= 3.1;
  const image = images[ad.image],
    pad = w * 0.065;
  ctx.fillStyle = ad.bg;
  ctx.fillRect(0, 0, w, h);
  if (image) {
    if (portrait || square) {
      cover(ctx, image, 0, 0, w, h, ad.imageY);
      const fade = ctx.createLinearGradient(0, h * 0.46, 0, h);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(1, 'rgba(0,0,0,.86)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, w, h);
      const top = ctx.createLinearGradient(0, 0, 0, h * 0.28);
      top.addColorStop(0, 'rgba(0,0,0,.35)');
      top.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, w, h * 0.28);
    } else {
      cover(ctx, image, w * 0.51, 0, w * 0.49, h, ad.imageY);
    }
  }
  const photoFull = !!image && (portrait || square);
  ctx.fillStyle = photoFull ? '#fff7e7' : ad.ink;
  const textWidth = portrait || square || !image ? w - pad * 2 : w * 0.43;
  fittedText(
    ctx,
    ad.brand,
    pad,
    h * (portrait ? 0.095 : 0.14),
    textWidth,
    Math.min(w * 0.14, h * 0.16),
    ad.face
  );
  const lines = ad.line.split('\n');
  let size = portrait ? w * 0.135 : square ? w * 0.1 : h * 0.18;
  if (ad.id === 'void') size = portrait ? w * 0.29 : h * 0.46;
  const y = photoFull
    ? h * (portrait ? 0.78 : 0.75)
    : h * (ribbon ? 0.5 : 0.46);
  for (const [i, line] of lines.entries())
    fittedText(
      ctx,
      line,
      pad,
      y + i * size * 1.05,
      textWidth,
      size,
      ad.face,
      ad.face === 'serif' ? 400 : 800
    );
  ctx.font = `600 ${Math.max(12, Math.min(w * 0.027, h * 0.042))}px Rajdhani, Arial, sans-serif`;
  fittedText(
    ctx,
    ad.detail,
    pad,
    h * 0.94,
    w - pad * 2,
    Math.min(w * 0.027, h * 0.042),
    'sans',
    600
  );
  if (!image) {
    if (ad.id === 'loop') {
      // A simple transit roundel and route lines, like a real municipal campaign.
      const x = portrait ? w * 0.74 : w * 0.79,
        yy = h * (portrait ? 0.39 : 0.4),
        r = Math.min(w * 0.16, h * 0.19);
      ctx.strokeStyle = ad.ink;
      ctx.lineWidth = Math.max(4, r * 0.22);
      ctx.beginPath();
      ctx.arc(x, yy, r, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#dd813f', '#4f8b83', '#6078a7'][i];
        ctx.fillRect(x - r, h * 0.73 + i * 8, r * 2, 3);
      }
    } else if (ad.id === 'void') {
      ctx.fillStyle = ad.ink;
      for (let i = 0; i < 7; i++) {
        const bh = h * (0.15 + 0.025 * i);
        ctx.fillRect(w * 0.74 + i * w * 0.025, h * 0.67 - bh, w * 0.012, bh);
      }
    } else {
      ctx.strokeStyle = '#a99d7b';
      ctx.lineWidth = 2;
      const bx = w * 0.74,
        by = h * 0.29;
      for (let i = 0; i < 4; i++)
        ctx.strokeRect(
          bx + i * w * 0.035,
          by + i * h * 0.035,
          w * 0.13,
          h * 0.42
        );
    }
  }
  // Restrained panel seams and pixel rows are baked once, with no flicker/glitches.
  ctx.fillStyle = 'rgba(0,0,0,.065)';
  for (let y = 2; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  ctx.fillStyle = 'rgba(0,0,0,.10)';
  for (let x = 128; x < w; x += 128) ctx.fillRect(x, 0, 1, h);
}

export async function loadAdvertisingKit(baseURL = './assets/advertising/') {
  const glow = createBillboardGlowKit();
  const glowTints = [
    '#7c9dff',
    '#ff8f4a',
    '#ffb36f',
    '#a5dfff',
    '#ff8e69',
    '#d8ff72',
    '#9ee9ff',
    '#adffd2',
  ];
  const images = {},
    textures = new Map(),
    materials = new Map(),
    signs = new Map();
  let imageErrors = 0,
    signBytes = 0;
  await Promise.all(
    ['fashion', 'drink', 'food', 'audio'].map(async (name) => {
      const image = new Image();
      image.src = new URL(
        `${name}.webp`,
        new URL(baseURL, document.baseURI)
      ).href;
      try {
        await image.decode();
        images[name] = image;
      } catch {
        imageErrors++;
      }
    })
  );
  await document.fonts.load('800 40px Rajdhani');
  function texture(id, format = 'landscape') {
    const key = `${id}:${format}`;
    if (textures.has(key)) return textures.get(key);
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = FORMATS[format];
    drawPrint(
      canvas.getContext('2d'),
      canvas,
      CAMPAIGNS.find((a) => a.id === id) || CAMPAIGNS[0],
      images
    );
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    map.name = `campaign-${key}`;
    textures.set(key, map);
    return map;
  }
  function material(id, format) {
    const key = `${id}:${format}`;
    if (!materials.has(key)) {
      const display = new THREE.MeshBasicMaterial({
        map: texture(id, format),
        color: 0xffffff,
        toneMapped: false,
      });
      display.userData.billboardGlowTint =
        glowTints[
          Math.max(
            0,
            CAMPAIGNS.findIndex((ad) => ad.id === id)
          )
        ];
      materials.set(key, display);
      glow.material(display.userData.billboardGlowTint);
    }
    return materials.get(key);
  }
  // Prebuild the finite campaign library. Rotation never allocates a texture.
  for (const ad of CAMPAIGNS)
    for (const format of Object.keys(FORMATS)) material(ad.id, format);
  function sign(title, subtitle, accent, width = 3, height = 1) {
    const ratio = width / height,
      key = JSON.stringify([title, subtitle, accent, Math.round(ratio * 10)]);
    if (signs.has(key)) return signs.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = Math.max(128, Math.min(384, Math.round(768 / ratio)));
    const c = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height;
    const civic = /FEDERAL|CIVIC|AUTHORIZED|STAFF|REGISTRY/.test(title),
      transit = /METRO|TRANSIT|PLATFORM|ENTRANCE|EXIT/.test(
        title + ' ' + subtitle
      );
    const paper = civic || transit;
    c.fillStyle = paper ? '#e4dfcf' : '#141c21';
    c.fillRect(0, 0, w, h);
    c.fillStyle = civic ? '#203d35' : transit ? '#264b65' : accent || '#d5c2a2';
    c.fillRect(0, 0, 12, h);
    c.fillStyle = paper ? '#1d302e' : '#ede8d9';
    fittedText(
      c,
      title.toUpperCase(),
      36,
      h * 0.51,
      w - 72,
      Math.min(h * 0.37, 74),
      civic ? 'serif' : 'sans'
    );
    c.fillStyle = paper ? '#40564e' : accent || '#b8c6c4';
    fittedText(
      c,
      subtitle.toUpperCase(),
      38,
      h * 0.78,
      w - 76,
      Math.min(h * 0.13, 25),
      'sans',
      600
    );
    c.fillStyle = paper ? '#a6aea0' : '#394950';
    c.fillRect(36, h * 0.89, w - 72, 1);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    map.name = `storefront-${title}`;
    signs.set(key, map);
    signBytes += w * h * 4;
    return map;
  }
  return {
    material,
    texture,
    sign,
    glow,
    architectureMaterial(variant, tier, ratio) {
      return material(
        ['aster', 'sol', 'vanta', 'baba', 'kitsune', 'void'][
          (variant * 2 + tier) % 6
        ],
        advertisingFormat(ratio)
      );
    },
    diagnostics() {
      return {
        images: Object.keys(images),
        imageErrors,
        campaigns: CAMPAIGNS.length,
        textures: textures.size,
        materials: materials.size,
        signs: signs.size,
        signBytes,
        textureBytes: [...textures.values()].reduce(
          (n, t) => n + t.image.width * t.image.height * 4,
          0
        ),
        uploads: [...textures.values()].map((t) => t.version),
        glow: glow.diagnostics(),
      };
    },
    preview(id, format = 'landscape') {
      return texture(id, format).image.toDataURL('image/png');
    },
    dispose() {
      glow.dispose();
      for (const t of [...textures.values(), ...signs.values()]) t.dispose();
      for (const m of materials.values()) m.dispose();
    },
  };
}
