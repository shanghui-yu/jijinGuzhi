/**
 * 持仓视界 · 东方禅意水镜金钵 3D 静坐空间引擎
 * Standalone self-hosted Three.js (r169) ES module for /zh/calm.html.
 * Zero external CDN dependencies; graceful WebGL2 & reduced-motion fallback.
 */

import * as THREE from '/assets/vendor/three-0.169.0.module.min.js';

const MAX_LANTERNS = 24;
const RIPPLE_SLOTS = 6;
const ACOUSTIC_WAVE_SLOTS = 3;
const MOTE_COUNT = 148;
const WATER_Y = -1.18;

const PALETTE = Object.freeze({
  bgDeep: 0x071e17,
  emeraldMid: 0x0e3b2e,
  goldAntique: 0xc9a227,
  goldBright: 0xf3d37a,
  paperWarm: 0xf7f5ef,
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

/**
 * Atmospheric ink-emerald sky dome with veiled paper-gold moon halo & distant ink mountains.
 */
function createBackdropDome() {
  const geo = new THREE.SphereGeometry(46, 40, 24);
  const uniforms = {
    uTime: { value: 0 },
    uBreath: { value: 0.25 },
    uCompleted: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBreath;
      uniform float uCompleted;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float y = clamp(d.y, -0.3, 1.0);

        // Deep Eastern ink-green sky palette seamlessly anchored to #071E17 at horizon
        vec3 colAbyss   = vec3(0.014, 0.056, 0.043); // deep temple night zenith
        vec3 colNight   = vec3(0.028, 0.118, 0.090); // #071E17 (matches water horizon fog)
        vec3 colEmerald = vec3(0.048, 0.192, 0.148); // #0E3B2E muted mist
        vec3 colGold    = vec3(0.820, 0.595, 0.165); // warm antique gold
        vec3 colPaper   = vec3(0.969, 0.945, 0.895); // warm paper mist

        float hRise = smoothstep(0.0, 0.14, y);
        float hTop  = smoothstep(0.10, 0.62, y);

        vec3 sky = mix(colNight, colEmerald, hRise * 0.55);
        sky = mix(sky, colAbyss, hTop);

        // Distant ink-wash mountain silhouettes rising gently out of the horizon fog
        float az = atan(d.x, -d.z);
        float ridgeFar = 0.058
          + 0.024 * sin(az * 2.2 + 0.6)
          + 0.014 * sin(az * 5.1 - 1.1)
          + 0.006 * cos(az * 8.9 + 0.3);
        float ridgeNear = 0.034
          + 0.015 * sin(az * 3.0 - 0.8)
          + 0.008 * cos(az * 6.5 + 1.4);

        float farMask = 1.0 - smoothstep(ridgeFar - 0.016, ridgeFar + 0.012, y);
        float nearMask = 1.0 - smoothstep(ridgeNear - 0.012, ridgeNear + 0.009, y);
        float aboveHorizon = smoothstep(0.002, 0.035, y);

        sky = mix(sky, vec3(0.022, 0.095, 0.072), farMask * aboveHorizon * 0.55);
        sky = mix(sky, vec3(0.019, 0.082, 0.062), nearMask * aboveHorizon * 0.65);

        // Soft warm temple moon veil resting gently above the distant mountains
        vec3 moonDir = normalize(vec3(0.0, 0.145, -1.0));
        float mDot = max(dot(d, moonDir), 0.0);
        float moonHalo = pow(mDot, 26.0);
        float moonVeil = pow(mDot, 5.5);
        float aboveFog = smoothstep(-0.01, 0.06, y);

        sky += colGold * moonVeil * aboveFog * (0.075 + uBreath * 0.035 + uCompleted * 0.06);
        sky += mix(colGold, colPaper, 0.45) * moonHalo * aboveFog * (0.14 + uBreath * 0.05 + uCompleted * 0.08);

        // Whisper-thin warm horizon mist strictly fading back to colNight at y = 0 (zero seam)
        float mistBand = exp(-pow((y - 0.065) * 16.0, 2.0)) * aboveHorizon;
        float mistWave = 0.65 + 0.35 * sin(az * 2.8 + uTime * 0.07);
        sky += mix(colEmerald, colGold, 0.25) * mistBand * mistWave * (0.14 + uBreath * 0.06 + uCompleted * 0.08);

        // Seamlessly lock exact horizon band to colNight so water mirror dissolves cleanly into mist
        float seamLock = 1.0 - smoothstep(0.0, 0.028, y);
        sky = mix(sky, colNight, seamLock);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/**
 * Tranquil dark emerald-ink water mirror with analytical multi-wave ripples,
 * expanding golden chime ripples, and warm moonlight & golden bowl specular shimmer.
 */
function createWaterMirror() {
  const geo = new THREE.PlaneGeometry(76, 76, 24, 24);
  geo.rotateX(-Math.PI / 2);

  const rippleAges = new Float32Array(RIPPLE_SLOTS).fill(-1);
  const rippleStrengths = new Float32Array(RIPPLE_SLOTS).fill(0);

  const uniforms = {
    uTime: { value: 0 },
    uBreath: { value: 0.25 },
    uResonance: { value: 0 },
    uCompleted: { value: 0 },
    uBowlY: { value: 0 },
    uRippleAges: { value: rippleAges },
    uRippleStrengths: { value: rippleStrengths },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBreath;
      uniform float uResonance;
      uniform float uCompleted;
      uniform float uBowlY;
      uniform float uRippleAges[6];
      uniform float uRippleStrengths[6];

      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz;
        float dist = length(p);
        vec2 radialDir = dist > 0.0001 ? p / dist : vec2(0.0, 1.0);

        // 1. Calm organic directional micro-waves (silk-still temple lake)
        float dx = 0.0;
        float dz = 0.0;

        float w1 = dot(p, vec2(0.82, 0.57)) * 1.65 - uTime * 0.44;
        float w2 = dot(p, vec2(-0.64, 0.77)) * 2.35 - uTime * 0.36;
        float w3 = dot(p, vec2(0.32, -0.95)) * 3.40 - uTime * 0.52;
        float w4 = dot(p, vec2(-0.91, -0.41)) * 1.10 + uTime * 0.25;
        float w5 = dot(p, vec2(0.48, 0.88)) * 5.20 - uTime * 0.62;

        float c1 = cos(w1) * 0.024;
        float c2 = cos(w2) * 0.018;
        float c3 = cos(w3) * 0.012;
        float c4 = cos(w4) * 0.019;
        float c5 = cos(w5) * 0.007;

        dx += c1 * 0.82 - c2 * 0.64 + c3 * 0.32 - c4 * 0.91 + c5 * 0.48;
        dz += c1 * 0.57 + c2 * 0.77 - c3 * 0.95 - c4 * 0.41 + c5 * 0.88;

        // 2. Subtle autonomous breathing ripple beneath the singing bowl
        float breathAtten = exp(-dist * 0.28);
        float breathWave = cos(dist * 3.4 - uTime * 1.15) * (0.014 + uBreath * 0.014) * breathAtten;
        dx += radialDir.x * breathWave;
        dz += radialDir.y * breathWave;

        // 3. Expanding golden chime ripples (ring buffer of 6 simultaneous rings)
        float rippleGlow = 0.0;
        for (int i = 0; i < 6; i++) {
          float age = uRippleAges[i];
          float strength = uRippleStrengths[i];
          if (age >= 0.0 && age < 6.2 && strength > 0.001) {
            float ringR = 0.95 + age * 2.25;
            float delta = dist - ringR;
            float env = exp(-age * 0.62) * smoothstep(0.0, 0.16, age) * smoothstep(6.2, 4.0, age) * min(strength, 1.35);

            // Delicate crisp wave ring + softer trailing harmonic wake
            float bandWidth = 0.18 + age * 0.042;
            float gMain = exp(-(delta * delta) / (bandWidth * bandWidth));
            float wakeDelta = delta + 0.46;
            float gWake = exp(-(wakeDelta * wakeDelta) / ((bandWidth * 1.35) * (bandWidth * 1.35))) * 0.38;

            float slope = (-delta * 3.8 * gMain - wakeDelta * 2.0 * gWake) * 0.095 * env;
            dx += radialDir.x * slope;
            dz += radialDir.y * slope;

            float crest = exp(-(delta * delta) / ((bandWidth * 0.38) * (bandWidth * 0.38)));
            float wakeCrest = exp(-(wakeDelta * wakeDelta) / ((bandWidth * 0.55) * (bandWidth * 0.55))) * 0.28;
            rippleGlow += (crest + wakeCrest) * env;
          }
        }
        rippleGlow = min(rippleGlow, 1.25);

        // Dampen wave amplitude very far out so horizon stays tranquil
        float waveFade = smoothstep(26.0, 3.5, dist);
        vec3 N = normalize(vec3(-dx * waveFade, 1.0, -dz * waveFade));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotV = max(dot(N, V), 0.001);
        float fresnel = pow(1.0 - NdotV, 3.6);

        // Base ink-emerald water tones + warm antique amber-gold (never chartreuse)
        vec3 colDeep    = vec3(0.017, 0.072, 0.055);
        vec3 colEmerald = vec3(0.048, 0.205, 0.158); // #0E3B2E
        vec3 colJadeSky = vec3(0.072, 0.238, 0.186);
        vec3 colGold    = vec3(0.815, 0.585, 0.155); // rich antique gold #D09527
        vec3 colGoldHi  = vec3(0.955, 0.785, 0.410); // warm hammered gold #F4C868
        vec3 colPaper   = vec3(0.969, 0.949, 0.902); // warm paper mist #F7F2E6
        vec3 colFog     = vec3(0.028, 0.118, 0.090); // #071E17

        float centerPool = exp(-dist * dist * 0.06);
        vec3 water = mix(colDeep, colEmerald, centerPool * 0.65 + 0.14);
        water = mix(water, colJadeSky, fresnel * 0.44);

        // Warm golden bowl reflection pool directly beneath the floating bowl
        vec2 reflP = p + N.xz * (1.35 + max(uBowlY + 0.6, 0.1) * 0.35);
        float rBowl = length(reflP);
        float bowlMirror = exp(-(rBowl * rBowl) / (2.3 + uBreath * 0.85));
        float bowlRingRefl = exp(-pow((rBowl - 1.35) * 1.75, 2.0));
        float energy = 0.42 + uBreath * 0.32 + uResonance * 0.28 + uCompleted * 0.24;
        water += colGold * bowlMirror * 0.19 * energy;
        water += colGoldHi * bowlRingRefl * (0.09 + uBreath * 0.07 + uResonance * 0.12);

        // Moonlight specular shimmer path across the tranquil water mirror
        vec3 Lmoon = normalize(vec3(0.0, 0.24, -1.0));
        vec3 Hmoon = normalize(Lmoon + V);
        float specBroad = pow(max(dot(N, Hmoon), 0.0), 34.0);
        float specSparkle = pow(max(dot(N, Hmoon), 0.0), 190.0);
        float moonPathMask = smoothstep(-2.0, 14.0, -p.y + 4.0) * exp(-abs(p.x) * 0.19);

        water += mix(colGold, colGoldHi, 0.4) * specBroad * (0.16 + moonPathMask * 0.14 + uCompleted * 0.06);
        water += mix(colGoldHi, colPaper, 0.55) * specSparkle * (0.34 + uBreath * 0.10 + uCompleted * 0.10);

        // Overhead singing-bowl core specular reflection illuminating water ripples
        vec3 corePos = vec3(0.0, uBowlY + 0.55, 0.0);
        vec3 Lcore = normalize(corePos - vWorldPos);
        vec3 Hcore = normalize(Lcore + V);
        float coreDistAtten = 1.0 / (1.0 + dist * dist * 0.11);
        float coreSpec = pow(max(dot(N, Hcore), 0.0), 54.0) * coreDistAtten;
        water += colGoldHi * coreSpec * (0.30 + uBreath * 0.26 + uResonance * 0.36);

        // Expanding golden chime ripple luminance (fine liquid-gold filigree crests)
        vec3 rippleCol = mix(colGold, colGoldHi, clamp(rippleGlow * 0.65, 0.0, 1.0));
        water += rippleCol * rippleGlow * (0.44 + uCompleted * 0.14);
        water += colPaper * pow(clamp(rippleGlow, 0.0, 1.0), 2.8) * 0.16;

        // Seamless distance mist fade into #071E17 well before the geometry edge
        float fogFactor = smoothstep(7.5, 25.0, dist);
        water = mix(water, colFog, fogFactor);

        gl_FragColor = vec4(water, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_Y;
  return { mesh, uniforms, rippleAges, rippleStrengths };
}

/**
 * Sculpt the central Golden Singing Bowl + Luminous Breathing Core + Concentric Aura Rings.
 */
function createSingingBowlAssembly(textures, glowTex) {
  const root = new THREE.Group();
  const bowlGroup = new THREE.Group();
  root.add(bowlGroup);

  // Smooth artisanal singing bowl silhouette (outer foot -> curved belly -> thick hammered rim -> inner basin)
  const controlPts = [
    new THREE.Vector2(0.0, -0.50),
    new THREE.Vector2(0.42, -0.51),
    new THREE.Vector2(0.62, -0.49),
    new THREE.Vector2(0.86, -0.40),
    new THREE.Vector2(1.10, -0.22),
    new THREE.Vector2(1.24, -0.02),
    new THREE.Vector2(1.29, 0.17),
    new THREE.Vector2(1.275, 0.305),
    new THREE.Vector2(1.245, 0.348),
    new THREE.Vector2(1.185, 0.358),
    new THREE.Vector2(1.135, 0.334),
    new THREE.Vector2(1.145, 0.19),
    new THREE.Vector2(1.07, -0.03),
    new THREE.Vector2(0.88, -0.22),
    new THREE.Vector2(0.56, -0.32),
    new THREE.Vector2(0.0, -0.34),
  ];
  const profileCurve = new THREE.SplineCurve(controlPts);
  const profilePoints = profileCurve.getPoints(64);
  // Ensure closed center endpoints have exact x = 0 to avoid polar pinholes
  profilePoints[0].x = 0;
  profilePoints[profilePoints.length - 1].x = 0;

  const bowlGeo = new THREE.LatheGeometry(profilePoints, 84);
  bowlGeo.computeVertexNormals();

  const bowlMat = new THREE.MeshStandardMaterial({
    color: 0xf4dc92,
    map: textures.map,
    bumpMap: textures.bumpMap,
    bumpScale: 0.013,
    roughnessMap: textures.roughnessMap,
    metalness: 0.86,
    roughness: 0.9,
    emissive: new THREE.Color(0x6c4c0b),
    emissiveIntensity: 0.16,
    envMapIntensity: 1.38,
  });

  const bowlMesh = new THREE.Mesh(bowlGeo, bowlMat);
  bowlGroup.add(bowlMesh);

  // Fine burnished gold engraved bands encircling the upper rim
  const bandMat = new THREE.MeshStandardMaterial({
    color: PALETTE.goldBright,
    metalness: 0.94,
    roughness: 0.18,
    emissive: new THREE.Color(0x7c5a10),
    emissiveIntensity: 0.22,
    envMapIntensity: 1.5,
  });
  const bandUpper = new THREE.Mesh(new THREE.TorusGeometry(1.286, 0.011, 12, 96), bandMat);
  bandUpper.rotation.x = Math.PI / 2;
  bandUpper.position.y = 0.24;
  bowlGroup.add(bandUpper);

  const bandLower = new THREE.Mesh(new THREE.TorusGeometry(1.294, 0.0075, 10, 96), bandMat);
  bandLower.rotation.x = Math.PI / 2;
  bandLower.position.y = 0.175;
  bowlGroup.add(bandLower);

  // Inner basin warm light pool
  const innerPoolMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: PALETTE.goldBright,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const innerPool = new THREE.Mesh(new THREE.CircleGeometry(1.06, 48), innerPoolMat);
  innerPool.rotation.x = -Math.PI / 2;
  innerPool.position.y = 0.04;
  bowlGroup.add(innerPool);

  // Soft luminous breathing core hovering serenely above the bowl basin
  const coreGroup = new THREE.Group();
  coreGroup.position.y = 0.62;
  bowlGroup.add(coreGroup);

  const coreUniforms = {
    uTime: { value: 0 },
    uBreath: { value: 0.25 },
    uResonance: { value: 0 },
    uCompleted: { value: 0 },
  };

  const coreMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: coreUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBreath;
      uniform float uResonance;
      uniform float uCompleted;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float rim = pow(1.0 - ndv, 2.0);
        float shimmer = 0.5 + 0.5 * sin(uTime * 2.2);

        vec3 colPaper = vec3(0.969, 0.949, 0.902); // warm ivory pearl
        vec3 colGold  = vec3(0.945, 0.765, 0.390); // warm antique gold
        vec3 colDeep  = vec3(0.790, 0.545, 0.140); // amber bronze rim

        vec3 col = mix(colGold, colPaper, pow(ndv, 1.65));
        col = mix(col, colDeep, rim * 0.62);
        col *= 0.88 + uBreath * 0.14 + uResonance * 0.18 + uCompleted * 0.12 + shimmer * 0.03;

        float alpha = clamp(0.62 + ndv * 0.32 + uBreath * 0.05, 0.0, 0.94);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(0.21, 36, 36), coreMat);
  coreGroup.add(coreSphere);

  // Outer ethereal breath aura shell
  const haloShellMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: coreUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uBreath;
      uniform float uResonance;
      uniform float uCompleted;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float soft = pow(ndv, 2.2) * (1.0 - pow(ndv, 4.0) * 0.42);
        vec3 col = mix(vec3(0.815, 0.585, 0.155), vec3(0.955, 0.785, 0.410), ndv);
        float alpha = soft * (0.18 + uBreath * 0.15 + uResonance * 0.16 + uCompleted * 0.10);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.52));
      }
    `,
  });
  const haloShell = new THREE.Mesh(new THREE.SphereGeometry(0.39, 32, 32), haloShellMat);
  coreGroup.add(haloShell);

  // Volumetric bloom sprite cradling the breathing core
  const coreSpriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xe6b44c,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreSprite = new THREE.Sprite(coreSpriteMat);
  coreSprite.scale.set(1.55, 1.55, 1);
  coreGroup.add(coreSprite);

  // Delicate concentric aura rings hovering around the bowl
  const ringMat1 = new THREE.MeshBasicMaterial({
    color: PALETTE.goldBright,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const auraRingInner = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.009, 12, 100), ringMat1);
  auraRingInner.rotation.set(Math.PI * 0.47, 0.1, 0);
  auraRingInner.position.y = 0.28;
  bowlGroup.add(auraRingInner);

  const ringMat2 = new THREE.MeshBasicMaterial({
    color: PALETTE.goldAntique,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const auraRingMid = new THREE.Mesh(new THREE.TorusGeometry(2.14, 0.007, 10, 112), ringMat2);
  auraRingMid.rotation.set(Math.PI * 0.51, -0.14, 0.08);
  auraRingMid.position.y = 0.18;
  bowlGroup.add(auraRingMid);

  // Soft feathered horizontal breath halo ring
  const breathHaloUniforms = {
    uTime: { value: 0 },
    uBreath: { value: 0.25 },
    uResonance: { value: 0 },
    uCompleted: { value: 0 },
  };
  const breathHaloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: breathHaloUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBreath;
      uniform float uResonance;
      uniform float uCompleted;
      varying vec2 vUv;

      void main() {
        vec2 c = vUv * 2.0 - 1.0;
        float r = length(c);
        float ringCenter = 0.66 + uBreath * 0.14;
        float d = abs(r - ringCenter);
        float fineRing = exp(-(d * d) / 0.0024);
        float softMist = exp(-(d * d) / 0.022) * 0.32;

        float angle = atan(c.y, c.x);
        float shimmer = 0.85 + 0.15 * sin(angle * 3.0 - uTime * 0.65);

        vec3 col = mix(vec3(0.815, 0.585, 0.155), vec3(0.955, 0.785, 0.410), fineRing);
        float alpha = (fineRing * 0.42 + softMist * 0.75) * shimmer * (0.28 + uBreath * 0.30 + uResonance * 0.24 + uCompleted * 0.20);
        alpha *= smoothstep(1.0, 0.86, r);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.62));
      }
    `,
  });
  const breathHaloDisc = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), breathHaloMat);
  breathHaloDisc.rotation.x = -Math.PI / 2;
  breathHaloDisc.position.y = 0.14;
  bowlGroup.add(breathHaloDisc);

  // Expanding 3D golden acoustic wave rings emitted from the bowl rim on chime/tap
  const acousticWaves = [];
  const waveGeo = new THREE.TorusGeometry(1.26, 0.014, 10, 96);
  for (let i = 0; i < ACOUSTIC_WAVE_SLOTS; i++) {
    const wMat = new THREE.MeshBasicMaterial({
      color: PALETTE.goldBright,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wMesh = new THREE.Mesh(waveGeo, wMat);
    wMesh.rotation.x = Math.PI / 2;
    wMesh.position.y = 0.34;
    wMesh.visible = false;
    root.add(wMesh);
    acousticWaves.push({ mesh: wMesh, mat: wMat, age: -1, strength: 0 });
  }

  // Soft water-surface golden aura directly beneath the bowl
  const waterGlowMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: PALETTE.goldAntique,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const waterGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), waterGlowMat);
  waterGlow.rotation.x = -Math.PI / 2;
  waterGlow.position.y = WATER_Y + 0.015;
  root.add(waterGlow);

  // Invisible generous raycast target for clicking/tapping the bowl
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitMesh = new THREE.Mesh(new THREE.SphereGeometry(1.58, 16, 12), hitMat);
  hitMesh.position.y = 0.18;
  bowlGroup.add(hitMesh);

  return {
    root,
    bowlGroup,
    bowlMesh,
    bowlMat,
    bandMat,
    innerPoolMat,
    coreGroup,
    coreUniforms,
    coreSprite,
    coreSpriteMat,
    auraRingInner,
    auraRingMid,
    ringMat1,
    ringMat2,
    breathHaloUniforms,
    acousticWaves,
    waterGlow,
    waterGlowMat,
    hitMesh,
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
      orbitSpeed: 0.02,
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

    for (let i = 0; i < MAX_LANTERNS; i++) {
      const slot = slots[i];
      if (i < activeList.length) {
        const s = activeList[i];
        const isSelf = Boolean(s.isSelf);
        const h = hashString(s.alias || `sitter-${i}`);

        slot.active = true;
        slot.isSelf = isSelf;

        if (isSelf) {
          // Place user's own lantern gently closer & warmer in the serene front-right water arc
          slot.radius = 3.05;
          slot.angle = 0.52 + (h - 0.5) * 0.24;
          slot.orbitSpeed = 0.014;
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
          // Spread cleanly around the entire lake with slight avoidance of dead-back occlusion
          slot.angle = peerIdx * goldenAngle + h * 0.65 + 1.15;
          slot.orbitSpeed = (outerRing ? 0.011 : 0.017) * (peerIdx % 2 === 0 ? 1 : -0.82);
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

  function update(elapsed, dt, breathLevel, completedLevel) {
    for (let i = 0; i < MAX_LANTERNS; i++) {
      const slot = slots[i];
      const targetPresence = slot.active ? 1 : 0;
      slot.presence += (targetPresence - slot.presence) * Math.min(1, dt * 2.8);

      if (slot.presence < 0.01 && !slot.active) {
        slot.holder.visible = false;
        continue;
      }

      slot.holder.visible = true;

      // Gentle meditative orbit (self lantern sways softly in front arc so it never drifts out of sight)
      let ang;
      if (slot.isSelf) {
        ang = slot.angle + Math.sin(elapsed * 0.14 + slot.phase) * 0.28;
      } else {
        ang = slot.angle + elapsed * slot.orbitSpeed;
      }

      const r = slot.radius + Math.sin(elapsed * 0.35 + slot.phase) * 0.08;
      const x = Math.sin(ang) * r;
      const z = Math.cos(ang) * r;
      const bob = Math.sin(elapsed * 1.05 + slot.phase) * 0.018 + Math.cos(elapsed * 0.65 + slot.phase * 1.4) * 0.010;

      slot.holder.position.set(x, WATER_Y, z);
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
      slot.haloMat.opacity = clamp((slot.isSelf ? 0.62 : 0.52) * slot.presence * (0.9 + breathLevel * 0.14 + completedLevel * 0.12), 0, 0.80);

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
        float y = -1.05 + cycle * 5.6;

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

    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'default',
    });

    if (!gl) {
      safeCall(options.onWebGLUnavailable);
      return createNoopController();
    }

    renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl,
      antialias: true,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'default',
    });
  } catch (_) {
    safeCall(options.onWebGLUnavailable);
    return createNoopController();
  }

  // Configure renderer tone-mapping & pixel ratio cap
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(PALETTE.bgDeep, 1);

  containerEl.appendChild(canvas);

  // Scene & atmospheric fog
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.bgDeep);
  scene.fog = new THREE.FogExp2(PALETTE.bgDeep, 0.032);

  const envRT = createSanctuaryEnvironment(renderer);
  if (envRT) {
    scene.environment = envRT.texture;
  }

  // Camera
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  const cameraLookAt = new THREE.Vector3(0, -0.02, 0);
  const baseCamPos = new THREE.Vector3(0, 2.35, 7.15);

  // Lighting rig
  const hemiLight = new THREE.HemisphereLight(0x88bca4, PALETTE.bgDeep, 0.72);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1cf, 1.75);
  keyLight.position.set(3.6, 6.4, 4.4);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(PALETTE.goldBright, 1.25);
  rimLight.position.set(-3.8, 3.2, -5.6);
  scene.add(rimLight);

  const coreLight = new THREE.PointLight(PALETTE.goldBright, 2.1, 13, 1.5);
  coreLight.position.set(0, 0.65, 0);
  scene.add(coreLight);

  const frontFillLight = new THREE.PointLight(PALETTE.goldAntique, 0.85, 9, 1.8);
  frontFillLight.position.set(0, -0.35, 2.9);
  scene.add(frontFillLight);

  // Shared procedural textures (warm antique amber-gold radial falloff)
  const glowTex = createRadialGlowTexture([
    [0.0, 'rgba(255, 246, 224, 1.0)'],
    [0.24, 'rgba(242, 198, 98, 0.80)'],
    [0.56, 'rgba(204, 146, 36, 0.26)'],
    [1.0, 'rgba(204, 146, 36, 0.0)'],
  ], 128);
  const goldTextures = createHammeredGoldTextures();

  // Build sanctuary layers
  const backdrop = createBackdropDome();
  scene.add(backdrop.mesh);

  const water = createWaterMirror();
  scene.add(water.mesh);

  const bowl = createSingingBowlAssembly(goldTextures, glowTex);
  scene.add(bowl.root);

  const lanterns = createLanternSystem(glowTex);
  scene.add(lanterns.group);

  const motes = createIncenseMotes(pixelRatio);
  scene.add(motes.points);

  // Mutable animation & choreography state
  let disposed = false;
  let paused = false;
  let contextLost = false;
  let rafId = 0;
  let elapsed = 0;
  let lastNow = typeof performance !== 'undefined' ? performance.now() : Date.now();

  let breathPhase = 'idle';
  let breathProgress = 0;
  let breathRunning = false;
  let breathLevel = 0.28;
  let prevBreathPhase = 'idle';

  let completedTarget = 0;
  let completedLevel = 0;
  let wasCompleted = false;

  let resonanceImpulse = 0;
  let resonanceTime = 10;
  let nextRippleSlot = 0;
  let nextWaveSlot = 0;
  let lastRippleTimestamp = -1;

  // Pointer parallax & bowl tap raycasting state
  const pointerTarget = new THREE.Vector2(0, 0);
  const pointerSmooth = new THREE.Vector2(0, 0);
  const raycaster = new THREE.Raycaster();
  const ndcPoint = new THREE.Vector2();
  const bowlProj = new THREE.Vector3();
  let pointerDownInfo = null;
  let hoverCheckThrottle = 0;

  function spawnRipple(intensity = 1, includeAcousticWave = true) {
    const clamped = clamp(Number.isFinite(intensity) ? intensity : 1, 0.15, 2.0);
    const nowSec = elapsed;

    // Avoid visually stacking two identical ripples if onBowlTap also triggers triggerChimeRipple
    if (lastRippleTimestamp >= 0 && nowSec - lastRippleTimestamp < 0.14) {
      const prevIdx = (nextRippleSlot + RIPPLE_SLOTS - 1) % RIPPLE_SLOTS;
      water.rippleStrengths[prevIdx] = Math.max(water.rippleStrengths[prevIdx], clamped);
      resonanceImpulse = Math.min(1.6, Math.max(resonanceImpulse, clamped * 0.9));
      return;
    }
    lastRippleTimestamp = nowSec;

    water.rippleAges[nextRippleSlot] = 0;
    water.rippleStrengths[nextRippleSlot] = clamped;
    nextRippleSlot = (nextRippleSlot + 1) % RIPPLE_SLOTS;

    if (includeAcousticWave) {
      const wave = bowl.acousticWaves[nextWaveSlot];
      wave.age = 0;
      wave.strength = clamped;
      wave.mesh.visible = true;
      nextWaveSlot = (nextWaveSlot + 1) % ACOUSTIC_WAVE_SLOTS;

      resonanceImpulse = Math.min(1.6, resonanceImpulse + clamped * 0.92);
      resonanceTime = 0;
    }
  }

  function resize() {
    if (disposed) return;
    const width = Math.max(1, containerEl.clientWidth || window.innerWidth || 1);
    const height = Math.max(1, containerEl.clientHeight || window.innerHeight || 1);
    const aspect = width / height;

    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    motes.uniforms.uPixelRatio.value = pixelRatio;

    // Gracefully adapt camera framing for portrait mobile vs desktop widescreen
    // Slight downward lookAt offset keeps the bowl harmoniously centered above the bottom HUD dock
    if (aspect < 0.95) {
      const portraitFactor = clamp((0.95 - aspect) / 0.52, 0, 1);
      camera.fov = 44 + portraitFactor * 6;
      baseCamPos.set(0, 2.45 + portraitFactor * 0.72, 7.25 + portraitFactor * 3.15);
      cameraLookAt.set(0, -0.14 - portraitFactor * 0.12, 0);
    } else {
      camera.fov = 42;
      baseCamPos.set(0, 2.38, 7.25);
      cameraLookAt.set(0, -0.10, 0);
    }
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }

  function testBowlHit(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    ndcPoint.x = (localX / rect.width) * 2 - 1;
    ndcPoint.y = -(localY / rect.height) * 2 + 1;

    raycaster.setFromCamera(ndcPoint, camera);
    const hits = raycaster.intersectObject(bowl.hitMesh, false);
    if (hits.length > 0) return true;

    // Gentle center-tap radius fallback for comfortable mobile touch ergonomics
    bowlProj.set(0, bowl.bowlGroup.position.y + 0.16, 0).project(camera);
    const bowlScreenX = (bowlProj.x * 0.5 + 0.5) * rect.width;
    const bowlScreenY = (-bowlProj.y * 0.5 + 0.5) * rect.height;
    const tapDist = Math.hypot(localX - bowlScreenX, localY - bowlScreenY);
    return tapDist <= Math.min(rect.width, rect.height) * 0.16;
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
    pointerDownInfo = {
      id: ev.pointerId,
      x: ev.clientX,
      y: ev.clientY,
      time: performance.now(),
    };
  }

  function onCanvasPointerUp(ev) {
    if (disposed || !pointerDownInfo || ev.pointerId !== pointerDownInfo.id) return;
    const moved = Math.hypot(ev.clientX - pointerDownInfo.x, ev.clientY - pointerDownInfo.y);
    const duration = performance.now() - pointerDownInfo.time;
    pointerDownInfo = null;

    if (moved <= 14 && duration <= 650 && testBowlHit(ev.clientX, ev.clientY)) {
      spawnRipple(1.0, true);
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
    lastNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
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
    try {
      resizeObserver = new ResizeObserver(() => resize());
      resizeObserver.observe(containerEl);
    } catch (_) {
      resizeObserver = null;
    }
  }

  resize();

  // Compute breath energy target from current phase
  function computeTargetBreath(t) {
    if (!breathRunning || breathPhase === 'idle') {
      return 0.24 + 0.16 * (0.5 - 0.5 * Math.cos(t * 0.72));
    }
    if (breathPhase === 'inhale') {
      return 0.14 + easeInOutSine(breathProgress) * 0.86;
    }
    if (breathPhase === 'hold') {
      return 1.0 + Math.sin(breathProgress * Math.PI * 2) * 0.035;
    }
    if (breathPhase === 'exhale') {
      return 1.0 - easeInOutSine(breathProgress) * 0.86;
    }
    return 0.26;
  }

  function stepFrame(dt) {
    elapsed += dt;

    // Smooth breath & completion state
    const targetBreath = computeTargetBreath(elapsed);
    breathLevel += (targetBreath - breathLevel) * Math.min(1, dt * 4.5);
    completedLevel += (completedTarget - completedLevel) * Math.min(1, dt * 1.8);

    // Damped singing bowl resonance shimmer
    resonanceTime += dt;
    resonanceImpulse *= Math.exp(-dt * 2.1);
    if (resonanceImpulse < 0.001) resonanceImpulse = 0;
    const harmonicVib = Math.sin(resonanceTime * 26.0) * resonanceImpulse;

    // Advance water ripple ring buffer
    for (let i = 0; i < RIPPLE_SLOTS; i++) {
      if (water.rippleAges[i] >= 0) {
        water.rippleAges[i] += dt;
        if (water.rippleAges[i] > 6.3) {
          water.rippleAges[i] = -1;
          water.rippleStrengths[i] = 0;
        }
      }
    }

    // Advance 3D expanding acoustic bowl waves
    for (let i = 0; i < ACOUSTIC_WAVE_SLOTS; i++) {
      const wave = bowl.acousticWaves[i];
      if (wave.age >= 0) {
        wave.age += dt;
        const life = wave.age / 2.4;
        if (life >= 1) {
          wave.age = -1;
          wave.mesh.visible = false;
          wave.mat.opacity = 0;
        } else {
          const eased = 1 - Math.pow(1 - life, 2.2);
          const scale = 1.0 + eased * 2.35;
          wave.mesh.scale.set(scale, scale, 1);
          wave.mesh.position.y = bowl.bowlGroup.position.y + 0.34 + eased * 0.42;
          wave.mat.opacity = clamp((1 - life) * (1 - life) * 0.65 * wave.strength, 0, 0.85);
        }
      }
    }

    // Singing bowl levitation, breathing choreography & subtle resonance
    const hoverBase = -0.06 + Math.sin(elapsed * 0.62) * 0.045 + breathLevel * 0.14;
    bowl.bowlGroup.position.y = hoverBase;
    bowl.bowlGroup.rotation.y = elapsed * 0.065;
    const bowlScale = 1.0 + harmonicVib * 0.014;
    bowl.bowlGroup.scale.set(bowlScale, 1.0 - harmonicVib * 0.008, bowlScale);

    const holdShimmer = breathPhase === 'hold' && breathRunning ? 0.08 * (0.5 + 0.5 * Math.sin(elapsed * 3.8)) : 0;
    bowl.bowlMat.emissiveIntensity = 0.15 + breathLevel * 0.22 + resonanceImpulse * 0.36 + completedLevel * 0.26 + holdShimmer;
    bowl.bandMat.emissiveIntensity = 0.20 + breathLevel * 0.30 + resonanceImpulse * 0.48 + completedLevel * 0.34;
    bowl.innerPoolMat.opacity = clamp(0.32 + breathLevel * 0.34 + resonanceImpulse * 0.32 + completedLevel * 0.24, 0, 0.92);

    // Breathing luminous core
    const coreScale = 0.84 + breathLevel * 0.48 + resonanceImpulse * 0.12 + completedLevel * 0.09;
    bowl.coreGroup.position.y = 0.56 + breathLevel * 0.15 + Math.sin(elapsed * 1.1) * 0.022;
    bowl.coreGroup.scale.setScalar(coreScale);

    const spriteSize = 1.48 + breathLevel * 0.72 + resonanceImpulse * 0.45 + completedLevel * 0.35;
    bowl.coreSprite.scale.set(spriteSize, spriteSize, 1);
    bowl.coreSpriteMat.opacity = clamp(0.32 + breathLevel * 0.22 + resonanceImpulse * 0.18 + completedLevel * 0.14, 0, 0.72);

    // Concentric aura rings gently expanding & rotating with breath
    const ringScale1 = 0.94 + breathLevel * 0.16 + completedLevel * 0.07;
    const ringScale2 = 0.96 + breathLevel * 0.20 + completedLevel * 0.09;
    bowl.auraRingInner.scale.setScalar(ringScale1);
    bowl.auraRingInner.rotation.z = elapsed * 0.14;
    bowl.ringMat1.opacity = clamp(0.24 + breathLevel * 0.28 + resonanceImpulse * 0.22 + completedLevel * 0.16 + holdShimmer, 0, 0.76);

    bowl.auraRingMid.scale.setScalar(ringScale2);
    bowl.auraRingMid.rotation.z = -elapsed * 0.095;
    bowl.ringMat2.opacity = clamp(0.16 + breathLevel * 0.22 + resonanceImpulse * 0.16 + completedLevel * 0.14, 0, 0.64);

    bowl.waterGlowMat.opacity = clamp(0.18 + breathLevel * 0.16 + resonanceImpulse * 0.16 + completedLevel * 0.14, 0, 0.52);
    const waterGlowScale = 0.90 + breathLevel * 0.20 + completedLevel * 0.12;
    bowl.waterGlow.scale.set(waterGlowScale, waterGlowScale, 1);

    // Dynamic core light intensity
    coreLight.position.y = hoverBase + bowl.coreGroup.position.y;
    coreLight.intensity = 1.45 + breathLevel * 0.95 + resonanceImpulse * 1.15 + completedLevel * 0.75;

    // Sync shader uniforms
    backdrop.uniforms.uTime.value = elapsed;
    backdrop.uniforms.uBreath.value = breathLevel;
    backdrop.uniforms.uCompleted.value = completedLevel;

    water.uniforms.uTime.value = elapsed;
    water.uniforms.uBreath.value = breathLevel;
    water.uniforms.uResonance.value = resonanceImpulse;
    water.uniforms.uCompleted.value = completedLevel;
    water.uniforms.uBowlY.value = hoverBase;

    bowl.coreUniforms.uTime.value = elapsed;
    bowl.coreUniforms.uBreath.value = breathLevel;
    bowl.coreUniforms.uResonance.value = resonanceImpulse;
    bowl.coreUniforms.uCompleted.value = completedLevel;

    bowl.breathHaloUniforms.uTime.value = elapsed;
    bowl.breathHaloUniforms.uBreath.value = breathLevel;
    bowl.breathHaloUniforms.uResonance.value = resonanceImpulse;
    bowl.breathHaloUniforms.uCompleted.value = completedLevel;

    motes.uniforms.uTime.value = elapsed;
    motes.uniforms.uBreath.value = breathLevel;
    motes.uniforms.uCompleted.value = completedLevel;

    // Update fellow-sitter floating lotus lanterns
    lanterns.update(elapsed, dt, breathLevel, completedLevel);

    // Subtle organic camera drift + clamped gentle mouse/touch parallax
    pointerSmooth.lerp(pointerTarget, Math.min(1, dt * 2.4));
    const driftX = Math.sin(elapsed * 0.14) * 0.24 + Math.cos(elapsed * 0.085) * 0.11;
    const driftY = Math.cos(elapsed * 0.11) * 0.09;
    const driftZ = Math.sin(elapsed * 0.09) * 0.16;

    camera.position.set(
      baseCamPos.x + driftX + pointerSmooth.x * 0.48,
      baseCamPos.y + driftY - pointerSmooth.y * 0.20,
      baseCamPos.z + driftZ
    );
    camera.lookAt(cameraLookAt);
  }

  function animate(now) {
    if (disposed || paused || contextLost) {
      rafId = 0;
      return;
    }
    const current = typeof now === 'number' ? now : performance.now();
    const dt = clamp((current - lastNow) * 0.001, 0.001, 0.05);
    lastNow = current;

    stepFrame(dt);
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }

  // Render an immediate crisp opening frame and start the animation loop
  stepFrame(0.016);
  renderer.render(scene, camera);
  rafId = requestAnimationFrame(animate);

  return {
    mode: 'webgl',

    setBreath(phaseKey, progress, running) {
      if (disposed) return;
      const validPhase =
        phaseKey === 'inhale' || phaseKey === 'hold' || phaseKey === 'exhale' || phaseKey === 'idle'
          ? phaseKey
          : 'idle';
      breathPhase = validPhase;
      breathProgress = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
      breathRunning = Boolean(running);

      // Emit a whisper-quiet calming water ripple when exhale begins
      if (breathRunning && validPhase === 'exhale' && prevBreathPhase !== 'exhale') {
        spawnRipple(0.32, false);
      }
      prevBreathPhase = validPhase;
    },

    setSitters(sitters) {
      if (disposed) return;
      lanterns.applySitters(sitters);
    },

    triggerChimeRipple(intensity = 1) {
      if (disposed) return;
      spawnRipple(intensity, true);
    },

    setCompleted(done) {
      if (disposed) return;
      const nextDone = Boolean(done);
      completedTarget = nextDone ? 1 : 0;
      if (nextDone && !wasCompleted) {
        spawnRipple(1.18, true);
      }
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
        lastNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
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

      if (resizeObserver) {
        try {
          resizeObserver.disconnect();
        } catch (_) {}
        resizeObserver = null;
      }

      const disposedGeos = new Set();
      const disposedMats = new Set();
      scene.traverse((obj) => {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          try {
            obj.geometry.dispose();
          } catch (_) {}
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (let i = 0; i < mats.length; i++) {
            const m = mats[i];
            if (m && !disposedMats.has(m)) {
              disposedMats.add(m);
              try {
                m.dispose();
              } catch (_) {}
            }
          }
        }
      });

      try { glowTex.dispose(); } catch (_) {}
      try { goldTextures.map.dispose(); } catch (_) {}
      try { goldTextures.bumpMap.dispose(); } catch (_) {}
      try { goldTextures.roughnessMap.dispose(); } catch (_) {}
      if (envRT) {
        try { envRT.dispose(); } catch (_) {}
      }

      try {
        renderer.dispose();
      } catch (_) {}

      if (canvas.parentNode === containerEl) {
        containerEl.removeChild(canvas);
      }
    },
  };
}
