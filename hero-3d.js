// 首屏背景：粒子波浪（2D canvas 透视投影，不依赖 three.js）；工具入口卡片的鼠标光斑。
// 无 canvas、开启"减少动态效果"时保留 CSS 渐变背景。

document.addEventListener('pointermove', event => {
    const card = event.target.closest && event.target.closest('.tool-entry');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    card.style.setProperty('--my', `${event.clientY - rect.top}px`);
}, { passive: true });

const canvas = document.querySelector('.hero-canvas');
const hero = canvas && canvas.parentElement;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ctx = canvas && canvas.getContext('2d');
if (ctx && hero && !reduceMotion) {
    const bootWave = () => {
        if (typeof requestIdleCallback === 'function') {
            requestIdleCallback(() => initWave(), { timeout: 1200 });
        } else {
            setTimeout(initWave, 150);
        }
    };
    if (document.readyState === 'complete') bootWave();
    else window.addEventListener('load', bootWave, { once: true });
}

function initWave() {
    const compact = window.innerWidth < 800;
    const cols = compact ? 60 : 108;
    const rows = compact ? 28 : 40;
    const spacing = compact ? 0.23 : 0.26;
    const count = cols * rows;
    // 世界坐标（与旧 three.js 版一致：点阵绕 y 轴转 -0.18）
    const baseX = new Float32Array(count), baseZ = new Float32Array(count);
    const rot = -0.18, cr = Math.cos(rot), sr = Math.sin(rot);
    for (let x = 0, i = 0; x < cols; x++) for (let z = 0; z < rows; z++, i++) {
        baseX[i] = (x - cols / 2) * spacing;
        baseZ[i] = (z - rows / 2) * spacing;
    }
    // 高度 → 颜色（薄荷绿到金色），直接写入像素缓冲
    const low = [74, 199, 148], high = [245, 212, 133];
    let image = null, pixels = null, pw = 0, ph = 0;

    let width = 0, height = 0, dpr = 1, focal = 1;
    const cam = { x: 0, y: 2.6, z: 8.5 };
    const pointer = { x: 0, y: 0 }, pointerTarget = { x: 0, y: 0 };
    hero.addEventListener('pointermove', event => {
        const rect = hero.getBoundingClientRect();
        pointerTarget.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointerTarget.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { pointerTarget.x = 0; pointerTarget.y = 0; }, { passive: true });

    function resize() {
        const rect = hero.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        dpr = 1; // 粒子很小，1 倍分辨率足够，像素缓冲开销减半以上
        width = rect.width; height = rect.height;
        pw = Math.round(width * dpr); ph = Math.round(height * dpr);
        canvas.width = pw; canvas.height = ph;
        image = ctx.createImageData(pw, ph); pixels = image.data;
        const aspect = width / height;
        cam.z = aspect < 1 ? 11 : 8.5;
        focal = (height / 2) / Math.tan((48 * Math.PI / 180) / 2);
    }
    new ResizeObserver(resize).observe(hero);
    resize();

    let time = 0, last = performance.now(), drawn = 0, frame = 0, visible = true;
    new IntersectionObserver(entries => { visible = entries[0].isIntersecting; if (visible) start(); }).observe(hero);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });

    function render(now) {
        frame = 0;
        if (!visible || document.hidden || !width || !pixels) return;
        if (now - drawn < 31) { frame = requestAnimationFrame(render); return; }
        drawn = now;
        const delta = Math.min((now - last) / 1000, 0.05);
        last = now;
        time += delta;
        pointer.x += (pointerTarget.x - pointer.x) * 0.05;
        pointer.y += (pointerTarget.y - pointer.y) * 0.05;
        cam.x += (pointer.x * 0.6 - cam.x) * 0.05;

        // 相机朝向 (0, 1.5, 0)
        let fx = -cam.x, fy = 1.5 - cam.y, fz = -cam.z;
        const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
        let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz); rx /= rl; rz /= rl; // right = forward × up(0,1,0)
        const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;               // up = right × forward
        const px = pointer.x * 7, pz = pointer.y * 3;

        pixels.fill(0);
        const size = (compact ? 2.4 : 2.0) * 7 * dpr;
        for (let i = 0; i < count; i++) {
            const x0 = baseX[i], z0 = baseZ[i];
            let h = Math.sin(x0 * 0.55 + time * 0.7) * 0.32 + Math.cos(z0 * 0.75 + time * 0.55) * 0.22 + Math.sin((x0 + z0) * 0.32 + time * 0.35) * 0.18;
            const dx = x0 - px, dz = z0 - pz, dd = dx * dx + dz * dz;
            if (dd < 40) { const d = Math.sqrt(dd); h += Math.exp(-dd * 0.18) * 0.45 * Math.sin(time * 2.2 - d * 1.6); }
            const wx = x0 * cr + z0 * sr, wz = -x0 * sr + z0 * cr;
            const vx = wx - cam.x, vy = h - cam.y, vz = wz - cam.z;
            const depth = vx * fx + vy * fy + vz * fz;
            if (depth < 0.5) continue;
            const fade = smooth(17, 6, depth) * smooth(15, 9, Math.abs(x0));
            if (fade < 0.02) continue;
            const sx = (width / 2 + (vx * rx + vz * rz) / depth * focal) * dpr;
            const sy = (height / 2 - (vx * ux + vy * uy + vz * uz) / depth * focal) * dpr;
            const s = Math.max(1, Math.round(size / depth));
            const x1 = Math.round(sx - s / 2), y1 = Math.round(sy - s / 2);
            if (x1 < 0 || y1 < 0 || x1 + s > pw || y1 + s > ph) continue;
            const t = smooth(-0.25, 0.55, h);
            const r = low[0] + (high[0] - low[0]) * t, g = low[1] + (high[1] - low[1]) * t, b = low[2] + (high[2] - low[2]) * t;
            const a = fade * 204;
            for (let yy = y1; yy < y1 + s; yy++) {
                for (let o = (yy * pw + x1) * 4, end = o + s * 4; o < end; o += 4) {
                    if (pixels[o + 3] >= a) continue;
                    pixels[o] = r; pixels[o + 1] = g; pixels[o + 2] = b; pixels[o + 3] = a;
                }
            }
        }
        ctx.putImageData(image, 0, 0);
        frame = requestAnimationFrame(render);
    }
    function smooth(e0, e1, x) { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
    function start() { if (frame) return; last = performance.now(); frame = requestAnimationFrame(render); }

    start();
    canvas.classList.add('ready');
}
