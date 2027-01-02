import * as THREE from 'three/webgpu';
import { bladePose, MELEE_LIMITS } from './melee.mjs';
import { createPoliceBaton } from './police-equipment.js';

export function createMeleePresentation({ scene, bladeGeometry }) {
  const root = new THREE.Group();
  root.name = 'katana-duel-rigs';
  scene.add(root);
  const steel = new THREE.MeshStandardMaterial({
    color: 0xc0cbd1,
    metalness: 0.72,
    roughness: 0.27,
    emissive: 0x33424d,
    emissiveIntensity: 0.14,
  });
  const grip = new THREE.MeshStandardMaterial({
    color: 0x24232b,
    roughness: 0.88,
  });
  const playerSteel = steel.clone(),
    playerGrip = grip.clone();
  const brass = new THREE.MeshStandardMaterial({
    color: 0x9c7b47,
    metalness: 0.7,
    roughness: 0.38,
  });
  const cloth = new THREE.MeshStandardMaterial({
    color: 0x25323c,
    roughness: 0.86,
  });
  const glove = new THREE.MeshStandardMaterial({
    color: 0x171d25,
    roughness: 0.9,
  });
  const armGeometry = new THREE.CylinderGeometry(0.075, 0.095, 1, 7),
    handGeometry = new THREE.SphereGeometry(0.075, 8, 6);
  const handleGeometry = new THREE.CylinderGeometry(0.043, 0.049, 0.29, 8),
    guardGeometry = new THREE.TorusGeometry(0.1, 0.014, 5, 16);
  const up = new THREE.Vector3(0, 1, 0),
    forward = new THREE.Vector3(0, 0, 1),
    v0 = new THREE.Vector3(),
    v1 = new THREE.Vector3(),
    direction = new THREE.Vector3();
  const slots = Array.from({ length: MELEE_LIMITS.maxFighters }, () => {
    const group = new THREE.Group(),
      sword = new THREE.Group(),
      katana = new THREE.Group(),
      baton = createPoliceBaton();
    group.visible = false;
    root.add(group);
    group.add(sword);
    sword.add(katana, baton);
    const blade = new THREE.Mesh(bladeGeometry, steel);
    blade.scale.set(0.68, 1.27 / 1.37, 0.58);
    blade.position.set(0, (-0.02 * 1.27) / 1.37, -0.014);
    katana.add(blade);
    const handle = new THREE.Mesh(handleGeometry, grip);
    handle.position.y = -0.16;
    katana.add(handle);
    const guard = new THREE.Mesh(guardGeometry, brass);
    guard.rotation.x = Math.PI / 2;
    katana.add(guard);
    const pommel = new THREE.Mesh(handGeometry, brass);
    pommel.scale.set(0.63, 0.3, 0.63);
    pommel.position.y = -0.31;
    katana.add(pommel);
    const armCloth = cloth.clone(),
      handSurface = glove.clone();
    const arms = [];
    for (let side = 0; side < 2; side++) {
      const upper = new THREE.Mesh(armGeometry, armCloth),
        lower = new THREE.Mesh(armGeometry, armCloth),
        hand = new THREE.Mesh(handGeometry, handSurface);
      group.add(upper, lower, hand);
      arms.push({ upper, lower, hand });
    }
    return {
      group,
      sword,
      katana,
      baton,
      blade,
      handle,
      arms,
      armCloth,
      handSurface,
      id: null,
    };
  });
  const sparkGeometry = new THREE.BoxGeometry(0.018, 0.018, 0.09),
    sparkMaterial = new THREE.MeshBasicMaterial({
      color: 0xffdca1,
      toneMapped: false,
    });
  const sparks = new THREE.InstancedMesh(sparkGeometry, sparkMaterial, 36);
  sparks.frustumCulled = false;
  root.add(sparks);
  const particles = Array.from({ length: 36 }, () => ({
      life: 0,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
    })),
    dummy = new THREE.Object3D();
  let cursor = 0;
  function impact(event) {
    if (
      !['clash', 'parry', 'block', 'guard-break', 'world'].includes(event.type)
    )
      return;
    const count = event.type === 'clash' ? 7 : event.type === 'parry' ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const particle = particles[cursor++ % particles.length],
        a = event.id * 0.7 + i * 2.4,
        speed = 1.5 + i * 0.55;
      Object.assign(particle, {
        ...event.point,
        life: 0.14 + (i % 3) * 0.045,
        vx: Math.cos(a) * speed,
        vy: 1.5 + Math.sin(a * 0.8) * 1.2,
        vz: Math.sin(a) * speed,
      });
    }
  }
  function bone(mesh, a, b) {
    v0.set(a.x, a.y, a.z);
    v1.set(b.x, b.y, b.z);
    direction.subVectors(v1, v0);
    mesh.position.copy(v0).add(v1).multiplyScalar(0.5);
    mesh.scale.y = direction.length();
    mesh.quaternion.setFromUnitVectors(up, direction.normalize());
  }
  function arm(rig, shoulder, hand, side, yaw, scale) {
    const delta = {
      x: hand.x - shoulder.x,
      y: hand.y - shoulder.y,
      z: hand.z - shoulder.z,
    };
    const upperLength = 0.45 * scale,
      lowerLength = 0.44 * scale;
    const distance = Math.max(0.01, Math.hypot(delta.x, delta.y, delta.z)),
      d = Math.min(upperLength + lowerLength - 0.01, distance);
    const dir = {
      x: delta.x / distance,
      y: delta.y / distance,
      z: delta.z / distance,
    };
    const raw = {
      x: Math.cos(yaw) * side * 0.4,
      y: -1,
      z: -Math.sin(yaw) * side * 0.4,
    };
    const projection = raw.x * dir.x + raw.y * dir.y + raw.z * dir.z;
    const bend = {
      x: raw.x - dir.x * projection,
      y: raw.y - dir.y * projection,
      z: raw.z - dir.z * projection,
    };
    const normal = Math.max(0.001, Math.hypot(bend.x, bend.y, bend.z));
    const along = (upperLength ** 2 - lowerLength ** 2 + d * d) / (2 * d),
      height = Math.sqrt(Math.max(0, upperLength ** 2 - along * along));
    const elbow = {
      x: shoulder.x + dir.x * along + (bend.x / normal) * height,
      y: shoulder.y + dir.y * along + (bend.y / normal) * height,
      z: shoulder.z + dir.z * along + (bend.z / normal) * height,
    };
    bone(rig.upper, shoulder, elbow);
    bone(rig.lower, elbow, hand);
    rig.hand.position.set(hand.x, hand.y, hand.z);
  }
  function update(fighters, time, dt, showPlayer = true, playerDraw = 1) {
    for (const slot of slots) slot.group.visible = false;
    let used = 0;
    for (const f of fighters) {
      if (
        !f.enabled ||
        f.health <= 0 ||
        (f.id === 'player' && !showPlayer) ||
        (f.id !== 'player' &&
          (!f.armed || (!f.aggressive && !f.attack && !f.guard)))
      )
        continue;
      const slot = slots[used++];
      if (!slot) break;
      slot.id = f.id;
      const isBaton = f.weapon === 'baton';
      slot.baton.visible = isBaton;
      slot.katana.visible = !isBaton;
      slot.blade.material = f.id === 'player' ? playerSteel : steel;
      slot.handle.material = f.id === 'player' ? playerGrip : grip;
      if (f.id === 'player') {
        playerSteel.color.setHex(f.bladeColor ?? 0xc0cbd1);
        playerGrip.color.setHex(f.bladeGrip ?? 0x24232b);
      }
      slot.armCloth.color.setHex(f.appearance?.coat ?? 0x25323c);
      slot.handSurface.color.setHex(
        f.appearance && !f.appearance.gloves ? f.appearance.skin : 0x171d25
      );
      const bodyScale = f.visualScale || 1,
        bodyWidth = f.appearance?.build || 1;
      for (const a of slot.arms) {
        a.upper.scale.x =
          a.upper.scale.z =
          a.lower.scale.x =
          a.lower.scale.z =
            bodyWidth *
            (f.appearance && ['kimono', 'haori'].includes(f.appearance.outfit)
              ? 1.5
              : 1);
      }
      slot.group.visible = true;
      const pose = bladePose(f, time);
      let base = pose.base,
        tip = pose.tip;
      // The same rig travels from the hip to its ready pose. It never swaps
      // to a differently sized view-model when the draw animation finishes.
      if (f.id === 'player' && playerDraw < 1) {
        const t = Math.max(0, playerDraw),
          lower = 1 - t * t * (3 - 2 * t),
          c = Math.cos(f.yaw),
          s = Math.sin(f.yaw);
        base = {
          x: base.x + (c * 0.25 + s * 0.3) * lower,
          y: base.y - 0.7 * lower,
          z: base.z + (-s * 0.25 + c * 0.3) * lower,
        };
        direction
          .set(
            pose.tip.x - pose.base.x,
            pose.tip.y - pose.base.y,
            pose.tip.z - pose.base.z
          )
          .normalize();
        v0.set(c * 0.25 + s, -0.6, -s * 0.25 + c).normalize();
        direction.lerp(v0, lower).normalize().multiplyScalar(1.27);
        tip = {
          x: base.x + direction.x,
          y: base.y + direction.y,
          z: base.z + direction.z,
        };
      }
      v0.set(base.x, base.y, base.z);
      v1.set(tip.x, tip.y, tip.z);
      direction.subVectors(v1, v0).normalize();
      slot.sword.position.copy(v0);
      slot.sword.quaternion.setFromUnitVectors(up, direction);
      slot.sword.rotateY(f.yaw);
      const axis = { x: direction.x, y: direction.y, z: direction.z };
      for (let index = 0; index < 2; index++) {
        const side = index === 0 ? 1 : -1,
          offset = index === 0 ? 0.085 : 0.245;
        const hand = {
          x: base.x - axis.x * offset,
          y: base.y - axis.y * offset,
          z: base.z - axis.z * offset,
        };
        if (isBaton && index === 1 && !f.guard) {
          // One-handed baton cuts; the free hand stays in a protective stance.
          hand.x = f.x - Math.cos(f.yaw) * 0.3 - Math.sin(f.yaw) * 0.25;
          hand.y = f.y + 1.28;
          hand.z = f.z + Math.sin(f.yaw) * 0.3 - Math.cos(f.yaw) * 0.25;
        }
        if (f.id === 'player' && index === 1 && playerDraw < 1) {
          const t = Math.max(0, Math.min(1, (playerDraw - 0.35) / 0.65)),
            grasp = t * t * (3 - 2 * t);
          const rest = {
            x: f.x - Math.cos(f.yaw) * 0.28 - Math.sin(f.yaw) * 0.2,
            y: f.y + 0.95,
            z: f.z + Math.sin(f.yaw) * 0.28 - Math.cos(f.yaw) * 0.2,
          };
          for (const axis of ['x', 'y', 'z'])
            hand[axis] = rest[axis] + (hand[axis] - rest[axis]) * grasp;
        }
        const shoulder = {
          x:
            f.x +
            Math.cos(f.yaw) * side * 0.29 * bodyScale * bodyWidth -
            Math.sin(f.yaw) * 0.06,
          y: f.y + (f.id === 'player' ? 1.43 : 1.65 * bodyScale),
          z:
            f.z -
            Math.sin(f.yaw) * side * 0.29 * bodyScale * bodyWidth -
            Math.cos(f.yaw) * 0.06,
        };
        arm(
          slot.arms[index],
          shoulder,
          hand,
          side,
          f.yaw,
          f.id === 'player' ? 1 : 1.18 * bodyScale
        );
      }
    }
    if (!sparks.visible && !particles.some((p) => p.life > 0)) return;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.life = Math.max(0, p.life - dt);
      if (p.life > 0) {
        p.vy -= 9 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        dummy.position.set(p.x, p.y, p.z);
        direction.set(p.vx, p.vy, p.vz).normalize();
        dummy.quaternion.setFromUnitVectors(forward, direction);
        dummy.scale.setScalar(Math.min(1, p.life * 12));
      } else dummy.scale.setScalar(0);
      dummy.updateMatrix();
      sparks.setMatrixAt(i, dummy.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
    sparks.visible = particles.some((p) => p.life > 0);
  }
  function clear() {
    for (const slot of slots) slot.group.visible = false;
    for (const p of particles) p.life = 0;
    sparks.visible = false;
  }
  return {
    root,
    update,
    impact,
    clear,
    diagnostics: () => ({
      rigs: slots.length,
      visibleRigs: slots.filter((s) => s.group.visible).length,
      batonRigs: slots.filter((s) => s.group.visible && s.baton.visible).length,
      sparkCapacity: particles.length,
      activeSparks: particles.filter((p) => p.life > 0).length,
    }),
  };
}
