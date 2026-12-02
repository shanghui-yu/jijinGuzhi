const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');

test('P1-3: 端到端 AES-128-GCM 加密/解密、QR SVG 生成、服务端明文拒收与一键删除完整闭环', async () => {
    const appJs = fs.readFileSync(path.join(root, 'zh/zh-app.js'), 'utf8');
    const sliceStart = appJs.indexOf('function syncBytesToB64Url(');
    const sliceEnd = appJs.indexOf('\nfunction evaluatePwaPromptEligibility(');
    assert.ok(sliceStart > 0 && sliceEnd > sliceStart);

    const ctx = {
        crypto: webcrypto,
        TextEncoder,
        TextDecoder,
        btoa: s => Buffer.from(s, 'binary').toString('base64'),
        atob: s => Buffer.from(s, 'base64').toString('binary'),
        Uint8Array, Int8Array, Array, Math, String, Number, JSON, RegExp, Object
    };
    vm.runInNewContext(appJs.slice(sliceStart, sliceEnd), ctx);

    const samplePayload = {
        v: 1,
        holdings: [{ code: '005827', name: '易方达蓝筹精选混合', shares: 1000, costPrice: 1.25, costAmount: 1250 }],
        groups: ['核心']
    };
    const enc = await ctx.encryptSyncPayload(samplePayload);
    const parsed = ctx.parseSyncCodeString(enc.code);
    assert.ok(parsed && parsed.id === enc.id);
    assert.ok(!enc.ciphertext.includes('005827') && !enc.ciphertext.includes('1250'));

    // 生成标准 QR SVG（Version 5-L 37x37 + quiet zone -> viewBox 41x41）
    const svg = ctx.renderQrCodeSvg(`https://113688.xyz/zh/#sync=${enc.code}`, 136);
    assert.match(svg, /^<svg[^>]*viewBox="0 0 41 41"/);
    assert.ok((svg.match(/<rect x="/g) || []).length > 300);

    // 真实启动 Python SyncStore 服务端验收：拒收明文 -> PUT 密文 -> GET 密文 -> 解密还原 -> 错 Token 403 -> 正确 Token 一键删除 -> 再次 GET 404
    const pyCheck = `
import socket, subprocess, sys, time, json, urllib.request, urllib.error, tempfile, os

with tempfile.TemporaryDirectory() as d:
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    p = subprocess.Popen([
        sys.executable, ${JSON.stringify(path.join(root, 'deployment/meditation-server.py'))},
        "--host", "127.0.0.1", "--port", str(port), "--stats-file", os.path.join(d, "stats.json")
    ])
    try:
        base = f"http://127.0.0.1:{port}"
        for _ in range(30):
            try: urllib.request.urlopen(base + "/api/meditation/status", timeout=0.5).read(); break
            except Exception: time.sleep(0.05)

        # 1) 含明文 holdings 字段必须 400 拒绝
        bad = urllib.request.Request(base + "/api/sync", data=json.dumps({"id": ${JSON.stringify(enc.id)}, "holdings": []}).encode(), headers={"Content-Type": "application/json"}, method="POST")
        try:
            urllib.request.urlopen(bad, timeout=2); raise AssertionError("should reject plaintext")
        except urllib.error.HTTPError as e:
            assert e.code == 400

        # 2) 上传纯密文
        put = urllib.request.Request(base + "/api/sync", data=json.dumps({
            "id": ${JSON.stringify(enc.id)}, "iv": ${JSON.stringify(enc.iv)},
            "ciphertext": ${JSON.stringify(enc.ciphertext)}, "deleteTokenHash": ${JSON.stringify(enc.deleteTokenHash)}
        }).encode(), headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(put, timeout=2) as r:
            assert r.status == 200
            put_res = json.loads(r.read().decode())
            assert put_res["ok"] is True

        # 验证落盘文件不含任何明文金额或代码
        disk_raw = open(os.path.join(d, "sync", ${JSON.stringify(enc.id)} + ".json"), encoding="utf-8").read()
        assert "005827" not in disk_raw and "1250" not in disk_raw

        # 3) GET 取回密文
        with urllib.request.urlopen(base + "/api/sync/" + ${JSON.stringify(enc.id)}, timeout=2) as r:
            got = json.loads(r.read().decode())
            assert got["ciphertext"] == ${JSON.stringify(enc.ciphertext)}

        # 4) 错误删除 Token 必须 403
        bad_del = urllib.request.Request(base + "/api/sync/" + ${JSON.stringify(enc.id)}, headers={"X-Sync-Delete-Token": "0"*64}, method="DELETE")
        try:
            urllib.request.urlopen(bad_del, timeout=2); raise AssertionError("expected 403")
        except urllib.error.HTTPError as e:
            assert e.code == 403

        # 5) 正确删除 Token 一键物理删除
        ok_del = urllib.request.Request(base + "/api/sync/" + ${JSON.stringify(enc.id)}, headers={"X-Sync-Delete-Token": ${JSON.stringify(enc.deleteTokenHash)}}, method="DELETE")
        with urllib.request.urlopen(ok_del, timeout=2) as r:
            assert json.loads(r.read().decode())["deleted"] is True
        assert not os.path.exists(os.path.join(d, "sync", ${JSON.stringify(enc.id)} + ".json"))

        # 6) 删除后再次 GET 返回 404
        try:
            urllib.request.urlopen(base + "/api/sync/" + ${JSON.stringify(enc.id)}, timeout=2); raise AssertionError("expected 404")
        except urllib.error.HTTPError as e:
            assert e.code == 404

        print(json.dumps(got))
    finally:
        p.terminate(); p.wait(timeout=3)
`;
    const fetched = JSON.parse(execFileSync('python3', ['-c', pyCheck], { encoding: 'utf8' }).trim());
    const decrypted = await ctx.decryptSyncPayload(parsed.keyB64, fetched.iv, fetched.ciphertext);
    assert.deepEqual(decrypted, samplePayload);

    // 确认开启页明示同步字段、存储位置与一键删除按钮
    const zhHtml = fs.readFileSync(path.join(root, 'zh/index.html'), 'utf8');
    assert.ok(zhHtml.includes('开启前隐私与存储明示'));
    assert.ok(zhHtml.includes('同步字段'));
    assert.ok(zhHtml.includes('加密与存储位置'));
    assert.ok(zhHtml.includes('一键删除云端密文'));
});
