/**
 * 持仓视界 · 静坐室同坐者：座位排布 + 批量绘制。
 * 自己永远坐在原点，镜头在 +z 方向；木台是椭圆 { a, b }（x、z 半径），前沿固定过 (0, BASE_RADIUS)。
 */

import * as THREE from '/assets/vendor/three-0.169.0.module.min.js';
import { bakeSitter, createBakedMaterial } from '/zh/calm-sitter.js?v=20261225';

export const MAX_PEERS = 35;
export const BASE_RADIUS = 1.9;

const COL = 1.8; // 同排间距
const ROW = 1.5; // 前后排间距
const BOWL = { x: -1.2, z: 0.7, clear: 1.05 };
const HAIRS = ['knot', 'monk', 'buns'];
const ROBES = ['#8fb79a', '#7f9fc0', '#c79a72', '#b08aa6', '#c9b57a', '#86a9a6'];
const RISE_SEC = 0.9;
const LEAVE_SEC = 0.6;
const NEAR_LIMIT = 16; // 超过这个人数换用更省的模型

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** 横屏往两侧坐，竖屏往后坐 */
const spreadOf = (aspect) => clamp(aspect / 1.6, 0.6, 1);

/** 座位按“先坐谁”排序：交错的弧形排，离自己近的先坐，左右交替。 */
export function planSlots(aspect) {
  const w = spreadOf(aspect);
  const seats = [];
  for (let row = 0; row < 14; row++) {
    for (let i = -8; i <= 8; i++) {
      const x = (row % 2 ? i + 0.5 : i) * COL;
      const z = -row * ROW - 0.35 * (Math.hypot(1, x / 2) - 1); // 两侧略微靠后，弧度平缓才不会挤到前排
      if (row === 0 && i === 0) continue; // 自己的位置
      if (Math.hypot(x - BOWL.x, z - BOWL.z) < BOWL.clear) continue;
      const hidden = x === 0 ? 1.5 : 0; // 正后方会被自己挡住，晚点再坐
      seats.push({ x, z, yaw: clamp(-x * 0.05, -0.3, 0.3), cost: Math.hypot(x / w, z * w) + hidden });
    }
  }
  seats.sort((p, q) => (Math.abs(p.cost - q.cost) > 1e-6 ? p.cost - q.cost : p.x - q.x));
  return seats.slice(0, MAX_PEERS).map(({ x, z, yaw }) => ({ x, z, yaw }));
}

/** 座位连同外扩 margin 的一圈是否都在木台上；返回所需的 x 半径，装不下为 Infinity。 */
function widthNeeded(seat, b, margin) {
  const cz = BASE_RADIUS - b;
  let need = 0;
  for (let k = 0; k < 16; k++) {
    const ang = (k / 16) * Math.PI * 2;
    const dz = (seat.z + Math.sin(ang) * margin - cz) / b;
    if (Math.abs(dz) >= 1) return Infinity;
    need = Math.max(need, Math.abs(seat.x + Math.cos(ang) * margin) / Math.sqrt(1 - dz * dz));
  }
  return need;
}

/** 能容纳所有座位的最小椭圆木台 */
export function deckFor(seats) {
  let best = { a: BASE_RADIUS, b: BASE_RADIUS };
  if (!seats.length) return best;
  let bestArea = Infinity;
  for (let b = BASE_RADIUS; b < 18; b += 0.05) {
    let a = BASE_RADIUS;
    for (const seat of seats) a = Math.max(a, widthNeeded(seat, b, 0.95));
    if (a * b < bestArea) {
      bestArea = a * b;
      best = { a, b };
    }
  }
  return best;
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

const easeOutBack = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/**
 * @param {{ deckY: number, cushionGeometry: THREE.BufferGeometry, cushionMaterial: THREE.Material }} opts
 */
export function createCrowd({ deckY, cushionGeometry, cushionMaterial }) {
  const group = new THREE.Group();
  const bodyMat = createBakedMaterial();
  const placeholder = new THREE.BufferGeometry();
  const instanced = (geo, mat) => {
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_PEERS);
    mesh.count = 0;
    mesh.visible = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const bodies = HAIRS.map(() => {
    const mesh = instanced(placeholder, bodyMat);
    mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    return mesh;
  });
  const cushions = instanced(cushionGeometry, cushionMaterial);

  const lods = {}; // 细节级别 -> 三种发型的几何体
  let lod = '';
  function useLod(name) {
    if (lod === name) return;
    lod = name;
    lods[name] ||= HAIRS.map((hair) => bakeSitter({ hair, detail: name === 'near' ? 0.6 : 0.34 }));
    bodies.forEach((mesh, i) => { mesh.geometry = lods[name][i]; });
  }

  let spread = spreadOf(1.6);
  let slots = planSlots(1.6);
  // 每个座位：key 为空表示没人；grow 0~1 是出现进度
  const seated = slots.map((s, i) => ({
    index: i, key: '', grow: 0, wait: 0, x: s.x, z: s.z, yaw: s.yaw, hair: 0, phase: 0, robe: new THREE.Color(),
  }));

  let cached = null; // { seats, deck }，座位有变化时重算
  function layout() {
    if (!cached) {
      const seats = seated.filter((p) => p.key || p.grow > 0).map((p) => ({ x: slots[p.index].x, z: slots[p.index].z }));
      cached = { seats, deck: deckFor(seats) };
    }
    return cached;
  }

  const hsl = { h: 0, s: 0, l: 0 };
  function dress(p, peer) {
    const h = hash(p.key);
    p.hair = h % 3;
    p.phase = (h % 628) / 100;
    const own = peer.avatarObj && peer.avatarObj.color;
    p.robe.set(typeof own === 'string' && own.startsWith('#') ? own : ROBES[h % ROBES.length]).getHSL(hsl);
    p.robe.setHSL(hsl.h, clamp(hsl.s * 0.45, 0.16, 0.38), 0.36 + ((h >>> 8) % 100) / 700);
  }

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const size = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  return {
    group,

    get seats() {
      return layout().seats;
    },

    get deck() {
      return layout().deck;
    },

    /** @param {{ alias?: string, avatarObj?: { color: string } }[]} list 除自己以外的同坐者 */
    setPeers(list) {
      const wanted = new Map();
      for (const peer of list.slice(0, MAX_PEERS)) {
        const name = peer.alias || '静坐行者';
        let key = name;
        for (let n = 2; wanted.has(key); n++) key = `${name}#${n}`; // 重名
        wanted.set(key, peer);
      }
      for (const p of seated) {
        if (!p.key) continue;
        if (wanted.has(p.key)) {
          wanted.delete(p.key); // 已在座的人不换位置
        } else {
          p.key = '';
          cached = null;
        }
      }
      for (const [key, peer] of wanted) {
        const p = seated.find((s) => !s.key && s.grow === 0) || seated.find((s) => !s.key);
        p.key = key;
        p.wait = p.index * 0.12;
        dress(p, peer);
        cached = null;
      }
    },

    setAspect(aspect) {
      const next = spreadOf(aspect);
      if (Math.abs(next - spread) < 1e-3) return;
      spread = next;
      slots = planSlots(aspect);
      cached = null;
    },

    /** @param {{ elapsed: number, breath: number, open: boolean, deck: { a: number, b: number } }} s */
    update(dt, s) {
      let taken = 0;
      for (const p of seated) if (p.key) taken += 1;
      if (taken && s.open) useLod(taken > NEAR_LIMIT ? 'far' : 'near');

      for (const mesh of bodies) mesh.count = 0;
      cushions.count = 0;
      const glide = Math.min(1, dt * 2);
      for (const p of seated) {
        const slot = slots[p.index];
        if (p.key) {
          // 木台扩到这里之后才落座
          const ready = p.grow > 0 || (s.open && widthNeeded(slot, s.deck.b, 0.8) <= s.deck.a);
          if (ready && p.wait > 0) p.wait -= dt;
          else if (ready) p.grow = Math.min(1, p.grow + dt / RISE_SEC);
        } else if (p.grow > 0) {
          p.grow = Math.max(0, p.grow - dt / LEAVE_SEC);
          if (p.grow === 0) cached = null;
        }
        if (p.grow === 0) {
          p.x = slot.x;
          p.z = slot.z;
          p.yaw = slot.yaw;
          continue;
        }
        p.x += (slot.x - p.x) * glide;
        p.z += (slot.z - p.z) * glide;
        p.yaw += (slot.yaw - p.yaw) * glide;

        const scale = Math.max(0.001, easeOutBack(p.grow));
        const breath = s.breath + 0.12 * Math.sin(s.elapsed * 1.1 + p.phase);
        const body = bodies[p.hair];
        pos.set(p.x, deckY, p.z);
        q.setFromAxisAngle(up, p.yaw);
        body.setMatrixAt(body.count, m.compose(pos, q, size.set(scale, scale * (1 + 0.03 * breath), scale)));
        body.setColorAt(body.count, p.robe);
        body.count += 1;
        cushions.setMatrixAt(cushions.count, m.compose(pos, q, size.set(scale, scale * 0.9, scale)));
        cushions.count += 1;
      }
      for (const mesh of group.children) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },

    dispose() {
      for (const geos of Object.values(lods)) geos.forEach((g) => g.dispose());
      placeholder.dispose();
      bodyMat.dispose();
      group.children.forEach((mesh) => mesh.dispose());
    },
  };
}
