// 理财小工具公共脚本：表单绑定（含 URL 参数同步）、数字格式化、SVG 曲线图、表格渲染。
// 所有计算都在浏览器本地完成，不发送任何数据。
(function () {
    // 页面 <html lang="en"> 时使用英文格式：$、千分位、K/M/B
    const EN = (document.documentElement.lang || '').toLowerCase().startsWith('en');
    const CURRENCY = EN ? '$' : '¥';
    const nf2 = new Intl.NumberFormat(EN ? 'en-US' : 'zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    function money(v) {
        if (!Number.isFinite(v)) return '—';
        return (v < 0 ? '-' : '') + CURRENCY + nf2.format(Math.abs(v));
    }
    function signedMoney(v) {
        if (!Number.isFinite(v)) return '—';
        return (v > 0 ? '+' : '') + money(v);
    }
    // 大额简写：12.35万 / 1.20亿（英文 12.4K / 1.2M / 1.2B），用于坐标轴与提示
    function short(v) {
        if (!Number.isFinite(v)) return '—';
        const a = Math.abs(v);
        if (EN) {
            if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B';
            if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e8 ? 0 : 1) + 'M';
            if (a >= 1e3) return (v / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K';
            return String(Math.round(v));
        }
        if (a >= 1e8) return (v / 1e8).toFixed(2) + '亿';
        if (a >= 1e4) return (v / 1e4).toFixed(a >= 1e6 ? 0 : 1) + '万';
        return String(Math.round(v));
    }
    function pct(v, digits = 2, signed = false) {
        if (!Number.isFinite(v)) return '—';
        return (signed && v > 0 ? '+' : '') + v.toFixed(digits) + '%';
    }
    function profitClass(v) {
        return v > 0 ? 'gain' : v < 0 ? 'loss' : '';
    }

    // 读取表单：number 输入转数字，radio 取选中值
    function readForm(form) {
        const values = {};
        for (const el of form.elements) {
            if (!el.name || (el.type === 'radio' && !el.checked)) continue;
            values[el.name] = el.type === 'number' || el.type === 'range' ? parseFloat(el.value) : el.value;
        }
        return values;
    }

    // 绑定表单：URL 参数预填 → 输入即算 → 结果参数写回 URL，便于分享
    function bind(form, compute, { syncOnLoad = true } = {}) {
        const params = new URLSearchParams(location.search);
        for (const el of form.elements) {
            if (!el.name || !params.has(el.name)) continue;
            if (el.type === 'radio') el.checked = el.value === params.get(el.name);
            else el.value = params.get(el.name);
        }
        // range 与同名数字框联动：data-sync 指向数字框 name
        form.querySelectorAll('input[type=range][data-sync]').forEach(range => {
            const box = form.elements[range.dataset.sync];
            range.value = box.value;
            range.addEventListener('input', () => { box.value = range.value; });
            box.addEventListener('input', () => { range.value = box.value; });
        });
        let queued = false;
        const run = () => {
            queued = false;
            const values = readForm(form);
            compute(values);
            // 只更新本表单的参数，保留页面上其他表单的参数
            const next = new URLSearchParams(location.search);
            for (const [k, v] of Object.entries(values)) {
                if (v !== '' && !Number.isNaN(v)) next.set(k, v); else next.delete(k);
            }
            history.replaceState(null, '', location.pathname + '?' + next.toString());
        };
        const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
        form.addEventListener('input', schedule);
        form.addEventListener('change', schedule);
        form.addEventListener('submit', e => { e.preventDefault(); schedule(); });
        if (syncOnLoad) run();
        else compute(readForm(form));
    }

    // 数字滚动到目标值
    function countTo(el, value, format) {
        if (!el) return;
        const from = Number(el.dataset.value) || 0;
        el.dataset.value = value;
        if (!Number.isFinite(value) || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = format(value); return; }
        const start = performance.now();
        const step = now => {
            const t = Math.min((now - start) / 450, 1);
            const eased = 1 - Math.pow(1 - t, 3);
            el.textContent = format(from + (value - from) * eased);
            if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    }

    // 曲线图：series = [{ name, values, color, area }]，labels 与 values 等长
    // 坐标系宽度跟随容器（上限 720），手机上文字不随整体缩小；容器宽度变化时重绘
    const chartWidth = host => Math.round(Math.max(300, Math.min(720, host.clientWidth || 720)));
    function chart(host, options) {
        const { labels, series, format = short, tipFormat = money } = options;
        const W = chartWidth(host), H = W < 520 ? 230 : 260, P = { l: 52, r: 14, t: 14, b: 28 };
        host._chart = { options, W };
        if (!host._chartObserver && 'ResizeObserver' in window) {
            host._chartObserver = new ResizeObserver(() => {
                if (host._chart && Math.abs(chartWidth(host) - host._chart.W) > 24) chart(host, host._chart.options);
            });
            host._chartObserver.observe(host);
        }
        const n = labels.length;
        const all = series.flatMap(s => s.values).filter(Number.isFinite);
        let lo = Math.min(0, ...all), hi = Math.max(0, ...all);
        if (hi === lo) hi = lo + 1;
        hi += (hi - lo) * 0.06;
        const x = i => P.l + (n <= 1 ? 0 : i / (n - 1)) * (W - P.l - P.r);
        const y = v => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
        let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${series.map(s => s.name).join(EN ? ', ' : '、')}${EN ? ' chart' : '走势图'}"><defs>`;
        series.forEach((s, k) => {
            svg += `<linearGradient id="g${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".22"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient>`;
        });
        svg += '</defs>';
        for (let g = 0; g <= 4; g++) {
            const v = lo + (hi - lo) * g / 4, gy = y(v);
            svg += `<line class="chart-grid" x1="${P.l}" x2="${W - P.r}" y1="${gy}" y2="${gy}"/><text class="chart-axis" x="${P.l - 8}" y="${gy + 3}" text-anchor="end">${format(v)}</text>`;
        }
        const ticks = n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1];
        ticks.forEach((i, k) => {
            const anchor = k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle';
            svg += `<text class="chart-axis" x="${x(i)}" y="${H - 8}" text-anchor="${anchor}">${labels[i]}</text>`;
        });
        series.forEach((s, k) => {
            const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
            if (s.area !== false && n > 1) svg += `<path class="chart-area" fill="url(#g${k})" d="M${pts.join('L')}L${x(n - 1)},${y(Math.max(lo, 0))}L${x(0)},${y(Math.max(lo, 0))}Z"/>`;
            svg += `<path class="chart-line draw" stroke="${s.color}" d="M${pts.join('L')}"/>`;
        });
        svg += `<line class="chart-cross" y1="${P.t}" y2="${H - P.b}" x1="-10" x2="-10" visibility="hidden"/>`;
        series.forEach(s => { svg += `<circle class="chart-dot" r="4" fill="#fff" stroke="${s.color}" stroke-width="2" visibility="hidden"/>`; });
        svg += `<rect x="${P.l}" y="${P.t}" width="${W - P.l - P.r}" height="${H - P.t - P.b}" fill="transparent"/></svg><div class="chart-tip" hidden></div>`;
        host.innerHTML = svg;
        host.querySelectorAll('.chart-line.draw').forEach(p => p.style.setProperty('--len', Math.ceil(p.getTotalLength ? p.getTotalLength() : 2000)));

        const el = host.querySelector('svg'), tip = host.querySelector('.chart-tip');
        const cross = host.querySelector('.chart-cross'), dots = host.querySelectorAll('.chart-dot');
        const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dots.forEach(d => d.setAttribute('visibility', 'hidden')); };
        el.addEventListener('pointermove', e => {
            const r = el.getBoundingClientRect();
            const vx = (e.clientX - r.left) / r.width * W;
            const i = Math.max(0, Math.min(n - 1, Math.round((vx - P.l) / (W - P.l - P.r) * (n - 1))));
            cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
            let top = H;
            series.forEach((s, k) => {
                dots[k].setAttribute('cx', x(i)); dots[k].setAttribute('cy', y(s.values[i])); dots[k].setAttribute('visibility', 'visible');
                top = Math.min(top, y(s.values[i]));
            });
            tip.innerHTML = `<div>${labels[i]}</div>` + series.map(s => `<div><i style="background:${s.color}"></i>${s.name} <b>${tipFormat(s.values[i])}</b></div>`).join('');
            tip.hidden = false;
            const px = x(i) / W * r.width;
            tip.style.left = Math.max(70, Math.min(r.width - 70, px)) + 'px';
            tip.style.top = Math.max(60, top / H * r.height) + 'px';
        });
        el.addEventListener('pointerleave', hide);
    }

    function table(tbody, rows) {
        tbody.innerHTML = rows.map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('');
    }

    window.ToolKit = { money, signedMoney, short, pct, profitClass, readForm, bind, countTo, chart, table };
})();
