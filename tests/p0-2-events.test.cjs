const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');

test('P0-2: EventStore 只接收 6 个核心事件、剔除金额/份额/成本字段并落盘按日聚合', async () => {
    const tmpDir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'jijin-ev-'));
    const statsFile = path.join(tmpDir, 'stats.json');
    const eventsDir = path.join(tmpDir, 'events');

    // Find ephemeral port via python
    const pyScript = `
import socket, subprocess, sys, time, json, urllib.request, urllib.error, os

sock = socket.socket()
sock.bind(("127.0.0.1", 0))
port = sock.getsockname()[1]
sock.close()

proc = subprocess.Popen([
    sys.executable, ${JSON.stringify(path.join(root, 'deployment/meditation-server.py'))},
    "--host", "127.0.0.1",
    "--port", str(port),
    "--stats-file", ${JSON.stringify(statsFile)},
    "--events-dir", ${JSON.stringify(eventsDir)},
])

try:
    base = f"http://127.0.0.1:{port}"
    for _ in range(30):
        try:
            urllib.request.urlopen(base + "/api/meditation/status", timeout=0.5).read()
            break
        except Exception:
            time.sleep(0.05)

    samples = [
        {"event": "fund_search", "page": "/zh/?secret=123", "code": "018125", "isDemo": False, "amount": 99999, "shares": 888, "costPrice": 1.23},
        {"event": "holding_add", "page": "/zh/fund/005827.html", "code": "005827", "isDemo": False, "costAmount": 50000},
        {"event": "penetration_run", "page": "/zh/", "code": "161725", "isDemo": True, "profit": 3200},
        {"event": "reconcile_view", "page": "/zh/", "code": "", "isDemo": True},
        {"event": "push_subscribe", "page": "/zh/", "code": "", "isDemo": False},
        {"event": "share_click", "page": "/zh/fund/018125.html", "code": "018125", "isDemo": False},
    ]

    for item in samples:
        req = urllib.request.Request(
            base + "/api/event",
            data=json.dumps(item).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=2) as resp:
            assert resp.status == 200
            body = json.loads(resp.read().decode("utf-8"))
            assert body["ok"] is True
            rec = body["record"]
            assert set(rec.keys()) == {"event", "ts", "page", "code", "isDemo"}

    # 非白名单事件必须 400 拒绝
    bad_req = urllib.request.Request(
        base + "/api/event",
        data=json.dumps({"event": "ad_click", "page": "/zh/"}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        urllib.request.urlopen(bad_req, timeout=2)
        raise AssertionError("expected 400 for invalid event")
    except urllib.error.HTTPError as e:
        assert e.code == 400

    with urllib.request.urlopen(base + "/api/event/summary?days=7", timeout=2) as resp:
        summary = json.loads(resp.read().decode("utf-8"))
        assert summary["ok"] is True
        assert summary["total"] == 6
        assert summary["demoCount"] == 2
        assert summary["realCount"] == 4
        for ev in ["fund_search", "holding_add", "penetration_run", "reconcile_view", "push_subscribe", "share_click"]:
            assert summary["totalsByEvent"][ev] == 1

    # CLI 按日汇总验证
    cli_out = subprocess.check_output([
        sys.executable, ${JSON.stringify(path.join(root, 'deployment/event-summary.py'))},
        "--events-dir", ${JSON.stringify(eventsDir)},
        "--days", "7",
    ], text=True)
    print(cli_out.strip())
finally:
    proc.terminate()
    proc.wait(timeout=3)
`;
    const out = execFileSync('python3', ['-c', pyScript], { encoding: 'utf8' });
    assert.match(out, /总事件:\s*6/);
    assert.match(out, /隐私越界字段数:\s*0/);

    const jsonlFiles = fs.readdirSync(eventsDir).filter(f => f.startsWith('events-') && f.endsWith('.jsonl'));
    assert.equal(jsonlFiles.length, 1);
    const lines = fs.readFileSync(path.join(eventsDir, jsonlFiles[0]), 'utf8').trim().split('\n');
    assert.equal(lines.length, 6);
    for (const line of lines) {
        const parsed = JSON.parse(line);
        assert.deepEqual(Object.keys(parsed).sort(), ['code', 'event', 'isDemo', 'page', 'ts']);
        assert.ok(!line.includes('amount') && !line.includes('shares') && !line.includes('cost'));
        assert.ok(!parsed.page.includes('?'));
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('P0-2: Nginx 配置暴露 /api/event 且限制 /api/event/summary 仅本机可读，前端覆盖全部 6 个事件', () => {
    const nginx = fs.readFileSync(path.join(root, 'deployment/nginx-site.conf'), 'utf8');
    assert.match(nginx, /location\s*=\s*\/api\/event\s*\{[\s\S]*?127\.0\.0\.1:8788\/api\/event/);
    assert.match(nginx, /location\s*=\s*\/api\/event\/summary\s*\{[\s\S]*?allow 127\.0\.0\.1;[\s\S]*?deny all;/);

    const appJs = fs.readFileSync(path.join(root, 'zh/zh-app.js'), 'utf8');
    for (const ev of ['fund_search', 'holding_add', 'penetration_run', 'reconcile_view', 'push_subscribe', 'share_click']) {
        assert.ok(appJs.includes(`'${ev}'`), `zh-app.js missing event ${ev}`);
    }
});
