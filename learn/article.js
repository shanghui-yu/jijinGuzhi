// 英文文章页：顶部阅读进度条 + 目录随滚动高亮当前小节。
(function () {
    'use strict';
    const article = document.querySelector('.article-body');
    if (!article) return;

    // 阅读进度：正文顶部到底部的滚动比例
    const bar = document.createElement('div');
    bar.className = 'read-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    let queued = false;
    function progress() {
        queued = false;
        const rect = article.getBoundingClientRect();
        const total = rect.height - window.innerHeight * 0.6;
        const done = Math.min(1, Math.max(0, (window.innerHeight * 0.4 - rect.top) / Math.max(1, total)));
        bar.style.transform = `scaleX(${done})`;
    }
    const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(progress); } };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    progress();

    // 目录高亮：最后一个越过视口上方 30% 的 h2
    const links = new Map();
    document.querySelectorAll('.aside-card a[href^="#"]').forEach(a => links.set(decodeURIComponent(a.getAttribute('href').slice(1)), a));
    const headings = [...article.querySelectorAll('h2[id]')].filter(h => links.has(h.id));
    if (!headings.length) return;
    let current = null;
    function spy() {
        const line = window.innerHeight * 0.3;
        let active = headings[0];
        for (const h of headings) { if (h.getBoundingClientRect().top <= line) active = h; else break; }
        if (active === current) return;
        if (current) { links.get(current.id).classList.remove('is-active'); links.get(current.id).removeAttribute('aria-current'); }
        current = active;
        links.get(active.id).classList.add('is-active');
        links.get(active.id).setAttribute('aria-current', 'location');
    }
    let spyQueued = false;
    window.addEventListener('scroll', () => { if (!spyQueued) { spyQueued = true; requestAnimationFrame(() => { spyQueued = false; spy(); }); } }, { passive: true });
    spy();
})();
