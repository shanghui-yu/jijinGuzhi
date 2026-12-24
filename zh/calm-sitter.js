/**
 * 持仓视界 · 静坐室卡通小行者（程序化建模，无外部模型文件）
 * 沿栈桥走来 → 合十行礼 → 在蒲团上盘腿坐下 → 跟随 4-4-6 呼吸打坐。
 */

import * as THREE from '/assets/vendor/three-0.169.0.module.min.js';

const SCALE = 1.2;
const STRIDE = 0.3; // 单步长度（角色局部坐标），步频由位移推出，脚底不打滑
const STAND_HIP = 0.5;
const ANKLE = 0.055;
const SHOULDER = new THREE.Vector3(0.165, 0.355, 0);
const HEAD = Object.freeze({ x: 0.402, y: 0.392, z: 0.395, pivot: 0.31 });

const COLORS = Object.freeze({
  skin: 0xffd2ae,
  hair: 0x231510,
  robe: 0xf3ead6,
  trim: 0x1f5a48,
  trousers: 0x5b7f93,
  accent: 0xd0603a,
  sock: 0xf8f3e6,
  wood: 0xa8743c,
});

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};
const span = (t, from, to) => smooth((t - from) / (to - from));
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const quat = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const seg = (n, detail, min = 6) => (detail === 1 ? n : Math.max(min, Math.round(n * detail)));

const skinMat = () => clay(COLORS.skin, { roughness: 0.68, emissive: 0x8a3a20, emissiveIntensity: 0.2 });

/** 哑光黏土质感 + 一圈月光轮廓，让人物从深色背景里分离出来。 */
function clay(color, extra = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, envMapIntensity: 0.55, ...extra });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float clayRim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.8);
       outgoingLight += vec3(1.0, 0.86, 0.6) * clayRim * (0.12 + 0.34 * saturate(normal.y + 0.35));
       #include <opaque_fragment>`
    );
  };
  return mat;
}

/* ---------- 四肢：每帧沿 根部-关节-末端 重建的圆管，关节处没有接缝 ---------- */

const _a = v3(0, 0, 0);
const _b = v3(0, 0, 0);
const _c = v3(0, 0, 0);
const _tan = v3(0, 0, 0);
const _prevTan = v3(0, 0, 0);
const _nrm = v3(0, 0, 0);
const _bin = v3(0, 0, 0);

class Limb {
  /** profile: [t, 半径, 是否用镶边色][]，t 相同且半径减小的环构成袖口内收 */
  constructor(profile, color, trimColor, detail = 1) {
    this.profile = profile;
    this.sides = seg(16, detail, 8);
    const rings = profile.length;
    const count = rings * (this.sides + 1);
    this.pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const col = new Float32Array(count * 3);
    const base = new THREE.Color(color);
    const trim = new THREE.Color(trimColor);
    const index = [];
    for (let i = 0; i < rings; i++) {
      const c = profile[i][2] ? trim : base;
      for (let j = 0; j <= this.sides; j++) {
        const k = i * (this.sides + 1) + j;
        c.toArray(col, k * 3);
        if (i < rings - 1 && j < this.sides) {
          const n = k + this.sides + 1;
          index.push(k, k + 1, n, n, k + 1, n + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', this.pos);
    geo.setAttribute('normal', this.nor);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, clay(0xffffff, { vertexColors: true, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }

  set(root, joint, end) {
    // 控制点略微外推，让曲线从关节附近经过；肢体伸直时自动退化为直线
    _a.addVectors(root, end).multiplyScalar(0.5);
    const ctrl = _b.copy(joint).addScaledVector(_c.subVectors(joint, _a), 0.6);
    const p = this.pos.array;
    const n = this.nor.array;
    let o = 0;
    for (let i = 0; i < this.profile.length; i++) {
      const [t, r] = this.profile[i];
      const u = 1 - t;
      _a.set(0, 0, 0).addScaledVector(root, u * u).addScaledVector(ctrl, 2 * u * t).addScaledVector(end, t * t);
      _tan.set(0, 0, 0).addScaledVector(root, -2 * u).addScaledVector(ctrl, 2 * (u - t)).addScaledVector(end, 2 * t).normalize();
      if (i === 0) {
        _nrm.set(Math.abs(_tan.x) < 0.8 ? 1 : 0, 0, Math.abs(_tan.x) < 0.8 ? 0 : 1);
      } else {
        // 平行移动上一环的法向，避免相邻环之间扭转
        _bin.crossVectors(_prevTan, _tan);
        const s = _bin.length();
        if (s > 1e-5) _nrm.applyAxisAngle(_bin.divideScalar(s), Math.asin(Math.min(1, s)));
      }
      _nrm.addScaledVector(_tan, -_nrm.dot(_tan)).normalize();
      _bin.crossVectors(_tan, _nrm);
      _prevTan.copy(_tan);
      const lip = i > 0 && this.profile[i - 1][0] >= t;
      for (let j = 0; j <= this.sides; j++) {
        const ang = (j / this.sides) * Math.PI * 2;
        const cx = Math.cos(ang);
        const cy = Math.sin(ang);
        const rx = _nrm.x * cx + _bin.x * cy;
        const ry = _nrm.y * cx + _bin.y * cy;
        const rz = _nrm.z * cx + _bin.z * cy;
        p[o] = _a.x + rx * r;
        p[o + 1] = _a.y + ry * r;
        p[o + 2] = _a.z + rz * r;
        n[o] = lip ? _tan.x : rx;
        n[o + 1] = lip ? _tan.y : ry;
        n[o + 2] = lip ? _tan.z : rz;
        o += 3;
      }
    }
    this.pos.needsUpdate = true;
    this.nor.needsUpdate = true;
  }
}

/** 两段骨骼求解关节位置；目标超出长度时把末端拉回可及范围。 */
function solveJoint(root, end, len, pole, out) {
  const dir = _a.subVectors(end, root);
  let dist = dir.length();
  dir.divideScalar(dist || 1);
  const max = len * 1.996;
  if (dist > max) {
    dist = max;
    end.copy(root).addScaledVector(dir, dist);
  }
  const h = Math.sqrt(Math.max(0, len * len - dist * dist * 0.25));
  const perp = _b.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  return out.copy(root).addScaledVector(dir, dist * 0.5).addScaledVector(perp, h);
}

/* ---------- 姿态：左右两侧用下标 0（屏幕右侧，x>0）与 1 ---------- */

function makePose(def) {
  const side = (arr) => [v3(arr[0], arr[1], arr[2]), v3(-arr[0], arr[1], arr[2])];
  const p = {
    hip: v3(...def.hip),
    pitch: def.pitch || 0,
    head: def.head || 0,
    hand: side(def.hand),
    elbow: side(def.elbow),
    foot: side(def.foot),
    knee: side(def.knee || [0.2, 0.3, 0.5]),
    kneeW: def.knee ? 1 : 0,
    handQ: [quat(...def.handRot), quat(def.handRot[0], -def.handRot[1], -def.handRot[2])],
    footQ: [quat(...def.footRot), quat(def.footRot[0], -def.footRot[1], -def.footRot[2])],
  };
  if (def.cross) {
    p.foot[0].y += def.cross;
    p.knee[0].y += def.cross * 0.4;
    p.foot[0].z += def.cross * 0.6;
  }
  if (def.stack) p.hand[0].y += def.stack; // 结印时一手叠在另一手上
  return p;
}

function mixPose(out, a, b, t) {
  out.hip.lerpVectors(a.hip, b.hip, t);
  out.pitch = lerp(a.pitch, b.pitch, t);
  out.head = lerp(a.head, b.head, t);
  out.kneeW = lerp(a.kneeW, b.kneeW, t);
  for (let i = 0; i < 2; i++) {
    out.hand[i].lerpVectors(a.hand[i], b.hand[i], t);
    out.elbow[i].lerpVectors(a.elbow[i], b.elbow[i], t);
    out.foot[i].lerpVectors(a.foot[i], b.foot[i], t);
    out.knee[i].lerpVectors(a.knee[i], b.knee[i], t);
    out.handQ[i].slerpQuaternions(a.handQ[i], b.handQ[i], t);
    out.footQ[i].slerpQuaternions(a.footQ[i], b.footQ[i], t);
  }
  return out;
}

/** 手的位置以髋部为原点（随躯干前倾）；脚与膝的位置以角色根部为原点。 */
function createPoses(seatY, seatZ) {
  const hipY = seatY + 0.115;
  const seated = {
    hip: [0, hipY, seatZ],
    foot: [-0.12, seatY + 0.075, seatZ + 0.34],
    footRot: [0.25, -1.35, 0],
    knee: [0.43, seatY + 0.105, seatZ + 0.2],
    cross: 0.055,
  };
  const armsDown = { hand: [0.31, 0.02, 0.05], handRot: [Math.PI, 0, 0.12], elbow: [0.5, 0, -1] };
  const palms = { hand: [0.026, 0.215, 0.235], handRot: [0.12, 0, 0], elbow: [1, -0.75, 0] };
  const feet = { foot: [0.1, ANKLE, 0], footRot: [0, 0.16, 0] };
  return {
    stand: makePose({ hip: [0, STAND_HIP, 0], ...armsDown, ...feet }),
    greet: makePose({ hip: [0, STAND_HIP, 0], ...palms, ...feet }),
    bow: makePose({ hip: [0, STAND_HIP - 0.005, -0.03], pitch: 0.4, head: 0.26, ...palms, ...feet }),
    crouch: makePose({
      hip: [0, 0.36, seatZ * 0.55], pitch: 0.42, head: -0.22,
      hand: [0.27, 0.16, 0.3], handRot: [1.5, 0, 0], elbow: [1, -0.3, -0.4],
      foot: [0.13, ANKLE, seatZ * 0.25], footRot: [0, 0.3, 0],
    }),
    rest: makePose({ ...seated, head: 0.02, hand: [0.335, 0.15, 0.2], handRot: [Math.PI / 2 + 0.35, Math.PI / 2, 0], elbow: [1, -0.1, -0.7] }),
    zen: makePose({ ...seated, head: 0.1, hand: [0.085, 0.13, 0.275], handRot: [-0.25, 0, Math.PI / 2 - 0.12], elbow: [1, -0.1, -0.35], stack: 0.022 }),
    thanks: makePose({ ...seated, pitch: 0.12, head: 0.14, ...palms }),
  };
}

/* ---------- 头部 ---------- */

function headPoint(az, el, scale = 1) {
  const ce = Math.cos(el);
  const dy = Math.sin(el);
  const cheek = Math.exp(-(((dy + 0.36) / 0.34) ** 2));
  return v3(
    Math.sin(az) * ce * HEAD.x * (1 + 0.045 * cheek) * scale,
    dy * HEAD.y * (dy < 0 ? 0.95 : 1) * scale,
    Math.cos(az) * ce * HEAD.z * (1 + 0.035 * cheek) * scale
  );
}

/** 以 (方位角, 仰角) 为参数的闭合曲面，接缝放在脑后。 */
function sphereShell(cols, rows, pointAt) {
  const pos = [];
  const index = [];
  for (let i = 0; i <= rows; i++) {
    const el = (0.5 - i / rows) * Math.PI;
    for (let j = 0; j <= cols; j++) {
      const az = (j / cols) * Math.PI * 2 - Math.PI;
      const p = pointAt(az, el);
      pos.push(p.x, p.y, p.z);
      if (i < rows && j < cols) {
        const k = i * (cols + 1) + j;
        const n = k + cols + 1;
        index.push(k, n, k + 1, n, n + 1, k + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** 发际线：额前三绺圆弧刘海，鬓角下收到耳前，脑后到颈部。 */
function hairline(az) {
  const a = Math.abs(az);
  const fringe = 0.47 - 0.17 * Math.abs(Math.cos(az * 3.1));
  const temple = lerp(fringe, -0.2, span(a, 0.82, 1.12));
  return lerp(temple, -0.72, span(a, 1.35, 1.75));
}

function hairMask(az, el) {
  // 除以斜率得到到发际线的近似垂直距离，鬓角处的边缘才不会出现锯齿
  const slope = (hairline(az + 0.01) - hairline(az - 0.01)) / 0.02;
  return span((el - hairline(az)) / Math.hypot(1, slope), -0.035, 0.05);
}

function hairPoint(az, el) {
  const mask = hairMask(az, el);
  const strands = 0.008 * Math.cos(az * 20) * Math.cos(el) * mask;
  return headPoint(az, el, lerp(0.94, 1.085, mask) + strands);
}

function onFace(mesh, az, el, lift = 0) {
  const p = headPoint(az, el);
  const n = v3(p.x / HEAD.x ** 2, p.y / HEAD.y ** 2, p.z / HEAD.z ** 2).normalize();
  mesh.position.copy(p).addScaledVector(n, lift);
  mesh.quaternion.setFromUnitVectors(v3(0, 0, 1), n);
  return mesh;
}

function arcMesh(radius, tube, sweep, mat, detail = 1) {
  const geo = new THREE.TorusGeometry(radius, tube, seg(8, detail, 4), seg(24, detail), sweep);
  geo.rotateZ(-Math.PI / 2 - sweep / 2); // 开口朝上的“U”，原点在弧底
  geo.translate(0, radius, 0);
  return new THREE.Mesh(geo, mat);
}

function createHead(blushTex, detail = 1, hair = 'knot') {
  const group = new THREE.Group();
  const skull = new THREE.Group();
  skull.position.y = HEAD.pivot;
  group.add(skull);

  const skin = skinMat();
  const ink = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.22, envMapIntensity: 0.8 });
  const line = new THREE.MeshBasicMaterial({ color: 0x3a2119 });

  const face = new THREE.Mesh(sphereShell(seg(64, detail), seg(48, detail), (az, el) => headPoint(az, el)), skin);
  face.userData.isFace = true;
  face.castShadow = true;
  face.receiveShadow = true;
  skull.add(face);

  for (const s of [1, -1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.075, seg(20, detail), seg(16, detail)), skin);
    ear.scale.set(0.5, 1, 0.8);
    ear.position.set(s * 0.435, -0.06, 0.02);
    skull.add(ear);
  }

  // 发型：'knot' 顶髻与木簪，'buns' 左右双髻，'monk' 光头与额上六戒疤
  const bun = new THREE.Group();
  if (hair === 'monk') {
    const scarMat = clay(0x8c5a3c, { roughness: 0.85 });
    const scarGeo = new THREE.SphereGeometry(0.011, seg(10, detail), seg(8, detail));
    for (const el of [0.5, 0.62]) {
      for (const az of [-0.13, 0, 0.13]) {
        const dot = onFace(new THREE.Mesh(scarGeo, scarMat), az, el, 0.001);
        dot.scale.set(1, 1, 0.45);
        skull.add(dot);
      }
    }
  } else {
    const hairMat = clay(COLORS.hair, { roughness: 0.6, envMapIntensity: 0.3 });
    const hairDetail = detail === 1 ? 1 : detail * 0.85;
    const hairCols = seg(200, hairDetail);
    const hairRows = seg(140, hairDetail);
    const hairMesh = new THREE.Mesh(sphereShell(hairCols, hairRows, hairPoint), hairMat);
    hairMesh.userData.hairGrid = { cols: hairCols, rows: hairRows };
    hairMesh.castShadow = true;
    skull.add(hairMesh);

    if (hair === 'buns') {
      bun.position.set(0, 0.295, -0.048);
      bun.rotation.x = -0.12;
      const tieMat = clay(COLORS.accent);
      const sideBallGeo = sphereShell(seg(36, detail), seg(24, detail), (az, el) => {
        const r = 0.108 + 0.005 * Math.cos(az * 5 + el * 5);
        return v3(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r * 0.92, Math.cos(az) * Math.cos(el) * r);
      });
      const sideTieGeo = new THREE.TorusGeometry(0.068, 0.024, seg(10, detail, 4), seg(26, detail));
      for (const s of [1, -1]) {
        const side = new THREE.Group();
        side.position.set(s * 0.305, 0, 0);
        side.rotation.z = -s * 0.78;
        const sideBall = new THREE.Mesh(sideBallGeo, hairMat);
        sideBall.position.y = 0.095;
        sideBall.castShadow = true;
        const sideTie = new THREE.Mesh(sideTieGeo, tieMat);
        sideTie.position.y = 0.015;
        sideTie.rotation.x = Math.PI / 2;
        side.add(sideBall, sideTie);
        bun.add(side);
      }
      skull.add(bun);
    } else {
      bun.position.set(0, HEAD.y + 0.045, -0.05);
      bun.rotation.x = -0.12;
      const ball = new THREE.Mesh(sphereShell(seg(72, detail), seg(40, detail), (az, el) => {
        const r = 0.145 + 0.007 * Math.cos(az * 5 + el * 5);
        return v3(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r * 0.86, Math.cos(az) * Math.cos(el) * r);
      }), hairMat);
      ball.position.y = 0.105;
      ball.castShadow = true;
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.03, seg(12, detail, 4), seg(32, detail)), clay(COLORS.accent));
      tie.rotation.x = Math.PI / 2;
      const pin = new THREE.Mesh(new THREE.CapsuleGeometry(0.0135, 0.42, seg(6, detail, 2), seg(12, detail)), clay(COLORS.wood, { roughness: 0.5 }));
      pin.position.y = 0.1;
      pin.rotation.z = 1.25;
      bun.add(ball, tie, pin);
      skull.add(bun);
    }
  }

  const eyes = [];
  for (const s of [1, -1]) {
    const eye = onFace(new THREE.Group(), s * 0.4, -0.13, -0.004);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, seg(28, detail), seg(20, detail)), ink);
    ball.scale.set(0.043, 0.061, 0.02);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0145, seg(12, detail), seg(10, detail)), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(0.014, 0.024, 0.017);
    const glint2 = glint.clone();
    glint2.scale.setScalar(0.5);
    glint2.position.set(-0.013, -0.022, 0.017);
    eye.add(ball, glint, glint2);
    const lid = onFace(arcMesh(0.056, 0.0082, 2.2, line, detail), s * 0.4, -0.17, 0.004);
    const lidBase = lid.quaternion.clone();
    const brow = onFace(arcMesh(0.13, 0.009, 0.62, new THREE.MeshBasicMaterial({ color: COLORS.hair }), detail), s * 0.4, 0.2, 0.001);
    brow.rotateZ(Math.PI + s * 0.08);
    const cheek = onFace(new THREE.Mesh(
      new THREE.PlaneGeometry(0.17, 0.13),
      new THREE.MeshBasicMaterial({ map: blushTex, color: 0xef6f55, transparent: true, opacity: 0.42, depthWrite: false })
    ), s * 0.66, -0.4, 0.008);
    skull.add(eye, lid, brow, cheek);
    eyes.push({ eye, lid, lidBase });
  }

  const nose = onFace(new THREE.Mesh(new THREE.SphereGeometry(0.018, seg(14, detail), seg(12, detail)), skin), 0, -0.24, 0.002);
  const mouth = onFace(arcMesh(0.036, 0.0072, 1.9, new THREE.MeshBasicMaterial({ color: 0x9a3f2c }), detail), 0, -0.4, 0.002);
  skull.add(nose, mouth);

  const flip = new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), Math.PI);
  return {
    group,
    bun,
    /** open: 0 闭眼 ~ 1 睁眼；joy: 0 平静（下弯眼线）~ 1 开心（上弯笑眼） */
    setExpression(open, joy) {
      for (const e of eyes) {
        const shut = open < 0.16;
        e.eye.visible = !shut;
        e.eye.scale.set(1 + (1 - open) * 0.12, Math.max(open, 0.1), 1);
        e.lid.visible = shut;
        e.lid.quaternion.copy(e.lidBase);
        if (joy > 0.5) e.lid.quaternion.multiply(flip);
      }
      mouth.scale.setScalar(1 + joy * 0.5);
    },
  };
}

/* ---------- 躯干 ---------- */

const TUNIC = [
  [0.0, -0.115], [0.21, -0.122], [0.292, -0.115], [0.3, -0.09], [0.272, 0.0], [0.238, 0.08],
  [0.24, 0.17], [0.238, 0.26], [0.212, 0.35], [0.155, 0.42], [0.1, 0.455], [0.0, 0.462],
];
const TUNIC_DEPTH = 0.92;

function tunicRadius(y) {
  for (let i = 3; i < TUNIC.length; i++) {
    if (y <= TUNIC[i][1]) {
      const [r0, y0] = TUNIC[i - 1];
      const [r1, y1] = TUNIC[i];
      return lerp(r0, r1, clamp01((y - y0) / (y1 - y0)));
    }
  }
  return 0.1;
}

const onTunic = (az, y, off) => {
  const r = tunicRadius(y) + off;
  return v3(Math.sin(az) * r, y, Math.cos(az) * r * TUNIC_DEPTH);
};

function createTorso(detail = 1) {
  const group = new THREE.Group();
  const robe = clay(COLORS.robe);
  const trim = clay(COLORS.trim);
  const accent = clay(COLORS.accent);

  const profile = new THREE.SplineCurve(TUNIC.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(seg(60, detail));
  profile.forEach((p) => { p.x = Math.max(0, p.x); });
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, seg(56, detail)), robe);
  body.scale.z = TUNIC_DEPTH;

  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.294, 0.014, seg(10, detail, 4), seg(64, detail)), trim);
  hem.rotation.x = Math.PI / 2;
  hem.scale.y = TUNIC_DEPTH;
  hem.position.y = -0.102;

  // 交领：左襟压右襟
  const lapel = (s, off, endAz) => {
    const pts = [[2.7, 0.44], [1.75, 0.425], [1.05, 0.385], [0.5, 0.305], [0.04, 0.2]].map(([az, y]) => onTunic(s * az, y, off));
    pts.push(onTunic(s * endAz, 0.075, -0.02));
    return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg(40, detail), 0.024, seg(10, detail, 4)), trim);
  };

  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.247, 0.25, 0.062, seg(56, detail), 1, true), accent);
  sash.scale.z = TUNIC_DEPTH;
  sash.position.y = 0.085;
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.034, seg(18, detail), seg(14, detail)), accent);
  knot.position.copy(onTunic(0.42, 0.085, 0.022));
  const tails = [0.34, 0.52].map((az, i) => {
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.075 + i * 0.02, seg(6, detail, 2), seg(12, detail)), accent);
    tail.scale.z = 0.5;
    tail.position.copy(onTunic(az, 0.025 - i * 0.012, 0.03));
    tail.rotation.z = (i ? 1 : -1) * 0.16;
    return tail;
  });

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.12, seg(24, detail)), skinMat());
  neck.position.y = 0.47;

  group.add(body, hem, lapel(-1, 0.006, -0.3), lapel(1, 0.02, -0.34), sash, knot, ...tails, neck);
  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return group;
}

function createHand(detail = 1) {
  const hand = new THREE.Group();
  const skin = skinMat();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, seg(20, detail), seg(16, detail)), skin);
  palm.scale.set(0.036, 0.078, 0.054);
  palm.position.y = 0.05;
  const thumb = new THREE.Mesh(new THREE.SphereGeometry(1, seg(14, detail), seg(12, detail)), skin);
  thumb.scale.set(0.02, 0.04, 0.02);
  thumb.position.set(0, 0.05, 0.05);
  thumb.rotation.x = 0.5;
  hand.add(palm, thumb);
  palm.castShadow = true;
  return hand;
}

function createFoot(sockMat, detail = 1) {
  const foot = new THREE.Group();
  const sock = new THREE.Mesh(new THREE.SphereGeometry(1, seg(24, detail), seg(18, detail)), sockMat);
  sock.scale.set(0.076, 0.056, 0.122);
  sock.position.set(0, -0.004, 0.042);
  sock.castShadow = true;
  sock.receiveShadow = true;
  foot.add(sock);
  return foot;
}

/* ---------- 组装与动作编排 ---------- */

const SLEEVE = [
  [0, 0.06], [0.06, 0.082], [0.2, 0.088], [0.38, 0.084], [0.55, 0.084], [0.7, 0.09], [0.82, 0.1],
  [0.9, 0.107], [0.905, 0.112, 1], [0.95, 0.115, 1], [1, 0.115, 1], [1, 0.098, 1], [0.93, 0.07, 1], [0.86, 0, 1],
];
const TROUSER = [
  [0, 0.08], [0.08, 0.104], [0.25, 0.114], [0.42, 0.116], [0.58, 0.113], [0.74, 0.106], [0.86, 0.1],
  [0.9, 0.094], [0.96, 0.082], [1, 0.07], [1, 0],
];

const GREET_SEC = 2.5;
const SIT_SEC = 1.7;
const HURRY = 2.4; // 用户在人物入座前就点了开始：加快走完，不让他等

/**
 * @param {{ path: THREE.Vector3[], seatHeight: number, blushTex: THREE.Texture, detail?: number, hair?: 'knot'|'monk'|'buns' }} opts
 *   path 最后一点是蒲团正前方的站位，蒲团中心在原点。
 */
export function createSitter({ path, seatHeight, blushTex, detail = 1, hair = 'knot' }) {
  const root = new THREE.Group();
  root.scale.setScalar(SCALE);

  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
  const pathLen = curve.getLength();
  const standAt = path[path.length - 1];
  const poses = createPoses(seatHeight / SCALE, -standAt.z / SCALE);

  const torso = createTorso(detail);
  const head = createHead(blushTex, detail, hair);
  const arms = [0, 1].map(() => new Limb(SLEEVE, COLORS.robe, COLORS.trim, detail));
  const legs = [0, 1].map(() => new Limb(TROUSER, COLORS.trousers, COLORS.trim, detail));
  const hands = [createHand(detail), createHand(detail)];
  const sockMat = clay(COLORS.sock);
  const feet = [createFoot(sockMat, detail), createFoot(sockMat, detail)];
  root.add(torso, head.group, ...arms.map((l) => l.mesh), ...legs.map((l) => l.mesh), ...hands, ...feet);

  // 工作变量
  const cur = makePose({ hip: [0, 0, 0], hand: [0, 0, 0], elbow: [0, 0, 0], foot: [0, 0, 0], knee: [0, 0, 0], handRot: [0, 0, 0], footRot: [0, 0, 0] });
  const walk = makePose({ hip: [0, 0, 0], hand: [0, 0, 0], elbow: [0.5, 0, -1], foot: [0, 0, 0], handRot: [0, 0, 0], footRot: [0, 0, 0] });
  const seat = makePose({ hip: [0, 0, 0], hand: [0, 0, 0], elbow: [0, 0, 0], foot: [0, 0, 0], knee: [0, 0, 0], handRot: [0, 0, 0], footRot: [0, 0, 0] });
  const shoulder = v3(0, 0, 0);
  const hipJoint = v3(0, 0, 0);
  const wrist = v3(0, 0, 0);
  const joint = v3(0, 0, 0);
  const pole = v3(0, 0, 0);
  const tangent = v3(0, 0, 0);
  const euler = new THREE.Euler();

  let travelled = 0;
  let speed = 0;
  let afterWalk = 0; // 到达站位后的计时
  let yaw = 0;
  let zenW = 0;
  let thanksW = 0;
  let thanksT = 0;
  let floatY = 0;
  let eyeOpen = 1;
  let blinkIn = 2;
  let blinkT = 1;
  let glanceT = 0;
  let clock = 0;
  const gaze = { x: 0, y: 0 };
  const bunSway = { pos: 0, vel: 0, lastY: STAND_HIP };

  function poseWalk(amount) {
    const phase = (travelled / SCALE / (2 * STRIDE)) % 1;
    const sway = Math.sin(phase * Math.PI * 2);
    walk.hip.set(0, STAND_HIP - 0.012 + 0.02 * Math.abs(Math.cos(phase * Math.PI * 2)) * amount, 0);
    walk.pitch = 0.05 * amount;
    walk.head = -0.02 * amount;
    walk.kneeW = 0;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      const u = (phase + i * 0.5) % 1;
      let z;
      let lift = 0;
      let pitch;
      if (u < 0.5) {
        z = STRIDE * (0.5 - u * 2);
        pitch = u < 0.08 ? -0.28 * (1 - u / 0.08) : u > 0.4 ? (u - 0.4) * 4 : 0;
      } else {
        const v = (u - 0.5) * 2;
        z = STRIDE * (smooth(v) - 0.5);
        lift = 0.07 * Math.sin(Math.PI * v);
        pitch = 0.4 * (1 - v) - 0.28 * v;
      }
      walk.foot[i].set(s * 0.085, ANKLE + lift * amount, z * amount);
      walk.footQ[i].setFromEuler(euler.set(pitch * amount, s * 0.12, 0));
      const swing = Math.cos(u * Math.PI * 2) * -0.17 * amount;
      walk.hand[i].set(s * (0.31 - Math.abs(swing) * 0.15), 0.03 + Math.abs(swing) * 0.22, 0.05 + swing);
      walk.handQ[i].setFromEuler(euler.set(Math.PI - swing * 2.6, 0, s * 0.12));
    }
    return sway * amount;
  }

  function applyPose(p, breath, roll, twist, headYaw, headPitch) {
    torso.position.copy(p.hip);
    torso.rotation.set(p.pitch, twist, roll);
    // 吸气时胸口微微鼓起
    torso.scale.set(1 + 0.042 * breath, 1 + 0.028 * breath, 1 + 0.075 * breath);
    torso.updateMatrix();

    head.group.position.set(0, 0.47, 0).applyMatrix4(torso.matrix);
    head.group.rotation.set(p.pitch + p.head + headPitch, headYaw, roll * -0.6);

    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      shoulder.set(SHOULDER.x * s, SHOULDER.y + 0.012 * breath, 0).applyMatrix4(torso.matrix);
      wrist.copy(p.hand[i]).applyMatrix4(torso.matrix);
      pole.copy(p.elbow[i]);
      solveJoint(shoulder, wrist, 0.225, pole, joint);
      arms[i].set(shoulder, joint, wrist);
      hands[i].position.copy(wrist);
      hands[i].quaternion.copy(p.handQ[i]);

      hipJoint.set(0.105 * s, -0.035, -0.015).applyMatrix4(torso.matrix);
      const foot = feet[i];
      foot.position.copy(p.foot[i]);
      foot.quaternion.copy(p.footQ[i]);
      wrist.copy(p.foot[i]);
      pole.set(0.15 * s, 0, 1);
      solveJoint(hipJoint, wrist, 0.225, pole, joint);
      joint.lerp(p.knee[i], p.kneeW);
      if (p.kneeW > 0.5) wrist.copy(p.foot[i]);
      legs[i].set(hipJoint, joint, wrist);
    }
  }

  return {
    root,

    get seated() {
      return afterWalk >= GREET_SEC + SIT_SEC;
    },

    /** 0~1：蒲团被压下的程度 */
    get weight() {
      return span(afterWalk - GREET_SEC, SIT_SEC * 0.55, SIT_SEC * 0.8) * (1 - clamp01(floatY / 0.1));
    },

    setGaze(x, y) {
      gaze.x = x;
      gaze.y = y;
    },

    /** 敲钵时转头看一眼 */
    glance() {
      glanceT = 1.4;
    },

    /**
     * @param {number} dt 秒
     * @param {{ breath: number, meditating: boolean, completed: boolean }} s
     */
    update(dt, s) {
      clock += dt;
      const rate = s.meditating && !this.seated ? HURRY : 1;
      const step = dt * rate;

      // 1. 走路：靠近站位时减速
      const remain = pathLen - travelled;
      const walking = remain > 0.004;
      let roll = 0;
      let twist = 0;
      if (walking) {
        const target = Math.max(0.22, Math.min(1.02, remain * 1.7));
        speed += (target - speed) * Math.min(1, step * 6);
        travelled = Math.min(pathLen, travelled + speed * step);
        const u = travelled / pathLen;
        curve.getPointAt(u, root.position);
        curve.getTangentAt(u, tangent);
        yaw = Math.atan2(tangent.x, tangent.z);
      } else {
        afterWalk += step;
      }
      const facing = 1 - span(afterWalk, 0, 0.7);
      root.rotation.y = yaw * facing;

      // 2. 合十行礼 → 坐下
      const stride = walking ? clamp01(remain / 0.35) : 0;
      const sway = poseWalk(Math.max(stride, 0.25 * (walking ? 1 : 0)));
      roll = sway * 0.045;
      twist = sway * -0.1;
      const t = afterWalk;
      const sitT = t - GREET_SEC;
      if (sitT < 0) {
        mixPose(cur, walk, poses.stand, span(t, 0, 0.35));
        mixPose(cur, cur, poses.greet, span(t, 0.45, 0.95));
        const bow = span(t, 0.95, 1.45) - span(t, 1.7, 2.3);
        mixPose(cur, cur, poses.bow, clamp01(bow));
      } else {
        mixPose(cur, poses.greet, poses.crouch, span(sitT, 0, SIT_SEC * 0.5));
        // 落座末段带一点回弹
        const land = span(sitT, SIT_SEC * 0.42, SIT_SEC * 0.82);
        mixPose(cur, cur, poses.rest, land);
        const settle = sitT - SIT_SEC * 0.8;
        if (settle > 0 && settle < 1.2) cur.hip.y -= 0.022 * Math.exp(-settle * 5) * Math.cos(settle * 16);
      }

      // 3. 打坐：双手结印、闭眼；圆满时合十微笑并轻轻浮起
      const ease = Math.min(1, dt * 2.6);
      const seated = this.seated;
      zenW += ((seated && s.meditating ? 1 : 0) - zenW) * ease;
      thanksT = seated && s.completed ? thanksT + dt : 0;
      thanksW += ((thanksT > 0 ? 1 : 0) - thanksW) * ease;
      if (seated) {
        mixPose(seat, poses.rest, poses.zen, smooth(zenW));
        mixPose(cur, cur, seat, span(sitT, SIT_SEC, SIT_SEC + 0.25));
        mixPose(cur, cur, poses.thanks, smooth(thanksW));
        cur.pitch += 0.2 * Math.sin(Math.PI * clamp01((thanksT - 0.5) / 1.4));
      }
      floatY += ((thanksT > 1.6 ? 0.17 + Math.sin(clock * 1.5) * 0.025 : 0) - floatY) * Math.min(1, dt * 1.6);
      root.position.y = standAt.y + floatY;

      // 4. 视线、眨眼与表情
      glanceT = Math.max(0, glanceT - dt);
      const awake = (1 - zenW) * (1 - thanksW);
      const look = seated ? awake : 0;
      const glance = span(glanceT, 0, 0.35) * awake;
      const headYaw = (gaze.x * 0.42 + Math.sin(clock * 0.37) * 0.07) * look * (1 - glance) - 0.62 * glance;
      const headPitch = gaze.y * 0.16 * look * (1 - glance) + 0.2 * glance + 0.012 * Math.sin(clock * 0.9);

      blinkIn -= dt;
      if (blinkIn <= 0) {
        blinkIn = 2.2 + Math.random() * 3;
        blinkT = 0;
      }
      blinkT += dt;
      const blink = blinkT < 0.16 ? Math.abs(blinkT / 0.08 - 1) : 1;
      const greeting = span(t, 0.9, 1.1) * (1 - span(t, 2.0, 2.2));
      const wantOpen = zenW > 0.35 || thanksW > 0.35 || greeting > 0.5 ? 0 : 1;
      eyeOpen += (wantOpen - eyeOpen) * Math.min(1, dt * 7);
      head.setExpression(Math.min(eyeOpen, blink), thanksW);

      const breath = seated ? lerp(0.25 + 0.25 * Math.sin(clock * 1.3), s.breath, Math.max(zenW, thanksW)) : 0.2;
      applyPose(cur, breath, roll, twist, headYaw, headPitch);

      // 发髻随身体起伏轻轻晃
      const bodyV = (cur.hip.y - bunSway.lastY) / Math.max(dt, 0.001);
      bunSway.lastY = cur.hip.y;
      bunSway.vel += (-bunSway.pos * 180 - bunSway.vel * 11 - bodyV * 26) * dt;
      bunSway.pos = Math.max(-0.3, Math.min(0.3, bunSway.pos + bunSway.vel * dt));
      head.bun.rotation.x = -0.12 + bunSway.pos;
    },
  };
}

/* ---------- 静态打坐烘焙（供 InstancedMesh 绘制同坐人群） ---------- */

const ROBE_COLOR = new THREE.Color(COLORS.robe);
const TROUSER_COLOR = new THREE.Color(COLORS.trousers);
const BLUSH_COLOR = new THREE.Color(0xef6f55);
const CHEEK_R = headPoint(0.66, -0.4);
const CHEEK_L = headPoint(-0.66, -0.4);

function colorNear(r, g, b, c) {
  return Math.abs(r - c.r) < 1e-4 && Math.abs(g - c.g) < 1e-4 && Math.abs(b - c.b) < 1e-4;
}

/** 将闭眼结印打坐的小行者烘焙为单个带索引几何体，原点在座位中心木台表面，脸朝 +z。 */
export function bakeSitter({ hair = 'knot', detail = 0.5 } = {}) {
  const standAt = v3(0, 0, 1.0);
  const sitter = createSitter({
    path: [v3(0, 0, 1.001), standAt],
    seatHeight: 0.216,
    blushTex: null,
    detail,
    hair,
  });
  const state = { breath: 0.5, meditating: true, completed: false };
  for (let i = 0; i < 240; i++) sitter.update(0.05, state);
  sitter.root.position.copy(standAt);
  sitter.root.updateMatrixWorld(true);

  const positions = [];
  const normals = [];
  const colors = [];
  const tints = [];
  const indices = [];
  const vp = v3(0, 0, 0);
  const vn = v3(0, 0, 0);
  const normalMatrix = new THREE.Matrix3();

  sitter.root.traverseVisible((obj) => {
    if (!obj.isMesh) return;
    const mat = obj.material;
    if (!mat || mat.transparent) return;
    const geo = obj.geometry;
    const posAttr = geo && geo.getAttribute('position');
    if (!posAttr) return;
    let norAttr = geo.getAttribute('normal');
    if (!norAttr) {
      geo.computeVertexNormals();
      norAttr = geo.getAttribute('normal');
    }
    const colAttr = geo.getAttribute('color');
    const idxAttr = geo.getIndex();

    // 头发外壳剔除完全藏在脑壳内（mask 为 0）的三角形
    let hairMasks = null;
    if (obj.userData.hairGrid) {
      const { cols, rows } = obj.userData.hairGrid;
      hairMasks = new Float32Array((rows + 1) * (cols + 1));
      for (let i = 0; i <= rows; i++) {
        const el = (0.5 - i / rows) * Math.PI;
        for (let j = 0; j <= cols; j++) {
          const az = (j / cols) * Math.PI * 2 - Math.PI;
          hairMasks[i * (cols + 1) + j] = hairMask(az, el);
        }
      }
    }

    const matWorld = obj.matrixWorld;
    normalMatrix.getNormalMatrix(matWorld);
    const isFace = Boolean(obj.userData.isFace);
    const mr = mat.color ? mat.color.r : 1;
    const mg = mat.color ? mat.color.g : 1;
    const mb = mat.color ? mat.color.b : 1;
    const em = mat.emissive && mat.emissiveIntensity ? mat.emissiveIntensity * 0.6 : 0;
    const er = em ? mat.emissive.r * em : 0;
    const eg = em ? mat.emissive.g * em : 0;
    const eb = em ? mat.emissive.b * em : 0;

    const remap = new Int32Array(posAttr.count).fill(-1);
    const emit = (v) => {
      let out = remap[v];
      if (out !== -1) return out;
      out = positions.length / 3;
      remap[v] = out;

      const lx = posAttr.getX(v);
      const ly = posAttr.getY(v);
      const lz = posAttr.getZ(v);
      vp.set(lx, ly, lz).applyMatrix4(matWorld);
      positions.push(vp.x, vp.y, vp.z);

      vn.set(norAttr.getX(v), norAttr.getY(v), norAttr.getZ(v)).applyMatrix3(normalMatrix);
      if (vn.lengthSq() > 0) vn.normalize();
      else vn.set(0, 1, 0);
      normals.push(vn.x, vn.y, vn.z);

      const br = colAttr ? mr * colAttr.getX(v) : mr;
      const bg = colAttr ? mg * colAttr.getY(v) : mg;
      const bb = colAttr ? mb * colAttr.getZ(v) : mb;
      tints.push(colorNear(br, bg, bb, ROBE_COLOR) ? 1 : colorNear(br, bg, bb, TROUSER_COLOR) ? 0.45 : 0);

      let cr = br;
      let cg = bg;
      let cb = bb;
      if (isFace) {
        const d = Math.min(
          Math.hypot(lx - CHEEK_R.x, ly - CHEEK_R.y, lz - CHEEK_R.z),
          Math.hypot(lx - CHEEK_L.x, ly - CHEEK_L.y, lz - CHEEK_L.z)
        );
        const blush = (1 - smooth(d / 0.11)) * 0.4;
        if (blush > 0) {
          cr = lerp(cr, BLUSH_COLOR.r, blush);
          cg = lerp(cg, BLUSH_COLOR.g, blush);
          cb = lerp(cb, BLUSH_COLOR.b, blush);
        }
      }
      colors.push(cr + er, cg + eg, cb + eb);
      return out;
    };

    const samePos = (a, b) => {
      const dx = posAttr.getX(a) - posAttr.getX(b);
      const dy = posAttr.getY(a) - posAttr.getY(b);
      const dz = posAttr.getZ(a) - posAttr.getZ(b);
      return dx * dx + dy * dy + dz * dz < 1e-14;
    };

    const triCount = idxAttr ? idxAttr.count : posAttr.count;
    for (let t = 0; t + 2 < triCount; t += 3) {
      const ia = idxAttr ? idxAttr.getX(t) : t;
      const ib = idxAttr ? idxAttr.getX(t + 1) : t + 1;
      const ic = idxAttr ? idxAttr.getX(t + 2) : t + 2;
      if (hairMasks && hairMasks[ia] === 0 && hairMasks[ib] === 0 && hairMasks[ic] === 0) continue;
      if (samePos(ia, ib) || samePos(ib, ic) || samePos(ic, ia)) continue;
      indices.push(emit(ia), emit(ib), emit(ic));
    }
  });

  // 释放临时角色的中间几何体与材质
  const geos = new Set();
  const mats = new Set();
  sitter.root.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.geometry) geos.add(obj.geometry);
    if (Array.isArray(obj.material)) obj.material.forEach((m) => m && mats.add(m));
    else if (obj.material) mats.add(obj.material);
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());

  const baked = new THREE.BufferGeometry();
  const vCount = positions.length / 3;
  baked.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  baked.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  baked.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  baked.setAttribute('aTint', new THREE.Float32BufferAttribute(tints, 1));
  baked.setIndex(new THREE.BufferAttribute(vCount > 65535 ? new Uint32Array(indices) : new Uint16Array(indices), 1));
  baked.computeBoundingBox();
  baked.computeBoundingSphere();
  return baked;
}

/** 烘焙小人专用黏土材质：保留月光轮廓，并用实例色按 aTint 染长袍与裤子。 */
export function createBakedMaterial() {
  const mat = clay(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.vertexShader = 'attribute float aTint;\n' + shader.vertexShader.replace(
      '#include <color_vertex>',
      `#ifdef USE_INSTANCING_COLOR
        vColor = aTint > 0.0 ? instanceColor * aTint : color;
      #else
        vColor = color;
      #endif`
    );
  };
  return mat;
}
