/**
 * 持仓视界 · 东方水镜 3D 静坐空间引擎
 * 月下水镜、木台、栈桥与蒲团；卡通小行者（calm-sitter.js）走来入座，跟随 4-4-6 呼吸打坐。
 * Standalone self-hosted Three.js (r169) ES module for /zh/calm.html.
 * Zero external CDN dependencies; graceful WebGL2 & reduced-motion fallback.
 */

import * as THREE from '/assets/vendor/three-0.169.0.module.min.js';
import { createSitter } from '/zh/calm-sitter.js?v=20261225';
import { createCrowd } from '/zh/calm-crowd.js?v=20261225';

const MAX_LANTERNS = 12;
const RIPPLE_SLOTS = 6;
const ACOUSTIC_WAVE_SLOTS = 3;
const MOTE_COUNT = 148;
const MAX_PIXELS = 3.6e6; // 高分屏上渲染像素的上限
const WATER_Y = 0;
const DECK_Y = 0.3;
const DECK_RADIUS = 1.9;
const CUSHION_HEIGHT = 0.24;
const WALK_ANGLE = 2.33; // 栈桥方位（x = sin, z = cos）：从木台伸向右后方的雾里
const WALK_DIR = new THREE.Vector3(Math.sin(WALK_ANGLE), 0, Math.cos(WALK_ANGLE));
const BOWL_POS = new THREE.Vector3(-1.2, DECK_Y + 0.06, 0.7);
const CAMERA_RISE = 0.36; // 人多时镜头每后退 1 米抬高多少，让后排露出来

const PALETTE = Object.freeze({
  bgDeep: 0x071e17,
  mist: 0x17463a,
  emeraldMid: 0x0e3b2e,
  goldAntique: 0xc9a227,
  goldBright: 0xf3d37a,
  paperWarm: 0xf7f5ef,
  walnut: 0x7a5231,
  straw: 0xd2ab5e,
});

function safeCall(fn, ...args) {
  if (typeof fn !== 'function') return;
  try {
    fn(...args);
  } catch (_) {
    // Isolate callback errors from the 3D render loop.
  }
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function easeInOutSine(t) {
  const x = clamp(t, 0, 1);
  return 0.5 - 0.5 * Math.cos(Math.PI * x);
}

function hashString(str) {
  const s = String(str || 'zen');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/**
 * 木台是椭圆 { a, b }（x、z 半径），前沿固定在 z = DECK_RADIUS，人多时向后、向两侧扩展。
 * 把按单人木台摆放的水面位置，换算到扩展后木台的同一方位。
 */
function toShore(deck, x, z, out) {
  const r = Math.hypot(x, z) || 1;
  out.x = x + (x / r) * (deck.a - DECK_RADIUS);
  out.z = z + (z / r - 1) * (deck.b - DECK_RADIUS);
  return out;
}

function createNoopController() {
  return {
    mode: 'fallback',
    setBreath() {},
    setSitters() {},
    triggerChimeRipple() {},
    setCompleted() {},
    setPaused() {},
    resize() {},
    dispose() {},
  };
}

function shouldUseReducedMotion(opts) {
  if (opts && typeof opts.reducedMotion === 'boolean') {
    return opts.reducedMotion;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (_) {
      return false;
    }
  }
  return false;
}

/**
 * Create a smooth radial glow CanvasTexture for halos, water reflections, and bloom sprites.
 */
function createRadialGlowTexture(stops, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    for (let i = 0; i < stops.length; i++) {
      grad.addColorStop(stops[i][0], stops[i][1]);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedurally synthesize hand-hammered antique gold textures for the singing bowl.
 */
function createHammeredGoldTextures() {
  const w = 512;
  const h = 256;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');

  if (cCtx && bCtx && rCtx) {
    // Base bronze-gold vertical patina gradient (deeper antique bronze near foot, luminous gold near rim)
    const cGrad = cCtx.createLinearGradient(0, 0, 0, h);
    cGrad.addColorStop(0.0, '#967119');
    cGrad.addColorStop(0.28, '#BC9326');
    cGrad.addColorStop(0.56, '#D9B142');
    cGrad.addColorStop(0.76, '#E8C55D');
    cGrad.addColorStop(0.88, '#C9A227');
    cGrad.addColorStop(1.0, '#A57E1D');
    cCtx.fillStyle = cGrad;
    cCtx.fillRect(0, 0, w, h);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);

    // Base roughness (darker = glossier metal, brighter = softer satin)
    const rGrad = rCtx.createLinearGradient(0, 0, 0, h);
    rGrad.addColorStop(0.0, '#626262');
    rGrad.addColorStop(0.45, '#4b4b4b');
    rGrad.addColorStop(0.74, '#363636');
    rGrad.addColorStop(0.88, '#464646');
    rGrad.addColorStop(1.0, '#5a5a5a');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(0, 0, w, h);

    // Fine lathe-turned horizontal striations
    let seed = 1337;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967295;
    };

    for (let y = 0; y < h; y += 2) {
      const alpha = 0.025 + rand() * 0.045;
      const bright = rand() > 0.5;
      cCtx.fillStyle = bright
        ? `rgba(247, 232, 174, ${alpha.toFixed(3)})`
        : `rgba(82, 58, 12, ${(alpha * 0.85).toFixed(3)})`;
      cCtx.fillRect(0, y, w, 1);

      const bVal = bright ? 138 : 118;
      bCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.16)`;
      bCtx.fillRect(0, y, w, 1);
    }

    // Artisanal hand-hammered dimples (wrapped horizontally for seamless UVs)
    for (let i = 0; i < 240; i++) {
      const cx = rand() * w;
      const cy = 18 + rand() * (h - 36);
      const rad = 5 + rand() * 11;
      const strength = 0.05 + rand() * 0.07;

      const drawDimple = (ox) => {
        const bg = bCtx.createRadialGradient(ox, cy, rad * 0.1, ox, cy, rad);
        bg.addColorStop(0, `rgba(92, 92, 92, ${(strength * 3.1).toFixed(3)})`);
        bg.addColorStop(0.72, `rgba(146, 146, 146, ${(strength * 1.4).toFixed(3)})`);
        bg.addColorStop(1, 'rgba(128, 128, 128, 0)');
        bCtx.fillStyle = bg;
        bCtx.beginPath();
        bCtx.arc(ox, cy, rad, 0, Math.PI * 2);
        bCtx.fill();

        const cg = cCtx.createRadialGradient(ox - rad * 0.18, cy - rad * 0.18, 0, ox, cy, rad);
        cg.addColorStop(0, `rgba(248, 226, 152, ${(strength * 1.2).toFixed(3)})`);
        cg.addColorStop(0.7, `rgba(128, 92, 18, ${(strength * 0.65).toFixed(3)})`);
        cg.addColorStop(1, 'rgba(201, 162, 39, 0)');
        cCtx.fillStyle = cg;
        cCtx.beginPath();
        cCtx.arc(ox, cy, rad, 0, Math.PI * 2);
        cCtx.fill();
      };

      drawDimple(cx);
      if (cx < rad) drawDimple(cx + w);
      if (cx > w - rad) drawDimple(cx - w);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  return { map, bumpMap, roughnessMap };
}

/**
 * Bake a calm warm-gold & emerald studio environment map using PMREMGenerator.
 */
function createSanctuaryEnvironment(renderer) {
  let pmrem = null;
  let envScene = null;
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0a261d);

    const panelGeo = new THREE.PlaneGeometry(1, 1);
    const sphereGeo = new THREE.SphereGeometry(1, 16, 12);

    const addLightCard = (color, intensity, pos, scale, lookAtCenter = true) => {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(panelGeo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.scale.set(scale[0], scale[1], 1);
      if (lookAtCenter) mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
    };

    // Warm zenith paper-gold softbox
    addLightCard(0xfff4d6, 2.2, [0, 7.5, 2.5], [10, 7]);
    // Warm left & right temple candle bounce cards
    addLightCard(0xf3d37a, 1.85, [-7.5, 2.6, 2.0], [7, 4.2]);
    addLightCard(0xc9a227, 1.65, [7.5, 2.2, 2.5], [7, 4.2]);
    // Back lunar gold rim card
    addLightCard(0xf7f5ef, 2.1, [0, 3.8, -8.5], [8, 4.5]);
    // Subtle emerald water reflection floor
    addLightCard(0x134a37, 1.15, [0, -5.5, 0], [18, 18]);

    // Soft overhead warm orb
    const orbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe9a8).multiplyScalar(1.9) });
    const orb = new THREE.Mesh(sphereGeo, orbMat);
    orb.position.set(2.5, 5.0, 5.5);
    orb.scale.setScalar(1.9);
    envScene.add(orb);

    const envRT = pmrem.fromScene(envScene, 0.032);

    // Clean up temporary environment scene immediately
    envScene.traverse((obj) => {
      if (obj.isMesh && obj.material) obj.material.dispose();
    });
    panelGeo.dispose();
    sphereGeo.dispose();
    pmrem.dispose();

    return envRT;
  } catch (_) {
    if (pmrem) {
      try {
        pmrem.dispose();
      } catch (__) {}
    }
    return null;
  }
}

/** 自定义着色器统一输出线性颜色，由最后一道合成负责色调映射。 */
const GLSL_COMMON = /* glsl */ `
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    return noise(p) * 0.5 + noise(p * 2.03 + 7.1) * 0.25 + noise(p * 4.1 + 3.7) * 0.125 + noise(p * 8.3 + 1.9) * 0.0625;
  }
`;

/** 夜空穹顶：地平线与雾同色，向上沉入墨绿。 */
function createSkyDome() {
  const uniforms = {
    uMist: { value: new THREE.Color(PALETTE.mist) },
    uBreath: { value: 0.25 },
    uCompleted: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform vec3 uMist;
      uniform float uBreath;
      uniform float uCompleted;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float y = max(d.y, 0.0);
        vec3 sky = mix(uMist, lin(vec3(0.030, 0.150, 0.125)), smoothstep(0.0, 0.2, y));
        sky = mix(sky, lin(vec3(0.012, 0.070, 0.066)), smoothstep(0.14, 0.62, y));
        float toMoon = max(dot(d, normalize(vec3(0.0, 0.1, -1.0))), 0.0);
        sky += lin(vec3(0.95, 0.76, 0.42)) * pow(toMoon, 30.0) * (0.12 + uBreath * 0.05 + uCompleted * 0.10);
        float cell = hash(floor(d.xy * 190.0));
        sky += vec3(0.9, 0.85, 0.7) * step(0.9975, cell) * smoothstep(0.16, 0.4, y) * 0.35;
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(70, 40, 24), mat);
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/** 初升的满月，正好落在人物身后；外圈金环随呼吸张合，是主要的呼吸指引。 */
function createMoon() {
  const uniforms = {
    uTime: { value: 0 },
    uBreath: { value: 0.25 },
    uActive: { value: 0 },
    uCompleted: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vP;
      varying float vWorldY;
      void main() {
        vP = position.xy;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorldY = w.y - modelMatrix[3].y + 4.1; // 月亮抬高时下缘仍没入水雾
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform float uTime;
      uniform float uBreath;
      uniform float uActive;
      uniform float uCompleted;
      varying vec2 vP;
      varying float vWorldY;
      void main() {
        float r = length(vP);
        float aa = fwidth(r);
        float disc = 1.0 - smoothstep(1.0 - aa * 1.5, 1.0, r);
        float maria = smoothstep(0.42, 0.7, fbm(vP * 2.1 + 4.3));
        vec3 surface = mix(lin(vec3(1.0, 0.90, 0.64)), lin(vec3(0.90, 0.70, 0.40)), maria * 0.75);
        surface *= (0.86 + 0.18 * (1.0 - r * r)) * (0.86 + uCompleted * 0.2);

        vec3 gold = lin(vec3(0.95, 0.78, 0.42));
        float halo = exp(-max(r - 1.0, 0.0) * 3.0) * (0.17 + uBreath * 0.13 + uCompleted * 0.12) * smoothstep(2.6, 1.6, r);

        // 呼吸金环：吸气张开，屏息停住，呼气收拢
        float ringR = 1.10 + uBreath * 0.34;
        float ring = exp(-pow((r - ringR) / (0.007 + aa), 2.0));
        float ringGlow = exp(-pow((r - ringR) / 0.06, 2.0)) * 0.22;
        float ringA = (ring + ringGlow) * (0.22 + uActive * 0.78);

        float alpha = max(disc, clamp(halo + ringA, 0.0, 1.0));
        vec3 col = mix(gold * (1.0 + ringA * 0.7), surface, disc);
        // 月亮下缘没入水雾
        alpha *= smoothstep(-0.2, 3.0, vWorldY);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), mat);
  mesh.scale.setScalar(5.7);
  mesh.position.set(0, 4.1, -34);
  mesh.renderOrder = -9;
  return { mesh, uniforms };
}

/** 三层水墨远山，山脚化进雾里。 */
function createMountains() {
  const group = new THREE.Group();
  const uLift = { value: 0 };
  const layers = [
    { z: -32, height: 4.2, seed: 3.1, freq: 0.10, tint: [0.115, 0.330, 0.275] },
    { z: -28, height: 3.0, seed: 11.7, freq: 0.14, tint: [0.075, 0.255, 0.205] },
    { z: -24, height: 1.9, seed: 27.4, freq: 0.19, tint: [0.042, 0.180, 0.142] },
  ];
  layers.forEach((l, i) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMist: { value: new THREE.Color(PALETTE.mist) },
        uTint: { value: new THREE.Vector3(...l.tint) },
        uSeed: { value: l.seed },
        uFreq: { value: l.freq },
        uHeight: { value: l.height },
        uLift,
      },
      vertexShader: /* glsl */ `
        uniform float uLift;
        varying vec3 vW;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          w.y += uLift;
          gl_Position = projectionMatrix * viewMatrix * w;
        }
      `,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        uniform vec3 uMist;
        uniform vec3 uTint;
        uniform float uSeed;
        uniform float uFreq;
        uniform float uHeight;
        varying vec3 vW;
        void main() {
          float x = vW.x * uFreq + uSeed;
          // 中间留出月亮升起的谷口
          float valley = mix(0.34, 1.0, smoothstep(2.0, 17.0, abs(vW.x)));
          float ridge = uHeight * valley * (0.35 + 1.25 * fbm(vec2(x, uSeed)) + 0.10 * noise(vec2(x * 9.0, 1.0)));
          float aa = fwidth(vW.y) * 1.4 + 0.015;
          float mask = smoothstep(ridge + aa, ridge - aa, vW.y);
          float depth = clamp(vW.y / max(ridge, 0.1), 0.0, 1.0);
          vec3 col = mix(uMist, lin(uTint), smoothstep(0.05, 0.95, depth));
          gl_FragColor = vec4(col, mask * smoothstep(0.0, 0.55, depth));
        }
      `,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(130, 12), mat);
    mesh.position.set(0, 5.4, l.z);
    mesh.renderOrder = -8 + i;
    group.add(mesh);
  });
  return { group, uLift };
}

/** 水面镜像：把相机翻到水下渲染一次，供水面着色器采样。 */
function createMirror() {
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const cam = new THREE.PerspectiveCamera();
  const matrix = new THREE.Matrix4();
  const look = new THREE.Vector3();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const q = new THREE.Vector4();
  const up = new THREE.Vector3(0, 1, 0);
  const coplanar = new THREE.Vector3(0, WATER_Y, 0);

  function render(renderer, scene, camera, hidden) {
    camera.updateMatrixWorld();
    camera.getWorldDirection(look).add(camera.position);
    look.y = 2 * WATER_Y - look.y;
    cam.position.set(camera.position.x, 2 * WATER_Y - camera.position.y, camera.position.z);
    cam.up.set(0, -1, 0);
    cam.lookAt(look);
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);

    matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    matrix.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

    // 斜近裁剪面：水面以下的木桩不进入倒影
    plane.setFromNormalAndCoplanarPoint(up, coplanar).applyMatrix4(cam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1;
    e[14] = clip.w;

    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    hidden.visible = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, cam);
    hidden.visible = true;
    renderer.shadowMap.autoUpdate = auto;
  }

  return { target, matrix, render };
}

/** 水镜：真实倒影 + 微波 + 钵声涟漪（每圈涟漪有自己的圆心）。 */
function createWaterMirror(mirror) {
  const geo = new THREE.PlaneGeometry(140, 140);
  geo.rotateX(-Math.PI / 2);

  const rippleAges = new Float32Array(RIPPLE_SLOTS).fill(-1);
  const rippleStrengths = new Float32Array(RIPPLE_SLOTS).fill(0);
  const rippleOrigins = Array.from({ length: RIPPLE_SLOTS }, () => new THREE.Vector3());

  const uniforms = {
    uTime: { value: 0 },
    uBreath: { value: 0.25 },
    uCompleted: { value: 0 },
    uMist: { value: new THREE.Color(PALETTE.mist) },
    uMirror: { value: mirror.target.texture },
    uMirrorMatrix: { value: mirror.matrix },
    uDeck: { value: new THREE.Vector3(0, DECK_RADIUS, DECK_RADIUS) }, // 木台中心 z、x 半径、z 半径
    uPull: { value: 0 },
    uRippleAges: { value: rippleAges },
    uRippleStrengths: { value: rippleStrengths },
    uRippleOrigins: { value: rippleOrigins },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform mat4 uMirrorMatrix;
      varying vec3 vWorldPos;
      varying vec4 vMirror;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vMirror = uMirrorMatrix * worldPos;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform float uTime;
      uniform float uBreath;
      uniform float uCompleted;
      uniform vec3 uMist;
      uniform vec3 uDeck;
      uniform float uPull;
      uniform sampler2D uMirror;
      uniform float uRippleAges[${RIPPLE_SLOTS}];
      uniform float uRippleStrengths[${RIPPLE_SLOTS}];
      uniform vec3 uRippleOrigins[${RIPPLE_SLOTS}]; // xz 圆心，y 起始半径
      varying vec3 vWorldPos;
      varying vec4 vMirror;

      void main() {
        vec2 p = vWorldPos.xz;
        // dist：到木台边缘的距离 + 单人木台半径
        vec2 fromDeck = vec2(p.x, p.y - uDeck.x);
        float dist = ${DECK_RADIUS.toFixed(1)} + (length(fromDeck / uDeck.yz) - 1.0) * min(uDeck.y, uDeck.z);
        vec2 slope = vec2(0.0);

        // 丝绸般的静水微波
        slope += cos(dot(p, vec2(0.82, 0.57)) * 1.65 - uTime * 0.44) * 0.020 * vec2(0.82, 0.57);
        slope += cos(dot(p, vec2(-0.64, 0.77)) * 2.35 - uTime * 0.36) * 0.016 * vec2(-0.64, 0.77);
        slope += cos(dot(p, vec2(0.32, -0.95)) * 3.40 - uTime * 0.52) * 0.012 * vec2(0.32, -0.95);
        slope += cos(dot(p, vec2(0.48, 0.88)) * 7.20 - uTime * 0.72) * 0.007 * vec2(0.48, 0.88);

        // 木台边随呼吸荡开的轻波
        vec2 radial = fromDeck / max(length(fromDeck), 0.001);
        slope += radial * cos(dist * 5.2 - uTime * 1.3) * (0.010 + uBreath * 0.016) * exp(-abs(dist - ${DECK_RADIUS.toFixed(1)}) * 0.55);

        float glow = 0.0;
        for (int i = 0; i < ${RIPPLE_SLOTS}; i++) {
          float age = uRippleAges[i];
          if (age < 0.0) continue;
          vec2 q = p - uRippleOrigins[i].xz;
          float r = length(q);
          float delta = r - (uRippleOrigins[i].y + age * 1.75);
          float env = exp(-age * 0.62) * smoothstep(0.0, 0.16, age) * smoothstep(6.2, 4.0, age) * min(uRippleStrengths[i], 1.35);
          float width = 0.12 + age * 0.045;
          float crest = exp(-(delta * delta) / (width * width));
          float wake = exp(-((delta + 0.42) * (delta + 0.42)) / (width * width * 1.8)) * 0.4;
          slope += q / max(r, 0.001) * (-delta * crest - (delta + 0.42) * wake) / width * 0.16 * env;
          glow += (exp(-(delta * delta) / (width * width * 0.10)) + wake * 0.25) * env;
        }

        float calmFar = smoothstep(30.0, 4.0, dist);
        slope *= calmFar;
        vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);

        // 倒影按波面偏移，并沿竖直方向轻微拉丝
        vec2 uv = vMirror.xy / vMirror.w + vec2(-slope.x, slope.y * 0.9) * 0.55;
        vec3 refl = vec3(0.0);
        for (int i = -2; i <= 2; i++) {
          refl += texture2D(uMirror, uv + vec2(0.0, float(i) * 0.0032)).rgb;
        }
        refl *= 0.2;

        vec3 deep = lin(vec3(0.020, 0.115, 0.095));
        vec3 jade = lin(vec3(0.060, 0.265, 0.210));
        vec3 body = mix(deep, jade, exp(-max(dist, 0.0) * dist * 0.03) * 0.7);
        vec3 water = mix(body, refl, clamp(0.20 + fresnel * 0.78, 0.0, 0.92));

        vec3 gold = lin(vec3(0.95, 0.76, 0.38));
        water += gold * min(glow, 1.2) * (0.42 + uCompleted * 0.2);
        water += gold * exp(-pow((dist - ${(DECK_RADIUS + 0.12).toFixed(2)}) * 2.6, 2.0)) * (0.02 + uBreath * 0.05 + uCompleted * 0.05);

        water = mix(water, uMist, smoothstep(9.0, 34.0, length(vWorldPos - cameraPosition) - 6.0 - uPull) * 0.86);
        gl_FragColor = vec4(water, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_Y;
  mesh.renderOrder = -2;
  return { mesh, uniforms, rippleAges, rippleStrengths, rippleOrigins };
}

function seededRandom(seed) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967295;
  };
}

/** 木台顶面：横铺木板的颜色与凹凸贴图。 */
function createPlankTextures() {
  const size = 1024;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  };
  const color = make();
  const bump = make();
  const c = color.getContext('2d');
  const b = bump.getContext('2d');
  const rand = seededRandom(77);
  const planks = 15;
  const h = size / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * h;
    const l = 33 + rand() * 9;
    c.fillStyle = `hsl(${25 + rand() * 6}, ${38 + rand() * 8}%, ${l}%)`;
    c.fillRect(0, y, size, h);
    b.fillStyle = '#9a9a9a';
    b.fillRect(0, y, size, h);
    for (let g = 0; g < 46; g++) {
      const gy = y + rand() * h;
      const amp = 1 + rand() * 3;
      const ph = rand() * 6;
      const dark = rand() > 0.4;
      const stroke = (ctx, style) => {
        ctx.strokeStyle = style;
        ctx.lineWidth = 0.6 + rand() * 1.2;
        ctx.beginPath();
        for (let x = 0; x <= size; x += 32) ctx.lineTo(x, gy + Math.sin(x * 0.007 + ph) * amp);
        ctx.stroke();
      };
      stroke(c, dark ? `rgba(38, 20, 10, ${0.1 + rand() * 0.16})` : `rgba(235, 190, 130, ${0.05 + rand() * 0.1})`);
      stroke(b, `rgba(60, 60, 60, ${0.1 + rand() * 0.2})`);
    }
    c.fillStyle = 'rgba(14, 8, 5, 0.85)';
    c.fillRect(0, y, size, 3);
    c.fillStyle = 'rgba(255, 220, 170, 0.14)';
    c.fillRect(0, y + 3, size, 2);
    b.fillStyle = '#000';
    b.fillRect(0, y, size, 4);
  }
  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.anisotropy = 8;
  for (const tex of [map, bumpMap]) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.center.set(0.5, 0.5);
  }
  return { map, bumpMap };
}

/** 圆形木台 + 伸进雾里的栈桥 + 桥边纸灯笼。 */
function createDeck(glowTex) {
  const group = new THREE.Group();
  const platform = new THREE.Group(); // 随人数扩展
  const bridge = new THREE.Group(); // 整体外移，始终接在木台边上
  group.add(platform, bridge);
  const { map, bumpMap } = createPlankTextures();
  const topMat = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 1.6, roughness: 0.62, metalness: 0, envMapIntensity: 0.5 });
  const wood = new THREE.MeshStandardMaterial({ color: PALETTE.walnut, roughness: 0.74, envMapIntensity: 0.45 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x3a2616, roughness: 0.8, envMapIntensity: 0.4 });
  const gold = new THREE.MeshStandardMaterial({ color: PALETTE.goldAntique, metalness: 0.85, roughness: 0.34 });

  const top = new THREE.Mesh(new THREE.CircleGeometry(DECK_RADIUS - 0.05, 96), topMat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = DECK_Y;
  const edgeProfile = [[-0.05, 0], [-0.03, 0.012], [0, 0.004], [0.022, -0.03], [0.022, -0.11], [0, -0.14], [-0.06, -0.15]];
  const edge = new THREE.Mesh(new THREE.LatheGeometry(edgeProfile.map(([r, y]) => new THREE.Vector2(DECK_RADIUS + r, y)).reverse(), 96), wood);
  edge.position.y = DECK_Y;
  const inlay = new THREE.Mesh(new THREE.TorusGeometry(DECK_RADIUS - 0.2, 0.009, 6, 128), gold);
  inlay.rotation.x = Math.PI / 2;
  inlay.position.y = DECK_Y;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(DECK_RADIUS - 0.22, DECK_RADIUS - 0.3, 0.6, 64, 1, true), darkWood);
  skirt.position.y = DECK_Y - 0.42;
  platform.add(top, edge, inlay, skirt);

  // 栈桥木板
  const rand = seededRandom(913);
  const plankCount = 48;
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(1.02, 0.05, 0.235), wood.clone(), plankCount);
  planks.material.color.set(0xffffff);
  const m = new THREE.Matrix4();
  const qRot = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const tone = new THREE.Color();
  const yAxis = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < plankCount; i++) {
    pos.copy(WALK_DIR).multiplyScalar(DECK_RADIUS + 0.04 + i * 0.262);
    pos.y = DECK_Y - 0.03 + (rand() - 0.5) * 0.008;
    qRot.setFromAxisAngle(yAxis, WALK_ANGLE + (rand() - 0.5) * 0.035);
    planks.setMatrixAt(i, m.compose(pos, qRot, one));
    planks.setColorAt(i, tone.setHSL(0.07 + rand() * 0.015, 0.38, 0.27 + rand() * 0.07));
  }
  planks.frustumCulled = false;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, plankCount * 0.262), darkWood);
  beam.position.copy(WALK_DIR).multiplyScalar(DECK_RADIUS + plankCount * 0.131);
  beam.position.y = DECK_Y - 0.09;
  beam.rotation.y = WALK_ANGLE;
  bridge.add(beam);

  // 桥桩
  const side = new THREE.Vector3(WALK_DIR.z, 0, -WALK_DIR.x);
  const postCount = 14;
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.052, 0.058, 0.9, 12), darkWood, postCount);
  for (let i = 0; i < postCount; i++) {
    const s = i % 2 ? 1 : -1;
    pos.copy(WALK_DIR).multiplyScalar(2.6 + Math.floor(i / 2) * 1.7).addScaledVector(side, s * 0.5);
    pos.y = DECK_Y - 0.36;
    posts.setMatrixAt(i, m.compose(pos, qRot.identity(), one));
  }
  posts.frustumCulled = false;
  bridge.add(planks, posts);

  // 纸灯笼
  const paper = new THREE.MeshStandardMaterial({ color: 0xffe2ae, emissive: 0xffa94a, emissiveIntensity: 1.5, roughness: 0.9 });
  const bodyPts = [[0, -0.15], [0.07, -0.15], [0.115, -0.1], [0.132, 0], [0.115, 0.1], [0.07, 0.15], [0, 0.15]].map(([r, y]) => new THREE.Vector2(r, y));
  const bodyGeo = new THREE.LatheGeometry(new THREE.SplineCurve(bodyPts).getPoints(24).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 28);
  const lamps = [[2.75, 1], [5.0, -1]].map(([r, s]) => {
    const lamp = new THREE.Group();
    lamp.position.copy(WALK_DIR).multiplyScalar(r).addScaledVector(side, s * 0.62);
    lamp.position.y = DECK_Y;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 1.75, 10), darkWood);
    pole.position.y = 0.45;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 8), darkWood);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(-0.13, 1.28, 0);
    const swing = new THREE.Group();
    swing.position.set(-0.26, 1.27, 0);
    const body = new THREE.Mesh(bodyGeo, paper);
    body.position.y = -0.23;
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.074, 0.03, 20), darkWood);
    capTop.position.y = -0.075;
    const capBottom = capTop.clone();
    capBottom.position.y = -0.385;
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.13, 10), new THREE.MeshStandardMaterial({ color: 0xc4532f, roughness: 0.9 }));
    tassel.position.y = -0.46;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa640, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.position.y = -0.23;
    halo.scale.setScalar(1.5);
    swing.add(body, capTop, capBottom, tassel, halo);
    lamp.add(pole, arm, swing);
    pole.castShadow = true;
    bridge.add(lamp);
    return swing;
  });

  for (const o of [top, edge, planks]) o.receiveShadow = true;

  const root = WALK_DIR.clone().multiplyScalar(DECK_RADIUS);
  return {
    group,
    bridge,
    lamps,
    textures: [map, bumpMap],
    setShape(deck) {
      const sx = deck.a / DECK_RADIUS;
      const sz = deck.b / DECK_RADIUS;
      platform.scale.set(sx, 1, sz);
      platform.position.z = DECK_RADIUS - deck.b;
      map.repeat.set(sx, sz);
      bumpMap.repeat.set(sx, sz);
      toShore(deck, root.x, root.z, bridge.position);
      bridge.position.x -= root.x;
      bridge.position.z -= root.z;
    },
  };
}

/** 蒲团：一圈圈真实几何的草编绳盘成。simple 供同坐者批量使用，省去被身体挡住的内圈。 */
function createCushionGeometry(simple) {
  const pos = [];
  const col = [];
  const index = [];
  const rand = seededRandom(4021);
  const straw = new THREE.Color(PALETTE.straw);
  const binding = new THREE.Color(0x2f6d58);
  const c = new THREE.Color();

  const coil = (R, y, r, base) => {
    const segs = Math.max(48, Math.round(R * (simple ? 190 : 420)));
    const sides = simple ? 6 : 10;
    const twists = Math.max(6, Math.round(R * (simple ? 44 : 78)));
    const start = pos.length / 3;
    const shade = 0.9 + rand() * 0.2;
    for (let i = 0; i <= segs; i++) {
      const u = (i / segs) * Math.PI * 2;
      for (let j = 0; j <= sides; j++) {
        const v = (j / sides) * Math.PI * 2;
        const groove = Math.cos(v * 2 + u * twists);
        const rr = r * (1 + 0.17 * groove);
        const d = R + Math.cos(v) * rr;
        pos.push(Math.cos(u) * d, y + Math.sin(v) * rr, Math.sin(u) * d);
        c.copy(base).multiplyScalar(shade * (0.8 + 0.24 * groove));
        col.push(c.r, c.g, c.b);
        if (i < segs && j < sides) {
          const k = start + i * (sides + 1) + j;
          const n = k + sides + 1;
          index.push(k, k + 1, n, n, k + 1, n + 1);
        }
      }
    }
  };

  coil(0.7, 0.036, 0.038, straw);
  coil(0.735, 0.09, 0.038, straw);
  coil(0.745, 0.142, 0.036, binding);
  coil(0.715, 0.19, 0.036, straw);
  for (let R = 0.65; R > (simple ? 0.3 : 0.02); R -= 0.064) coil(R, 0.205 + 0.012 * (1 - R / 0.65), 0.036, straw);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** 自己的蒲团，坐下时会被压扁一点。 */
function createCushion(mat) {
  const group = new THREE.Group();
  const weave = new THREE.Mesh(createCushionGeometry(false), mat);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.17, 48), new THREE.MeshStandardMaterial({ color: 0x6f5426, roughness: 1 }));
  core.position.y = 0.1;
  group.add(weave, core);
  weave.castShadow = true;
  weave.receiveShadow = true;
  group.position.y = DECK_Y;
  return group;
}

/** 蒲团旁的小金钵：点击敲响。 */
function createSingingBowl(textures) {
  const group = new THREE.Group();
  group.position.copy(BOWL_POS);

  const pts = [
    [0.0, -0.50], [0.42, -0.51], [0.62, -0.49], [0.86, -0.40], [1.10, -0.22], [1.24, -0.02], [1.29, 0.17], [1.275, 0.305],
    [1.245, 0.348], [1.185, 0.358], [1.135, 0.334], [1.145, 0.19], [1.07, -0.03], [0.88, -0.22], [0.56, -0.32], [0.0, -0.34],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const profile = new THREE.SplineCurve(pts).getPoints(64);
  profile.forEach((p) => { p.x = Math.max(0, p.x); });

  const bowlMat = new THREE.MeshStandardMaterial({
    color: 0xf4dc92,
    map: textures.map,
    bumpMap: textures.bumpMap,
    bumpScale: 0.6,
    roughnessMap: textures.roughnessMap,
    metalness: 0.86,
    roughness: 0.9,
    emissive: new THREE.Color(0x6c4c0b),
    emissiveIntensity: 0.2,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(profile, 72), bowlMat);
  bowl.scale.setScalar(0.2);
  bowl.position.y = 0.155;
  bowl.castShadow = true;

  const pad = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 18), new THREE.MeshStandardMaterial({ color: 0xa8452a, roughness: 0.85, envMapIntensity: 0.5 }));
  pad.scale.set(0.27, 0.06, 0.27);
  pad.castShadow = true;
  pad.receiveShadow = true;

  const mallet = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.36, 8, 16), new THREE.MeshStandardMaterial({ color: 0x8a5a2e, roughness: 0.6 }));
  mallet.rotation.set(Math.PI / 2, 0, 1.0);
  mallet.position.set(0.34, -0.03, 0.22);
  mallet.castShadow = true;

  const waves = [];
  const waveGeo = new THREE.TorusGeometry(0.26, 0.004, 8, 80);
  for (let i = 0; i < ACOUSTIC_WAVE_SLOTS; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: PALETTE.goldBright, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const mesh = new THREE.Mesh(waveGeo, mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.visible = false;
    group.add(mesh);
    waves.push({ mesh, mat, age: -1, strength: 0 });
  }

  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 16, 12),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
  );
  hitMesh.position.y = 0.14;
  group.add(pad, bowl, mallet, hitMesh);
  return { group, bowl, bowlMat, waves, hitMesh };
}

/** 木台上随呼吸张合的光晕，与月亮外的金环同步。 */
function createBreathAura() {
  const uniforms = { uBreath: { value: 0.25 }, uActive: { value: 0 }, uCompleted: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() {
        vP = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform float uBreath;
      uniform float uActive;
      uniform float uCompleted;
      varying vec2 vP;
      void main() {
        float r = length(vP);
        float ringR = 0.80 + uBreath * 0.72;
        float ring = exp(-pow((r - ringR) * 26.0, 2.0)) + exp(-pow((r - ringR) * 6.0, 2.0)) * 0.3;
        float pool = exp(-r * r * 1.4) * 0.35;
        float a = (ring * (0.12 + uActive * 0.6) + pool * (uBreath * uActive + uCompleted)) * smoothstep(1.85, 1.6, r);
        gl_FragColor = vec4(lin(vec3(0.97, 0.80, 0.44)), a * 0.7);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = DECK_Y + 0.008;
  return { mesh, uniforms };
}

/** 木台附近的荷叶与两朵荷花。 */
function createLotusPond() {
  const group = new THREE.Group();
  const rand = seededRandom(5519);
  const padShape = new THREE.Shape();
  padShape.moveTo(0, 0);
  padShape.absarc(0, 0, 1, 0.16, Math.PI * 2 - 0.16, false);
  padShape.lineTo(0, 0);
  const padGeo = new THREE.ShapeGeometry(padShape, 28);
  padGeo.rotateX(-Math.PI / 2);
  const spots = [
    [-2.9, 1.0, 0.42], [-3.35, 0.45, 0.3], [-2.75, 1.75, 0.27], [-3.6, 1.35, 0.36], [3.3, 1.8, 0.36], [3.85, 1.4, 0.26], [2.95, 2.3, 0.24],
    [-2.5, -1.7, 0.34], [-3.0, -2.2, 0.26], [-4.6, -0.7, 0.4], [4.4, 0.4, 0.36], [4.9, -0.2, 0.26], [-5.2, 0.6, 0.28],
  ];
  const pads = new THREE.InstancedMesh(padGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, envMapIntensity: 0.6, side: THREE.DoubleSide }), spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tone = new THREE.Color();
  const anchors = []; // [对象或荷叶序号, x, z]
  spots.forEach(([x, z, r], i) => {
    q.setFromEuler(new THREE.Euler(0.02, rand() * 6.28, 0.02));
    pads.setMatrixAt(i, m.compose(new THREE.Vector3(x, WATER_Y + 0.02 + rand() * 0.008, z), q, new THREE.Vector3(r, 1, r)));
    anchors.push([i, x, z]);
    pads.setColorAt(i, tone.setHSL(0.40 + rand() * 0.04, 0.5, 0.075 + rand() * 0.05));
  });
  group.add(pads);

  const petalGeo = new THREE.SphereGeometry(1, 16, 12);
  petalGeo.scale(0.055, 0.15, 0.022);
  petalGeo.translate(0, 0.14, 0);
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xf2a498, roughness: 0.7, emissive: 0x8a2f22, emissiveIntensity: 0.3, envMapIntensity: 0.6 });
  const heartMat = new THREE.MeshStandardMaterial({ color: PALETTE.goldBright, roughness: 0.6, emissive: 0x6a4a10, emissiveIntensity: 0.6 });
  for (const [x, z, s, open] of [[-3.0, 0.72, 1.25, 1], [3.3, 1.75, 1.0, 0.72]]) {
    const flower = new THREE.Group();
    [[8, 1.05], [7, 0.66], [5, 0.3]].forEach(([n, tilt], ring) => {
      for (let i = 0; i < n; i++) {
        const petal = new THREE.Mesh(petalGeo, petalMat);
        petal.rotation.set(tilt * open, (i / n) * Math.PI * 2 + ring * 0.4, 0, 'YXZ');
        flower.add(petal);
      }
    });
    const heart = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 10), heartMat);
    heart.position.y = 0.05;
    flower.add(heart);
    flower.position.set(x, WATER_Y + 0.05, z);
    flower.scale.setScalar(s);
    group.add(flower);
    anchors.push([flower, x, z]);
  }
  pads.frustumCulled = false;

  const at = new THREE.Vector3();
  return {
    group,
    setShape(deck) {
      for (const [target, x, z] of anchors) {
        toShore(deck, x, z, at);
        if (target.isObject3D) {
          target.position.x = at.x;
          target.position.z = at.z;
        } else {
          pads.getMatrixAt(target, m);
          m.elements[12] = at.x;
          m.elements[14] = at.z;
          pads.setMatrixAt(target, m);
        }
      }
      pads.instanceMatrix.needsUpdate = true;
    },
  };
}

/** 合成：HDR 画面 + 柔光 → 色调映射、暗角、细颗粒。 */
function createPostProcess(renderer) {
  const opts = { type: THREE.HalfFloatType, depthBuffer: false };
  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const bloom = [0, 1].map(() => [new THREE.WebGLRenderTarget(4, 4, opts), new THREE.WebGLRenderTarget(4, 4, opts)]);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad);

  const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const blurMat = pass(/* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform vec2 uStep;
    uniform float uThreshold;
    vec3 tap(vec2 o) {
      vec3 c = min(texture2D(uTex, vUv + o).rgb, vec3(6.0));
      float l = max(c.r, max(c.g, c.b));
      return c * (uThreshold > 0.0 ? smoothstep(uThreshold, uThreshold * 2.2, l) : 1.0);
    }
    void main() {
      vec3 c = tap(vec2(0.0)) * 0.227;
      c += (tap(uStep * 1.385) + tap(-uStep * 1.385)) * 0.316;
      c += (tap(uStep * 3.231) + tap(-uStep * 3.231)) * 0.0703;
      gl_FragColor = vec4(c, 1.0);
    }
  `, { uTex: { value: null }, uStep: { value: new THREE.Vector2() }, uThreshold: { value: 0 } });
  const finalMat = pass(/* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform sampler2D uBloomA;
    uniform sampler2D uBloomB;
    uniform float uTime;
    void main() {
      vec3 c = texture2D(uTex, vUv).rgb;
      c += texture2D(uBloomA, vUv).rgb * 0.22 + texture2D(uBloomB, vUv).rgb * 0.30;
      vec2 d = vUv - vec2(0.5, 0.54);
      c *= 1.0 - smoothstep(0.32, 0.95, length(d * vec2(1.0, 1.1))) * 0.55;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      gl_FragColor.rgb += grain * 0.014;
    }
  `, {
    uTex: { value: main.texture },
    uBloomA: { value: bloom[0][0].texture },
    uBloomB: { value: bloom[1][0].texture },
    uTime: { value: 0 },
  });

  function blur(from, to, dx, dy, threshold) {
    blurMat.uniforms.uTex.value = from.texture;
    blurMat.uniforms.uStep.value.set(dx / to.width, dy / to.height);
    blurMat.uniforms.uThreshold.value = threshold;
    renderer.setRenderTarget(to);
    renderer.render(scene, camera);
  }

  return {
    main,
    setSize(w, h) {
      main.setSize(w, h);
      bloom.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.max(2, Math.round(w / (6 * 3 ** i))), Math.max(2, Math.round(h / (6 * 3 ** i))))));
    },
    present(time) {
      quad.material = blurMat;
      blur(main, bloom[0][1], 1, 0, 0.75);
      blur(bloom[0][1], bloom[0][0], 0, 1, 0);
      blur(bloom[0][0], bloom[1][1], 1, 0, 0);
      blur(bloom[1][1], bloom[1][0], 0, 1, 0);
      quad.material = finalMat;
      finalMat.uniforms.uTime.value = time;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    },
    dispose() {
      [main, ...bloom.flat()].forEach((t) => t.dispose());
      quad.geometry.dispose();
      blurMat.dispose();
      finalMat.dispose();
    },
  };
}

/**
 * Floating Lotus / Candle Lanterns pool representing real-time fellow sitters (up to 24).
 */
function createLanternSystem(glowTex) {
  const group = new THREE.Group();

  // Shared lotus dish geometry (flared warm cup)
  const dishCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.11, 0.008),
    new THREE.Vector2(0.21, 0.048),
    new THREE.Vector2(0.255, 0.105),
    new THREE.Vector2(0.23, 0.112),
    new THREE.Vector2(0.17, 0.052),
    new THREE.Vector2(0.0, 0.03),
  ]);
  const dishPts = dishCurve.getPoints(20);
  dishPts[0].x = 0;
  dishPts[dishPts.length - 1].x = 0;
  const dishGeo = new THREE.LatheGeometry(dishPts, 20);

  // Shared sculpted lotus petal geometry
  const petalGeo = new THREE.SphereGeometry(0.115, 8, 6);
  petalGeo.scale(0.62, 0.24, 1.32);

  // Shared warm wax candle pillar
  const candleGeo = new THREE.CylinderGeometry(0.042, 0.05, 0.105, 10);
  const candleMat = new THREE.MeshStandardMaterial({
    color: PALETTE.paperWarm,
    roughness: 0.72,
    metalness: 0.04,
    emissive: new THREE.Color(0x4b3b18),
    emissiveIntensity: 0.3,
  });

  // Shared teardrop flame geometry
  const flameCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.036, 0.03),
    new THREE.Vector2(0.032, 0.075),
    new THREE.Vector2(0.012, 0.12),
    new THREE.Vector2(0.0, 0.145),
  ]);
  const flamePts = flameCurve.getPoints(12);
  flamePts[0].x = 0;
  flamePts[flamePts.length - 1].x = 0;
  const flameGeo = new THREE.LatheGeometry(flamePts, 10);

  const reflGeo = new THREE.PlaneGeometry(1.15, 1.15);
  reflGeo.rotateX(-Math.PI / 2);

  const warmIvory = new THREE.Color(0xeae1cc);
  const selfGold = new THREE.Color(0xf3d78a);
  const accentScratch = new THREE.Color();

  const slots = [];
  for (let i = 0; i < MAX_LANTERNS; i++) {
    const holder = new THREE.Group();
    holder.visible = false;

    const body = new THREE.Group();
    holder.add(body);

    const lotusMat = new THREE.MeshStandardMaterial({
      color: warmIvory.clone(),
      roughness: 0.42,
      metalness: 0.22,
      emissive: new THREE.Color(0x523b0d),
      emissiveIntensity: 0.24,
    });

    const dish = new THREE.Mesh(dishGeo, lotusMat);
    body.add(dish);

    // 6 graceful radial lotus petals framing the candle
    for (let p = 0; p < 6; p++) {
      const ang = (p / 6) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, lotusMat);
      petal.position.set(Math.cos(ang) * 0.195, 0.068, Math.sin(ang) * 0.195);
      petal.rotation.set(0, -ang + Math.PI * 0.5, 0);
      petal.rotateX(-0.34);
      body.add(petal);
    }

    const candle = new THREE.Mesh(candleGeo, candleMat);
    candle.position.y = 0.08;
    body.add(candle);

    // Crisp luminous warm-paper candle flame rendered cleanly before additive halo
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xfff8e8,
      toneMapped: false,
      fog: false,
    });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.y = 0.132;
    body.add(flame);

    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xe3a838,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.y = 0.21;
    halo.scale.set(1.05, 1.05, 1);
    body.add(halo);

    // Water-surface reflection stays flat on the water mirror (never clips while lotus rocks)
    const reflMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xd99c2b,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const waterRefl = new THREE.Mesh(reflGeo, reflMat);
    waterRefl.position.y = 0.018;
    holder.add(waterRefl);

    group.add(holder);

    slots.push({
      holder,
      body,
      lotusMat,
      flame,
      flameMat,
      halo,
      haloMat,
      waterRefl,
      reflMat,
      active: false,
      presence: 0,
      isSelf: false,
      radius: 5.0,
      angle: 0,
      phase: i * 1.17,
      targetScale: 1.0,
    });
  }

  function applySitters(rawSitters) {
    const input = Array.isArray(rawSitters) ? rawSitters : [];
    const normalized = [];
    let selfEntry = null;

    for (let i = 0; i < input.length; i++) {
      const item = input[i];
      if (!item || typeof item !== 'object') continue;
      if (item.isSelf && !selfEntry) {
        selfEntry = item;
      } else {
        normalized.push(item);
      }
    }

    // Always keep at least the user's own calm lantern lit even in solo mode (0-1 sitters).
    if (!selfEntry) {
      selfEntry = { alias: 'self', isSelf: true };
    }

    const activeList = [selfEntry, ...normalized.slice(0, MAX_LANTERNS - 1)];
    const goldenAngle = 2.399963229728653;
    const BRIDGE_GAP = 0.45;

    for (let i = 0; i < MAX_LANTERNS; i++) {
      const slot = slots[i];
      if (i < activeList.length) {
        const s = activeList[i];
        const isSelf = Boolean(s.isSelf);
        const h = hashString(s.alias || `sitter-${i}`);

        slot.active = true;
        slot.isSelf = isSelf;

        if (isSelf) {
          // Place user's own lantern gently closer & warmer on the water right beside the deck
          slot.radius = 2.7;
          slot.angle = 1.25 + (h - 0.5) * 0.16;
          slot.targetScale = 1.24;
          slot.lotusMat.color.copy(selfGold);
          slot.lotusMat.emissive.setHex(0x7c5812);
          slot.lotusMat.emissiveIntensity = 0.38;
          slot.haloMat.color.setHex(PALETTE.goldBright);
          slot.reflMat.color.setHex(PALETTE.goldBright);
        } else {
          // Distribute fellow sitters smoothly across two outer water mirror rings
          const peerIdx = i - 1;
          const outerRing = peerIdx >= 10;
          const baseRadius = outerRing ? 6.25 + ((peerIdx - 10) % 4) * 0.58 : 4.25 + (peerIdx % 4) * 0.42;
          slot.radius = baseRadius + (h - 0.5) * 0.36;
          // Spread around the lake, leaving a gap so no lantern drifts through the boardwalk
          const turn = ((peerIdx * goldenAngle + h * 0.65) / (Math.PI * 2)) % 1;
          slot.angle = WALK_ANGLE + BRIDGE_GAP + turn * (Math.PI * 2 - BRIDGE_GAP * 2);
          slot.targetScale = outerRing ? 0.86 : 0.96;

          slot.lotusMat.color.copy(warmIvory);
          if (s.avatarObj && typeof s.avatarObj.color === 'string') {
            try {
              accentScratch.set(s.avatarObj.color);
              slot.lotusMat.color.lerp(accentScratch, 0.2);
            } catch (_) {
              // Keep warm ivory on unparseable color string
            }
          }
          slot.lotusMat.emissive.setHex(0x4b360b);
          slot.lotusMat.emissiveIntensity = 0.22;
          slot.haloMat.color.setHex(PALETTE.goldAntique);
          slot.reflMat.color.setHex(PALETTE.goldAntique);
        }
        slot.phase = h * Math.PI * 2 + i * 0.7;
      } else {
        slot.active = false;
      }
    }
  }

  function update(elapsed, dt, breathLevel, completedLevel, deck) {
    const selfTurn = Math.min(0.55, (Math.max(deck.a, deck.b) - DECK_RADIUS) * 0.2); // 木台变大时自己的灯留在前方
    for (let i = 0; i < MAX_LANTERNS; i++) {
      const slot = slots[i];
      const targetPresence = slot.active ? 1 : 0;
      slot.presence += (targetPresence - slot.presence) * Math.min(1, dt * 2.8);

      if (slot.presence < 0.01 && !slot.active) {
        slot.holder.visible = false;
        continue;
      }

      slot.holder.visible = true;

      // Gentle meditative sway (self lantern sways softly in front arc so it never drifts out of sight)
      let ang;
      if (slot.isSelf) {
        ang = slot.angle - selfTurn + Math.sin(elapsed * 0.14 + slot.phase) * 0.1;
      } else {
        ang = slot.angle + Math.sin(elapsed * 0.05 + slot.phase) * 0.09;
      }

      const r = slot.radius + Math.sin(elapsed * 0.35 + slot.phase) * 0.08;
      const x = Math.sin(ang) * r;
      const z = Math.cos(ang) * r;
      const bob = Math.sin(elapsed * 1.05 + slot.phase) * 0.018 + Math.cos(elapsed * 0.65 + slot.phase * 1.4) * 0.010;

      toShore(deck, x, z, slot.holder.position);
      slot.body.position.y = 0.024 + bob;
      slot.body.rotation.x = Math.sin(elapsed * 0.9 + slot.phase) * 0.042;
      slot.body.rotation.z = Math.cos(elapsed * 0.8 + slot.phase * 1.2) * 0.042;
      slot.body.rotation.y = ang * 0.3 + elapsed * 0.05;

      const s = slot.targetScale * (0.35 + 0.65 * easeInOutSine(slot.presence));
      slot.holder.scale.setScalar(s);

      // Gentle candle flame breath & flicker
      const flicker =
        1.0 +
        Math.sin(elapsed * 4.3 + slot.phase * 2.1) * 0.07 +
        Math.sin(elapsed * 7.1 + slot.phase * 3.7) * 0.045;
      const breathGlow = 1.0 + breathLevel * 0.16 + completedLevel * 0.22;

      slot.flame.scale.set(
        0.95 + flicker * 0.06,
        (0.92 + flicker * 0.12) * (slot.isSelf ? 1.12 : 1.0),
        0.95 + flicker * 0.06
      );

      const haloBase = slot.isSelf ? 1.18 : 1.05;
      const haloScale = haloBase * flicker * breathGlow;
      slot.halo.scale.set(haloScale, haloScale, 1);
      slot.haloMat.opacity = clamp((slot.isSelf ? 0.46 : 0.42) * slot.presence * (0.9 + breathLevel * 0.14 + completedLevel * 0.12), 0, 0.80);

      const reflScale = (slot.isSelf ? 1.32 : 1.12) * (0.95 + 0.08 * flicker);
      slot.waterRefl.scale.set(reflScale, 1, reflScale);
      slot.reflMat.opacity = clamp((slot.isSelf ? 0.36 : 0.28) * slot.presence * breathGlow, 0, 0.58);
    }
  }

  // Initialize solo self lantern immediately so the sanctuary is serene from frame 1
  applySitters([]);

  return { group, applySitters, update };
}

/**
 * Soft rising golden incense / firefly motes drifting serenely above the water mirror.
 */
function createIncenseMotes(pixelRatio) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(MOTE_COUNT * 3);
  const seeds = new Float32Array(MOTE_COUNT);
  const sizes = new Float32Array(MOTE_COUNT);
  const speeds = new Float32Array(MOTE_COUNT);

  let s = 42019;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967295;
  };

  for (let i = 0; i < MOTE_COUNT; i++) {
    // Concentrate gently around bowl & water mirror without cluttering center sightline
    const isNearBowl = i < 42;
    const radius = isNearBowl ? 0.9 + rand() * 2.4 : 2.2 + Math.pow(rand(), 0.72) * 8.6;
    const angle = rand() * Math.PI * 2;
    const height = rand();

    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = height;
    positions[i * 3 + 2] = Math.sin(angle) * radius;

    seeds[i] = rand();
    sizes[i] = isNearBowl ? 4.2 + rand() * 5.2 : 3.2 + rand() * 6.0;
    speeds[i] = 0.032 + rand() * 0.048;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

  const uniforms = {
    uTime: { value: 0 },
    uBreath: { value: 0.25 },
    uCompleted: { value: 0 },
    uPixelRatio: { value: pixelRatio },
  };

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aSize;
      attribute float aSpeed;

      uniform float uTime;
      uniform float uBreath;
      uniform float uPixelRatio;

      varying float vAlpha;
      varying float vWarmth;

      void main() {
        float cycle = fract(position.y + uTime * aSpeed * (0.9 + uBreath * 0.25));
        float y = 0.12 + cycle * 5.2;

        float swirl = uTime * (0.12 + aSeed * 0.14) + aSeed * 6.283185;
        float driftR = 0.28 + cycle * 0.35;
        vec3 pos = vec3(
          position.x + cos(swirl) * driftR,
          y,
          position.z + sin(swirl * 0.85) * driftR
        );

        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPos;

        float fadeEdge = smoothstep(0.0, 0.18, cycle) * smoothstep(1.0, 0.72, cycle);
        float twinkle = 0.55 + 0.45 * sin(uTime * (1.4 + aSeed * 2.1) + aSeed * 19.0);
        vAlpha = fadeEdge * twinkle;
        vWarmth = aSeed;

        float distScale = 14.0 / max(-mvPos.z, 1.5);
        gl_PointSize = clamp(aSize * distScale * uPixelRatio, 1.8, 20.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uBreath;
      uniform float uCompleted;
      varying float vAlpha;
      varying float vWarmth;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;

        float core = exp(-(d * d) * 28.0);
        float halo = smoothstep(0.5, 0.0, d);

        vec3 colGold  = vec3(0.788, 0.635, 0.153);
        vec3 colBright = vec3(0.953, 0.827, 0.478);
        vec3 colPaper = vec3(0.969, 0.961, 0.937);

        vec3 col = mix(colGold, colBright, vWarmth);
        col = mix(col, colPaper, core * 0.68);

        float alpha = (halo * 0.48 + core * 0.52) * vAlpha * (0.48 + uBreath * 0.22 + uCompleted * 0.25);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, uniforms };
}

/**
 * Create the standalone Three.js Zen Meditation Sanctuary scene.
 *
 * @param {HTMLElement} containerEl
 * @param {{ reducedMotion?: boolean, onBowlTap?: () => void, onWebGLUnavailable?: () => void }} [opts]
 */
export function createCalmScene(containerEl, opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};

  if (
    shouldUseReducedMotion(options) ||
    !containerEl ||
    typeof window === 'undefined' ||
    typeof document === 'undefined'
  ) {
    safeCall(options.onWebGLUnavailable);
    return createNoopController();
  }

  // Probe WebGL2 cleanly first (Three.js r169 requires WebGL2; avoids noisy console errors on fallback)
  let canvas = null;
  let renderer = null;
  try {
    canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'manipulation';

    // 抗锯齿由合成前的多重采样渲染目标负责，画布本身不需要
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'default' });
    if (!gl) {
      safeCall(options.onWebGLUnavailable);
      return createNoopController();
    }
    renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  } catch (_) {
    safeCall(options.onWebGLUnavailable);
    return createNoopController();
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setClearColor(PALETTE.bgDeep, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  canvas.style.opacity = '0';
  canvas.style.transition = 'opacity 1.1s ease';
  containerEl.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(PALETTE.mist, 0.036);
  const envRT = createSanctuaryEnvironment(renderer);
  if (envRT) {
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.62;
  }

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 160);
  const cameraLookAt = new THREE.Vector3();
  const baseCamPos = new THREE.Vector3();

  // 灯光：身前暖光照亮面部并投影，身后月光勾边，灯笼照亮栈桥
  scene.add(new THREE.HemisphereLight(0xd2e6d4, 0x5a4630, 0.9));
  const keyLight = new THREE.DirectionalLight(0xffe6be, 2.5);
  keyLight.position.set(-3.6, 5.6, 5.4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  Object.assign(keyLight.shadow.camera, { left: -4.6, right: 4.6, top: 4.2, bottom: -4.2, near: 1, far: 18 });
  keyLight.shadow.bias = -0.0006;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 5;
  scene.add(keyLight, keyLight.target);
  const fillLight = new THREE.DirectionalLight(0xffd9b0, 0.75);
  fillLight.position.set(4.5, 1.6, 6);
  scene.add(fillLight);
  const moonLight = new THREE.DirectionalLight(0xffe3a8, 2.0);
  moonLight.position.set(1.6, 4.2, -8);
  scene.add(moonLight);
  const lampLight = new THREE.PointLight(0xffa24a, 2.6, 6, 1.6);
  lampLight.position.set(1.7, DECK_Y + 1.7, -2.5);

  const glowTex = createRadialGlowTexture([
    [0.0, 'rgba(255, 246, 224, 1.0)'],
    [0.24, 'rgba(242, 198, 98, 0.80)'],
    [0.56, 'rgba(204, 146, 36, 0.26)'],
    [1.0, 'rgba(204, 146, 36, 0.0)'],
  ], 128);
  const blushTex = createRadialGlowTexture([
    [0.0, 'rgba(255, 255, 255, 0.9)'],
    [0.5, 'rgba(255, 255, 255, 0.45)'],
    [1.0, 'rgba(255, 255, 255, 0.0)'],
  ], 64);
  const goldTextures = createHammeredGoldTextures();

  const sky = createSkyDome();
  const moon = createMoon();
  const mirror = createMirror();
  const water = createWaterMirror(mirror);
  const mountains = createMountains();
  const deck = createDeck(glowTex);
  deck.bridge.add(lampLight);
  const pond = createLotusPond();
  const strawMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.5 });
  const cushion = createCushion(strawMat);
  const crowd = createCrowd({ deckY: DECK_Y, cushionGeometry: createCushionGeometry(true), cushionMaterial: strawMat });
  const bowl = createSingingBowl(goldTextures);
  const aura = createBreathAura();
  const lanterns = createLanternSystem(glowTex);
  const motes = createIncenseMotes(1);
  const onWalk = (r) => WALK_DIR.clone().multiplyScalar(r).setY(DECK_Y);
  const sitter = createSitter({
    path: [
      onWalk(5.3), onWalk(3.6), onWalk(2.1),
      new THREE.Vector3(1.34, DECK_Y, -0.3),
      new THREE.Vector3(1.02, DECK_Y, 0.66),
      new THREE.Vector3(0, DECK_Y, 1.0),
    ],
    seatHeight: CUSHION_HEIGHT * 0.9,
    blushTex,
  });
  scene.add(
    sky.mesh, moon.mesh, mountains.group, water.mesh, deck.group, cushion, bowl.group,
    aura.mesh, pond.group, lanterns.group, motes.points, sitter.root, crowd.group
  );
  const post = createPostProcess(renderer);

  // Mutable animation & choreography state
  let disposed = false;
  let paused = false;
  let contextLost = false;
  let rafId = 0;
  let elapsed = 0;
  let lastNow = performance.now();

  let breathPhase = 'idle';
  let breathProgress = 0;
  let breathRunning = false;
  let breathLevel = 0.28;
  let activeLevel = 0;
  let prevBreathPhase = 'idle';

  let completedTarget = 0;
  let completedLevel = 0;
  let wasCompleted = false;

  let resonance = 0;
  let resonanceTime = 10;
  let nextRippleSlot = 0;
  let nextWaveSlot = 0;
  let lastRippleTimestamp = -1;
  let arrive = 0; // 镜头从远处缓缓推近的进度

  // 人多时：木台扩展、镜头后退
  const deckShape = { a: DECK_RADIUS, b: DECK_RADIUS };
  let fittedDeck = null; // 镜头距离是按哪一次座位安排算的
  let pull = 0;
  let pullTarget = 0;
  const fitCam = new THREE.PerspectiveCamera();
  const fitPoint = new THREE.Vector3();

  // 帧率不足时逐级降低渲染分辨率
  let quality = 1;
  let slowFrames = 0;
  let sampledFrames = 0;

  const pointerTarget = new THREE.Vector2(0, 0);
  const pointerSmooth = new THREE.Vector2(0, 0);
  const raycaster = new THREE.Raycaster();
  const ndcPoint = new THREE.Vector2();
  const bowlProj = new THREE.Vector3();
  let pointerDownInfo = null;
  let hoverCheckThrottle = 0;

  function addRipple(x, z, startRadius, strength) {
    water.rippleAges[nextRippleSlot] = 0;
    water.rippleStrengths[nextRippleSlot] = strength;
    water.rippleOrigins[nextRippleSlot].set(x, startRadius, z);
    nextRippleSlot = (nextRippleSlot + 1) % RIPPLE_SLOTS;
  }

  function rippleFromDeck(strength) {
    addRipple(0, DECK_RADIUS - deckShape.b, Math.min(deckShape.a, deckShape.b) - 0.1, strength);
  }

  function applyDeckShape() {
    const grow = Math.max(deckShape.a, deckShape.b) - DECK_RADIUS;
    const centerZ = DECK_RADIUS - deckShape.b;
    deck.setShape(deckShape);
    pond.setShape(deckShape);
    water.uniforms.uDeck.value.set(centerZ, deckShape.a, deckShape.b);
    // 投影范围跟着木台走
    const far = 1 + grow / 8.6;
    keyLight.target.position.set(0, 0, centerZ);
    keyLight.position.set(-3.6 * far, 5.6 * far, 5.4 * far + centerZ);
    const cam = keyLight.shadow.camera;
    cam.right = 4.6 + grow;
    cam.left = -cam.right;
    cam.top = 4.2 + grow;
    cam.bottom = -cam.top;
    cam.far = 18 + grow * 2;
    cam.updateProjectionMatrix();
  }

  function aimCamera(cam, distance) {
    cam.position.set(baseCamPos.x, baseCamPos.y + distance * CAMERA_RISE, baseCamPos.z + distance);
    cam.lookAt(cameraLookAt.x, cameraLookAt.y, cameraLookAt.z - distance * 0.3);
  }

  /** 找到能把所有人都装进画面的最近距离：左右不出框，头顶不进顶栏。 */
  function fitCrowd() {
    pullTarget = 0;
    const seats = crowd.seats;
    if (!seats.length) return;
    fitCam.copy(camera);
    const inFrame = ({ x, z }) => {
      fitPoint.set(x + Math.sign(x) * 0.8, DECK_Y + 0.3, z).project(fitCam);
      if (Math.abs(fitPoint.x) > 0.95) return false;
      return fitPoint.set(x, DECK_Y + 2.1, z).project(fitCam).y < 0.76;
    };
    for (; pullTarget < 40; pullTarget += 0.25) {
      aimCamera(fitCam, pullTarget);
      fitCam.updateMatrixWorld();
      if (seats.every(inFrame)) return;
    }
  }

  function ringBowl(intensity = 1) {
    const strength = clamp(Number.isFinite(intensity) ? intensity : 1, 0.15, 2.0);
    // Avoid visually stacking two identical ripples if onBowlTap also triggers triggerChimeRipple
    if (lastRippleTimestamp >= 0 && elapsed - lastRippleTimestamp < 0.14) return;
    lastRippleTimestamp = elapsed;
    rippleFromDeck(strength);
    const wave = bowl.waves[nextWaveSlot];
    wave.age = 0;
    wave.strength = strength;
    wave.mesh.visible = true;
    nextWaveSlot = (nextWaveSlot + 1) % ACOUSTIC_WAVE_SLOTS;
    resonance = Math.min(1.6, resonance + strength * 0.92);
    resonanceTime = 0;
    sitter.glance();
  }

  function resize() {
    if (disposed) return;
    const width = Math.max(1, containerEl.clientWidth || window.innerWidth || 1);
    const height = Math.max(1, containerEl.clientHeight || window.innerHeight || 1);
    const aspect = width / height;

    let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    pixelRatio *= Math.min(1, Math.sqrt(MAX_PIXELS / (width * height * pixelRatio * pixelRatio))) * quality;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    post.setSize(canvas.width, canvas.height);
    mirror.target.setSize(Math.ceil(canvas.width / 2), Math.ceil(canvas.height / 2));
    motes.uniforms.uPixelRatio.value = pixelRatio;

    // 竖屏拉远，保证木台与金钵完整入镜；画面主体上移，给底部操作栏让位
    const portrait = clamp((1.15 - aspect) / 0.65, 0, 1);
    camera.fov = 32 + portrait * 6;
    baseCamPos.set(0, 1.62 + portrait * 0.5, 8.7 + portrait * 2.6);
    cameraLookAt.set(0, 1.34, 0);
    camera.aspect = aspect;
    camera.setViewOffset(width, height, 0, height * (0.095 - portrait * 0.05), width, height);
    crowd.setAspect(aspect);
    fittedDeck = null;
  }

  function testBowlHit(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    ndcPoint.x = (localX / rect.width) * 2 - 1;
    ndcPoint.y = -(localY / rect.height) * 2 + 1;

    raycaster.setFromCamera(ndcPoint, camera);
    if (raycaster.intersectObject(bowl.hitMesh, false).length > 0) return true;

    // 手机上金钵较小，保证至少 34px 的点击半径
    bowlProj.copy(BOWL_POS).project(camera);
    const bowlScreenX = (bowlProj.x * 0.5 + 0.5) * rect.width;
    const bowlScreenY = (-bowlProj.y * 0.5 + 0.5) * rect.height;
    return Math.hypot(localX - bowlScreenX, localY - bowlScreenY) <= 34;
  }

  function onPointerMove(ev) {
    if (disposed) return;
    const w = Math.max(1, window.innerWidth || 1);
    const h = Math.max(1, window.innerHeight || 1);
    pointerTarget.x = clamp((ev.clientX / w) * 2 - 1, -1, 1);
    pointerTarget.y = clamp((ev.clientY / h) * 2 - 1, -1, 1);

    // Subtle pointer cursor affordance when hovering the golden bowl on desktop
    if (ev.pointerType === 'mouse' && ev.target === canvas) {
      const now = performance.now();
      if (now - hoverCheckThrottle > 60) {
        hoverCheckThrottle = now;
        canvas.style.cursor = testBowlHit(ev.clientX, ev.clientY) ? 'pointer' : 'default';
      }
    }
  }

  function onPointerLeave() {
    pointerTarget.set(0, 0);
    canvas.style.cursor = 'default';
  }

  function onCanvasPointerDown(ev) {
    if (disposed || ev.button > 0) return;
    pointerDownInfo = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, time: performance.now() };
  }

  function onCanvasPointerUp(ev) {
    if (disposed || !pointerDownInfo || ev.pointerId !== pointerDownInfo.id) return;
    const moved = Math.hypot(ev.clientX - pointerDownInfo.x, ev.clientY - pointerDownInfo.y);
    const duration = performance.now() - pointerDownInfo.time;
    pointerDownInfo = null;

    if (moved <= 14 && duration <= 650 && testBowlHit(ev.clientX, ev.clientY)) {
      ringBowl(1.0);
      safeCall(options.onBowlTap);
    }
  }

  function onContextLost(ev) {
    ev.preventDefault();
    contextLost = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function onContextRestored() {
    contextLost = false;
    lastNow = performance.now();
    if (!paused && !disposed && !rafId) {
      rafId = requestAnimationFrame(animate);
    }
  }

  // Bind listeners & ResizeObserver
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('pointerleave', onPointerLeave, { passive: true });
  canvas.addEventListener('pointerdown', onCanvasPointerDown, { passive: true });
  canvas.addEventListener('pointerup', onCanvasPointerUp, { passive: true });
  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);

  let resizeObserver = null;
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(containerEl);
  }

  resize();

  // Compute breath energy target from current phase
  function computeTargetBreath(t) {
    if (!breathRunning || breathPhase === 'idle') {
      return 0.24 + 0.16 * (0.5 - 0.5 * Math.cos(t * 0.72));
    }
    if (breathPhase === 'inhale') return 0.06 + easeInOutSine(breathProgress) * 0.94;
    if (breathPhase === 'hold') return 1.0;
    return 1.0 - easeInOutSine(breathProgress) * 0.94;
  }

  function stepFrame(dt) {
    elapsed += dt;

    breathLevel += (computeTargetBreath(elapsed) - breathLevel) * Math.min(1, dt * 4.5);
    activeLevel += ((breathRunning ? 1 : 0) - activeLevel) * Math.min(1, dt * 1.6);
    completedLevel += (completedTarget - completedLevel) * Math.min(1, dt * 1.8);

    resonanceTime += dt;
    resonance *= Math.exp(-dt * 2.1);
    if (resonance < 0.001) resonance = 0;

    for (let i = 0; i < RIPPLE_SLOTS; i++) {
      if (water.rippleAges[i] >= 0) {
        water.rippleAges[i] += dt;
        if (water.rippleAges[i] > 6.3) water.rippleAges[i] = -1;
      }
    }

    for (const wave of bowl.waves) {
      if (wave.age < 0) continue;
      wave.age += dt;
      const life = wave.age / 2.2;
      if (life >= 1) {
        wave.age = -1;
        wave.mesh.visible = false;
        continue;
      }
      const eased = 1 - Math.pow(1 - life, 2.2);
      wave.mesh.scale.set(1 + eased * 2.4, 1 + eased * 2.4, 1);
      wave.mesh.position.y = 0.24 + eased * 0.3;
      wave.mat.opacity = clamp((1 - life) * (1 - life) * 0.8 * wave.strength, 0, 0.9);
    }
    bowl.bowl.rotation.z = Math.sin(resonanceTime * 26.0) * resonance * 0.022;
    bowl.bowlMat.emissiveIntensity = 0.2 + resonance * 0.5 + completedLevel * 0.2;

    // 人物与蒲团
    pointerSmooth.lerp(pointerTarget, Math.min(1, dt * 2.4));
    sitter.setGaze(pointerSmooth.x, pointerSmooth.y);
    sitter.update(dt, { breath: breathLevel, meditating: breathRunning, completed: completedTarget > 0 });
    cushion.scale.y = 1 - 0.1 * sitter.weight;

    // 自己坐好后，木台先扩开，同坐的人再依次落座
    if (sitter.seated) {
      const want = crowd.deck;
      if (want !== fittedDeck) {
        fittedDeck = want;
        fitCrowd();
      }
      const da = want.a - deckShape.a;
      const db = want.b - deckShape.b;
      if (Math.abs(da) + Math.abs(db) > 0.002) {
        const ease = Math.min(1, dt * 1.6);
        deckShape.a += da * ease;
        deckShape.b += db * ease;
        applyDeckShape();
      }
    }
    crowd.update(dt, { elapsed, breath: breathLevel, open: sitter.seated, deck: deckShape });

    deck.lamps.forEach((lamp, i) => {
      lamp.rotation.z = Math.sin(elapsed * 0.8 + i * 1.9) * 0.05;
      lamp.rotation.x = Math.cos(elapsed * 0.6 + i * 2.3) * 0.035;
    });
    lampLight.intensity = 2.6 + Math.sin(elapsed * 3.1) * 0.15 + Math.sin(elapsed * 7.7) * 0.1;

    for (const u of [sky.uniforms, moon.uniforms, water.uniforms, aura.uniforms, motes.uniforms]) {
      if (u.uTime) u.uTime.value = elapsed;
      if (u.uActive) u.uActive.value = activeLevel;
      u.uBreath.value = breathLevel;
      u.uCompleted.value = completedLevel;
    }
    lanterns.update(elapsed, dt, breathLevel, completedLevel, deckShape);

    // 镜头：开场从右侧高处推近，之后只留极轻的漂移与视差
    arrive = Math.min(1, arrive + dt / 9);
    const away = 1 - easeInOutSine(arrive);
    pull += (pullTarget - pull) * Math.min(1, dt * 0.9);
    const lift = pull * CAMERA_RISE;
    camera.position.set(
      baseCamPos.x + away * 1.1 + Math.sin(elapsed * 0.14) * 0.12 + pointerSmooth.x * 0.3,
      baseCamPos.y + away * 0.55 + Math.cos(elapsed * 0.11) * 0.05 - pointerSmooth.y * 0.12 + lift,
      baseCamPos.z + away * 1.5 + pull
    );
    camera.lookAt(cameraLookAt.x + away * 0.45, cameraLookAt.y, cameraLookAt.z - pull * 0.3);
    // 月亮随镜头平移，始终停在人物身后；远景跟着抬高一部分，山脚正好盖住水面尽头
    const nearness = baseCamPos.z / (baseCamPos.z + pull);
    moon.mesh.position.x = camera.position.x * -3.2 * nearness;
    moon.mesh.position.y = 4.1 + lift * 0.39;
    mountains.uLift.value = lift * 0.45;
    water.uniforms.uPull.value = pull;
    scene.fog.density = 0.036 * nearness;
  }

  function renderFrame() {
    mirror.render(renderer, scene, camera, water.mesh);
    renderer.setRenderTarget(post.main);
    renderer.render(scene, camera);
    post.present(elapsed);
  }

  function watchFrameRate(rawDt) {
    if (elapsed < 2 || quality <= 0.5) return;
    sampledFrames += 1;
    if (rawDt > 1 / 36) slowFrames += 1;
    if (sampledFrames < 90) return;
    if (slowFrames > 45) {
      quality -= 0.25;
      resize();
    }
    sampledFrames = 0;
    slowFrames = 0;
  }

  function animate(now) {
    if (disposed || paused || contextLost) {
      rafId = 0;
      return;
    }
    const rawDt = (now - lastNow) * 0.001;
    lastNow = now;
    watchFrameRate(rawDt);
    stepFrame(clamp(rawDt, 0.001, 0.05));
    renderFrame();
    rafId = requestAnimationFrame(animate);
  }

  stepFrame(0.016);
  renderFrame();
  canvas.style.opacity = '1';
  rafId = requestAnimationFrame(animate);

  return {
    mode: 'webgl',

    setBreath(phaseKey, progress, running) {
      if (disposed) return;
      breathPhase = ['inhale', 'hold', 'exhale'].includes(phaseKey) ? phaseKey : 'idle';
      breathProgress = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
      breathRunning = Boolean(running);

      // Emit a whisper-quiet calming water ripple when exhale begins
      if (breathRunning && breathPhase === 'exhale' && prevBreathPhase !== 'exhale') {
        rippleFromDeck(0.35);
      }
      prevBreathPhase = breathPhase;
    },

    setSitters(sitters) {
      if (disposed) return;
      lanterns.applySitters(sitters);
      crowd.setPeers((Array.isArray(sitters) ? sitters : []).filter((s) => s && !s.isSelf));
    },

    triggerChimeRipple(intensity = 1) {
      if (disposed) return;
      ringBowl(intensity);
    },

    setCompleted(done) {
      if (disposed) return;
      const nextDone = Boolean(done);
      completedTarget = nextDone ? 1 : 0;
      if (nextDone && !wasCompleted) ringBowl(1.18);
      wasCompleted = nextDone;
    },

    setPaused(nextPaused) {
      if (disposed) return;
      const shouldPause = Boolean(nextPaused);
      if (shouldPause === paused) return;
      paused = shouldPause;
      if (paused) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!contextLost) {
        lastNow = performance.now();
        if (!rafId) {
          rafId = requestAnimationFrame(animate);
        }
      }
    },

    resize() {
      resize();
    },

    dispose() {
      if (disposed) return;
      disposed = true;

      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }

      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('pointerdown', onCanvasPointerDown);
      canvas.removeEventListener('pointerup', onCanvasPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (resizeObserver) resizeObserver.disconnect();

      crowd.dispose();
      const released = new Set();
      const release = (res) => {
        if (!res || released.has(res)) return;
        released.add(res);
        res.dispose();
      };
      scene.traverse((obj) => {
        if (obj.isInstancedMesh) release(obj);
        release(obj.geometry);
        release(obj.material);
      });
      [glowTex, blushTex, ...Object.values(goldTextures), ...deck.textures, envRT, mirror.target, keyLight.shadow].forEach(release);
      post.dispose();
      renderer.dispose();

      if (canvas.parentNode === containerEl) {
        containerEl.removeChild(canvas);
      }
    },
  };
}
