import * as THREE from 'three/webgpu';
import { createPresenterAtlas, drawCitywireLayout, PRESENTER_ATLAS, PRESENTER_RECT } from './citywire-art.js';

// One shared layout plus one immutable, transparent expression atlas for both
// sides. Moving the atlas UVs changes uniforms; it never uploads another bitmap.
export function createCitywireScreen(root, width, height, centerY, glow) {
  const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 640;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const atlasCanvas = createPresenterAtlas();
  const atlas = new THREE.CanvasTexture(atlasCanvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.generateMipmaps = false; atlas.minFilter = THREE.LinearFilter; atlas.magFilter = THREE.LinearFilter;
  const { cell, columns, rows, gutter } = PRESENTER_ATLAS;
  atlas.repeat.set((cell - gutter * 2) / atlasCanvas.width, (cell - gutter * 2) / atlasCanvas.height);
  const screenMaterial = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  const portraitMaterial = new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false, transparent: true, depthWrite: false });
  const screenGeometry = new THREE.PlaneGeometry(width, height);
  const r = PRESENTER_RECT;
  const portraitGeometry = new THREE.PlaneGeometry(r.width / 1280 * width, r.height / 640 * height);
  const portraitX = ((r.x + r.width / 2) / 1280 - .5) * width;
  const portraitY = (.5 - (r.y + r.height / 2) / 640) * height;
  const portraits = [], faces = [];
  for (const side of [1, -1]) {
    const face = new THREE.Mesh(screenGeometry, screenMaterial);
    face.position.set(0, centerY, side * 1.08); face.rotation.y = side === 1 ? 0 : Math.PI;
    const portrait = new THREE.Mesh(portraitGeometry, portraitMaterial);
    portrait.position.set(portraitX, portraitY, .025);
    face.add(portrait); root.add(face); portraits.push(portrait); faces.push(face);
    glow?.attach(face, width, height, '#8edfff');
  }
  let lastPoseAt = -Infinity, poseUpdates = 0, layoutUploads = 0;
  let pose = { mouth: 0, eyes: 0, tilt: 0, breath: 0 };
  function applyPose(next) {
    pose = next;
    atlas.offset.set((pose.mouth * cell + gutter) / (cell * columns), 1 - (pose.eyes + 1) / rows + gutter / (cell * rows));
    for (const portrait of portraits) {
      portrait.rotation.z = pose.tilt;
      portrait.position.y = portraitY + pose.breath;
    }
  }
  applyPose(pose);
  return {
    draw(elapsed, story, weather) {
      drawCitywireLayout(ctx, canvas, elapsed, story, weather);
      texture.needsUpdate = true; layoutUploads++;
    },
    animate(elapsed, performance, audioLinked) {
      if (elapsed - lastPoseAt < 1 / 12) return;
      applyPose(performance.sample(elapsed, audioLinked));
      lastPoseAt = elapsed; poseUpdates++;
    },
    diagnostics() {
      return { pose, poseUpdates, layoutUploads, atlasVersion: atlas.version, textureCount: 2,
        sharedLayout: faces[0].material.map === faces[1].material.map,
        sharedPortrait: portraits[0].material.map === portraits[1].material.map,
        frontRotation: faces[0].rotation.y, rearRotation: faces[1].rotation.y };
    },
    // Only exposed through the opt-in development harness; useful for reviewing
    // the exact shipped artwork without the oblique street-level perspective.
    preview() {
      const output = document.createElement('canvas'); output.width = 1280; output.height = 640;
      const context = output.getContext('2d'); context.drawImage(canvas, 0, 0);
      context.drawImage(atlasCanvas, pose.mouth * cell + gutter, pose.eyes * cell + gutter, cell - 2 * gutter, cell - 2 * gutter, r.x, r.y, r.width, r.height);
      return output.toDataURL('image/png');
    },
  };
}
