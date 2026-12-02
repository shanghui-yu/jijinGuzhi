// 英文首页：首屏定投演示（公式与 /en/tools/dca.html 一致）+ 区块滚动进入。
(function () {
    'use strict';
    window.__revealReady = true;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

    // ---- 滚动进入 ----
    const revealTargets = document.querySelectorAll('.home-head, .cat-panel, .home-learn .learn-card, .how-step, .how-author');
    if (document.documentElement.classList.contains('js-reveal') && 'IntersectionObserver' in window) {
        const groups = new Map();
        revealTargets.forEach(el => {
            const key = el.parentElement;
            const i = groups.get(key) || 0;
            groups.set(key, i + 1);
            el.style.setProperty('--i', i);
        });
        const io = new IntersectionObserver(entries => {
            for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-in'); io.unobserve(entry.target); }
        }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
        revealTargets.forEach(el => io.observe(el));
    } else {
        revealTargets.forEach(el => el.classList.add('is-in'));
    }

    // ---- 首屏演示 ----
    const demo = document.getElementById('hero-demo');
    if (!demo) return;
    const form = demo.querySelector('form');
    const el = id => demo.querySelector(`[data-out="${id}"]`);
    const svg = demo.querySelector('svg');
    const W = 360, H = 112, PAD_TOP = 12, SAMPLES = 49;
    const pathTotal = svg.querySelector('.demo-area-total');
    const pathTotalLine = svg.querySelector('.demo-line-total');
    const pathPaid = svg.querySelector('.demo-area-paid');
    const pathPaidLine = svg.querySelector('.demo-line-paid');
    const dot = svg.querySelector('.demo-dot');
    const halo = svg.querySelector('.demo-halo');

    // DCA 计算器的口径：每期利率 r = (1 + 年化)^(1/12) − 1，期初投入
    function fv(amount, rate, months) {
        if (months <= 0) return 0;
        const r = Math.pow(1 + rate / 100, 1 / 12) - 1;
        return r === 0 ? amount * months : amount * (Math.pow(1 + r, months) - 1) / r * (1 + r);
    }

    function targetPoints(amount, rate, years) {
        const end = fv(amount, rate, years * 12);
        const max = end * 1.04 || 1;
        const total = [], paid = [];
        for (let k = 0; k < SAMPLES; k++) {
            const months = Math.round(years * 12 * k / (SAMPLES - 1));
            const x = W * k / (SAMPLES - 1);
            total.push([x, H - (H - PAD_TOP) * fv(amount, rate, months) / max]);
            paid.push([x, H - (H - PAD_TOP) * amount * months / max]);
        }
        return { total, paid };
    }

    const line = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
    const area = pts => `${line(pts)}L${W} ${H}L0 ${H}Z`;

    let current = null, frame = 0;
    function draw(pts) {
        pathTotal.setAttribute('d', area(pts.total));
        pathTotalLine.setAttribute('d', line(pts.total));
        pathPaid.setAttribute('d', area(pts.paid));
        pathPaidLine.setAttribute('d', line(pts.paid));
        const [x, y] = pts.total[pts.total.length - 1];
        dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1));
        halo.setAttribute('cx', x.toFixed(1)); halo.setAttribute('cy', y.toFixed(1));
    }
    function morph(next) {
        cancelAnimationFrame(frame);
        if (!current || reduce) { current = next; draw(next); return; }
        const from = current, start = performance.now(), dur = 520;
        const ease = t => 1 - Math.pow(1 - t, 3);
        const lerp = (a, b, t) => a.map(([x, y], i) => [x, y + (b[i][1] - y) * t]);
        const step = now => {
            const t = ease(Math.min(1, (now - start) / dur));
            current = { total: lerp(from.total, next.total, t), paid: lerp(from.paid, next.paid, t) };
            draw(current);
            if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
    }

    const shown = new Map();
    function tween(node, value) {
        const from = shown.has(node) ? shown.get(node) : value;
        shown.set(node, value);
        if (reduce || from === value) { node.textContent = usd.format(value); return; }
        const start = performance.now(), dur = 520;
        const step = now => {
            if (shown.get(node) !== value) return;
            const t = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - t, 3);
            node.textContent = usd.format(from + (value - from) * e);
            if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    }

    function fill(range) {
        const p = (range.value - range.min) / (range.max - range.min) * 100;
        range.style.setProperty('--fill', `${p}%`);
    }

    function update(announce) {
        const amount = Number(form.elements.amount.value);
        const years = Number(form.elements.years.value);
        const rate = Number(form.elements.rate.value);
        const end = fv(amount, rate, years * 12);
        const paid = amount * years * 12;
        el('amount').textContent = usd.format(amount);
        el('years').textContent = `${years} years`;
        el('caption').textContent = `after ${years} years of ${usd.format(amount)} a month at ${rate}%`;
        tween(el('total'), end);
        tween(el('paid'), paid);
        tween(el('growth'), end - paid);
        el('growth-share').textContent = `${Math.round((end - paid) / end * 100)}% of the ending balance`;
        demo.querySelector('.demo-open').href = `/en/tools/dca.html?amount=${amount}&freq=12&rate=${rate}&years=${years}`;
        form.querySelectorAll('input[type=range]').forEach(fill);
        if (announce) el('live').textContent = `Ending balance ${usd.format(end)} after ${years} years of ${usd.format(amount)} a month at ${rate}%.`;
        morph(targetPoints(amount, rate, years));
    }

    form.addEventListener('input', () => update(false));
    form.addEventListener('change', () => update(true));
    form.addEventListener('submit', e => e.preventDefault());
    demo.classList.add('is-live');
    update(false);
})();
