const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

test('P1-2: manifest.webmanifest、192/512 PNG 图标、SW 与 HTML 标签完整有效', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'zh/manifest.webmanifest'), 'utf8'));
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.start_url, '/zh/?source=pwa');
    assert.equal(manifest.background_color, '#F7F5EF');
    assert.equal(manifest.theme_color, '#14532D');
    assert.equal(manifest.icons.length, 2);

    for (const [rel, expectedSize] of [['assets/pwa-icon-192.png', 192], ['assets/pwa-icon-512.png', 512]]) {
        const buf = fs.readFileSync(path.join(root, rel));
        assert.deepEqual(buf.subarray(0, 8), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        assert.equal(buf.readUInt32BE(16), expectedSize);
        assert.equal(buf.readUInt32BE(20), expectedSize);
    }

    const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
    assert.ok(zhHtml.includes('<link rel="manifest" href="/zh/manifest.webmanifest"/>'));
    assert.ok(zhHtml.includes('id="pwa-install-banner"'));
    const swJs = fs.readFileSync(path.join(root, 'zh/sw.js'), 'utf8');
    assert.ok(swJs.includes("self.addEventListener('fetch'") && swJs.includes("self.addEventListener('push'"));
});

test('P1-2: 安装引导仅在第 2 次访问或刚录完持仓触发一次，被拒后 30 天内不再弹', () => {
    const appJs = fs.readFileSync(path.join(root, 'zh/zh-app.js'), 'utf8');
    const fnMatch = appJs.match(/const PWA_DISMISS_COOLDOWN_MS = [\s\S]*?function evaluatePwaPromptEligibility\([\s\S]*?\n\}/);
    assert.ok(fnMatch);
    const ctx = {};
    vm.runInNewContext(fnMatch[0] + '\nthis.PWA_DISMISS_COOLDOWN_MS = PWA_DISMISS_COOLDOWN_MS;', ctx);

    const DAY = 24 * 60 * 60 * 1000;
    const now = Date.parse('2026-12-02T10:00:00+08:00');
    assert.equal(ctx.PWA_DISMISS_COOLDOWN_MS, 30 * DAY);

    // 第 1 次访问：绝不弹
    assert.equal(ctx.evaluatePwaPromptEligibility({ visitCount: 1, trigger: 'visit', nowMs: now, dismissedUntilMs: 0, isInstalled: false, canPrompt: true }), false);
    // 第 2 次访问：弹出
    assert.equal(ctx.evaluatePwaPromptEligibility({ visitCount: 2, trigger: 'visit', nowMs: now, dismissedUntilMs: 0, isInstalled: false, canPrompt: true }), true);
    // 第 3 次访问（未录持仓）：不重复弹
    assert.equal(ctx.evaluatePwaPromptEligibility({ visitCount: 3, trigger: 'visit', nowMs: now, dismissedUntilMs: 0, isInstalled: false, canPrompt: true }), false);
    // 刚录完持仓（第 1 次或第 3 次访问）：弹出
    assert.equal(ctx.evaluatePwaPromptEligibility({ visitCount: 1, trigger: 'holding_added', nowMs: now, dismissedUntilMs: 0, isInstalled: false, canPrompt: true }), true);
    // 被拒后 29 天内：无论第 2 次访问还是录持仓都不弹
    const dismissedUntil = now + 30 * DAY;
    assert.equal(ctx.evaluatePwaPromptEligibility({ visitCount: 2, trigger: 'visit', nowMs: now + 29 * DAY, dismissedUntilMs: dismissedUntil, isInstalled: false, canPrompt: true }), false);
    assert.equal(ctx.evaluatePwaPromptEligibility({ visitCount: 2, trigger: 'holding_added', nowMs: now + 29 * DAY, dismissedUntilMs: dismissedUntil, isInstalled: false, canPrompt: true }), false);
    // 满 30 天后重新允许在录持仓时提示
    assert.equal(ctx.evaluatePwaPromptEligibility({ visitCount: 5, trigger: 'holding_added', nowMs: now + 30 * DAY + 1000, dismissedUntilMs: dismissedUntil, isInstalled: false, canPrompt: true }), true);
    // 已安装独立模式：绝不弹
    assert.equal(ctx.evaluatePwaPromptEligibility({ visitCount: 2, trigger: 'visit', nowMs: now, dismissedUntilMs: 0, isInstalled: true, canPrompt: true }), false);
});
