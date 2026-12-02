const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');

test('P1-1: 纯 Python RFC 8292 VAPID ES256 签名与 RFC 8291 aes128gcm 加密通过 Node OpenSSL 交叉解密校验', () => {
    // 1. 用 Node 原生 OpenSSL 生成客户端 P-256 订阅密钥与 16 字节 auth secret
    const uaEcdh = crypto.createECDH('prime256v1');
    uaEcdh.generateKeys();
    const uaPubB64 = uaEcdh.getPublicKey().toString('base64url');
    const authSecret = crypto.randomBytes(16);
    const authB64 = authSecret.toString('base64url');

    const pyOut = execFileSync('python3', ['-c', `
import json, sys, tempfile, os
sys.path.insert(0, ${JSON.stringify(path.join(root, 'deployment'))})
import webpush_crypto as wpc

with tempfile.TemporaryDirectory() as d:
    vapid = wpc.load_or_create_vapid_keys(os.path.join(d, "vapid.json"))
    hdrs = wpc.build_vapid_headers("https://fcm.googleapis.com", "mailto:admin@113688.xyz", vapid)
    payload = json.dumps({"title": "持仓视界", "body": "今晚对账出炉，今日偏差 0.21%"}, ensure_ascii=False).encode("utf-8")
    enc = wpc.encrypt_rfc8291_aes128gcm(payload, ${JSON.stringify(uaPubB64)}, ${JSON.stringify(authB64)})
    print(json.dumps({
        "publicKey": vapid["publicKey"],
        "authHeader": hdrs["Authorization"],
        "encryptedB64": wpc.b64url_encode(enc),
    }))
`], { encoding: 'utf8' }).trim();
    const data = JSON.parse(pyOut);

    // 2. 用 Node 原生 OpenSSL 验证 VAPID ES256 JWT 签名
    const jwtMatch = data.authHeader.match(/^vapid t=([^,]+), k=([^\s]+)$/);
    assert.ok(jwtMatch);
    const [hB64, cB64, sB64] = jwtMatch[1].split('.');
    const pubRaw = Buffer.from(data.publicKey, 'base64url');
    assert.equal(pubRaw.length, 65);
    const spkiPrefix = Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200', 'hex');
    const pubKeyObj = crypto.createPublicKey({ key: Buffer.concat([spkiPrefix, pubRaw]), format: 'der', type: 'spki' });
    const verified = crypto.verify(
        'sha256',
        Buffer.from(`${hB64}.${cB64}`),
        { key: pubKeyObj, dsaEncoding: 'ieee-p1363' },
        Buffer.from(sB64, 'base64url')
    );
    assert.equal(verified, true, 'VAPID ES256 JWT signature must verify under OpenSSL');

    // 3. 用 Node 原生 OpenSSL 解密 RFC 8291 aes128gcm 密文
    const encBuf = Buffer.from(data.encryptedB64, 'base64url');
    const salt = encBuf.subarray(0, 16);
    const rs = encBuf.readUInt32BE(16);
    const idLen = encBuf[20];
    assert.equal(rs, 4096);
    assert.equal(idLen, 65);
    const asPub = encBuf.subarray(21, 21 + 65);
    const ctAndTag = encBuf.subarray(21 + 65);
    const ct = ctAndTag.subarray(0, ctAndTag.length - 16);
    const tag = ctAndTag.subarray(ctAndTag.length - 16);

    const shared = uaEcdh.computeSecret(asPub);
    const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaEcdh.getPublicKey(), asPub]);
    const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, authSecret, keyInfo, 32));
    const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
    const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));

    const decipher = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ct), decipher.final()]);
    assert.equal(plain[plain.length - 1], 0x02);
    const parsed = JSON.parse(plain.subarray(0, plain.length - 1).toString('utf8'));
    assert.equal(parsed.body, '今晚对账出炉，今日偏差 0.21%');
});

test('P1-1: 交易日判断、双触点文案无金额、仅推送有持仓订阅者与 PushStore 隐私过滤', () => {
    const out = execFileSync('python3', ['-c', `
import json, sys, tempfile, os
from datetime import datetime, timezone, timedelta
sys.path.insert(0, ${JSON.stringify(path.join(root, 'deployment'))})
import push_dispatcher_mod
`].slice(0, 0).concat(['-c', `
import importlib.util, json, tempfile, os
from datetime import datetime, timezone, timedelta

def load_mod(name, p):
    spec = importlib.util.spec_from_file_location(name, p)
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m

disp = load_mod("push_disp", ${JSON.stringify(path.join(root, 'deployment/push-dispatcher.py'))})
srv = load_mod("med_srv", ${JSON.stringify(path.join(root, 'deployment/meditation-server.py'))})
BJ = timezone(timedelta(hours=8))

# 非交易日（周六与国庆）不推
assert disp.is_cn_trading_day(datetime(2026, 12, 5, 14, 30, tzinfo=BJ)) is False
assert disp.is_cn_trading_day(datetime(2026, 10, 1, 14, 30, tzinfo=BJ)) is False
assert disp.is_cn_trading_day(datetime(2026, 12, 2, 14, 30, tzinfo=BJ)) is True

with tempfile.TemporaryDirectory() as d:
    subs_f = os.path.join(d, "subs.json")
    vapid_f = os.path.join(d, "vapid.json")
    ps = srv.PushStore(subs_file=subs_f, vapid_file=vapid_f)
    # 订阅者 1：有持仓且混入金额字段（必须剥离）
    sc1, r1 = ps.subscribe({
        "subscription": {"endpoint": "https://fcm.googleapis.com/fcm/send/sub1", "keys": {"p256dh": "AAAA", "auth": "BBBB"}},
        "hasHoldings": True,
        "codes": ["005827", "018125"],
        "amount": 99999,
        "costAmount": 88888,
    })
    assert sc1 == 200 and r1["hasHoldings"] is True
    # 订阅者 2：无持仓（不得推送）
    sc2, r2 = ps.subscribe({
        "subscription": {"endpoint": "https://fcm.googleapis.com/fcm/send/sub2", "keys": {"p256dh": "CCCC", "auth": "DDDD"}},
        "hasHoldings": False,
        "codes": [],
    })
    assert sc2 == 200 and r2["hasHoldings"] is False

    raw_saved = open(subs_f, encoding="utf-8").read()
    assert "99999" not in raw_saved and "costAmount" not in raw_saved

    snap_path = ${JSON.stringify(path.join(root, 'zh/fund-catalog-snapshot.json'))}
    # 非交易日跳过
    r_sat = disp.dispatch_slot("1430", subs_f, vapid_f, snap_path, now_dt=datetime(2026, 12, 5, 14, 30, tzinfo=BJ), dry_run=True)
    assert r_sat["skipped"] is True and r_sat["sent"] == 0

    # 交易日 14:30 & 20:45 仅推 1 个有持仓用户，且文案绝不含金额
    r_1430 = disp.dispatch_slot("1430", subs_f, vapid_f, snap_path, now_dt=datetime(2026, 12, 2, 14, 30, tzinfo=BJ), dry_run=True)
    r_2045 = disp.dispatch_slot("2045", subs_f, vapid_f, snap_path, now_dt=datetime(2026, 12, 2, 20, 45, tzinfo=BJ), dry_run=True)
    assert r_1430["eligible"] == 1 and r_1430["sent"] == 1
    assert r_1430["previews"][0]["message"]["body"] == "持仓估值已更新，15:00 前决策窗"
    assert r_2045["eligible"] == 1 and r_2045["sent"] == 1
    body_2045 = r_2045["previews"][0]["message"]["body"]
    assert body_2045.startswith("今晚对账出炉，今日偏差 ") and body_2045.endswith("%")
    assert "¥" not in body_2045 and "元" not in body_2045
    print(json.dumps({"r1430": r_1430["previews"][0]["message"], "r2045": r_2045["previews"][0]["message"]}, ensure_ascii=False))
`]), { encoding: 'utf8' }).trim();
    const res = JSON.parse(out);
    assert.match(res.r1430.body, /持仓估值已更新，15:00 前决策窗/);
    assert.match(res.r2045.body, /今晚对账出炉，今日偏差 \d+\.\d{2}%/);
});
