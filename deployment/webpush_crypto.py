#!/usr/bin/env python3
"""Zero-dependency RFC 8292 (VAPID ES256) + RFC 8291 (aes128gcm) Web Push crypto.

Pure Python 3.11+ standard library implementation over NIST P-256 (secp256r1)
and AES-128-GCM, verified against OpenSSL / Node.js node:crypto.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import struct
import time

# ===== NIST P-256 (secp256r1) Curve Parameters =====
P256_P = 0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF
P256_A = P256_P - 3
P256_B = 0x5AC635D8AA3A93E7B3EBBD55769886BC651D06B0CC53B0F63BCE3C3E27D2604B
P256_N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
P256_GX = 0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296
P256_GY = 0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5
P256_G = (P256_GX, P256_GY)


def b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def b64url_decode(text: str) -> bytes:
    s = text.strip()
    pad = "=" * ((4 - len(s) % 4) % 4)
    return base64.urlsafe_b64decode(s + pad)


def _point_add(p1: tuple[int, int] | None, p2: tuple[int, int] | None) -> tuple[int, int] | None:
    if p1 is None:
        return p2
    if p2 is None:
        return p1
    x1, y1 = p1
    x2, y2 = p2
    if x1 == x2:
        if (y1 + y2) % P256_P == 0:
            return None
        lam = ((3 * x1 * x1 + P256_A) * pow(2 * y1, -1, P256_P)) % P256_P
    else:
        lam = ((y2 - y1) * pow(x2 - x1, -1, P256_P)) % P256_P
    x3 = (lam * lam - x1 - x2) % P256_P
    y3 = (lam * (x1 - x3) - y1) % P256_P
    return (x3, y3)


def _scalar_mul(k: int, point: tuple[int, int]) -> tuple[int, int] | None:
    k %= P256_N
    result: tuple[int, int] | None = None
    addend: tuple[int, int] | None = point
    while k:
        if k & 1:
            result = _point_add(result, addend)
        addend = _point_add(addend, addend)
        k >>= 1
    return result


def _is_on_curve(point: tuple[int, int]) -> bool:
    x, y = point
    if not (0 <= x < P256_P and 0 <= y < P256_P):
        return False
    return (y * y - (x * x * x + P256_A * x + P256_B)) % P256_P == 0


def generate_p256_keypair() -> tuple[bytes, bytes]:
    """Return (private_32bytes, uncompressed_public_65bytes)."""
    d = secrets.randbelow(P256_N - 1) + 1
    pub = _scalar_mul(d, P256_G)
    assert pub is not None
    priv_bytes = d.to_bytes(32, "big")
    pub_bytes = b"\x04" + pub[0].to_bytes(32, "big") + pub[1].to_bytes(32, "big")
    return priv_bytes, pub_bytes


def load_or_create_vapid_keys(key_file: str) -> dict:
    if os.path.exists(key_file):
        with open(key_file, encoding="utf-8") as fh:
            data = json.load(fh)
        if data.get("privateKey") and data.get("publicKey"):
            return data
    priv, pub = generate_p256_keypair()
    data = {
        "privateKey": b64url_encode(priv),
        "publicKey": b64url_encode(pub),
        "createdAt": int(time.time()),
    }
    os.makedirs(os.path.dirname(os.path.abspath(key_file)), exist_ok=True)
    tmp = key_file + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2)
    os.chmod(tmp, 0o600)
    os.replace(tmp, key_file)
    return data


def ecdsa_sign_p256(private_bytes: bytes, message: bytes) -> bytes:
    """Sign message with SHA-256 + P-256 ECDSA, returning 64-byte raw (r||s) for JWT ES256."""
    d = int.from_bytes(private_bytes, "big")
    z = int.from_bytes(hashlib.sha256(message).digest(), "big")
    while True:
        k = secrets.randbelow(P256_N - 1) + 1
        pt = _scalar_mul(k, P256_G)
        if pt is None:
            continue
        r = pt[0] % P256_N
        if r == 0:
            continue
        s = (pow(k, -1, P256_N) * (z + r * d)) % P256_N
        if s == 0:
            continue
        return r.to_bytes(32, "big") + s.to_bytes(32, "big")


def ecdh_shared_secret(private_bytes: bytes, peer_uncompressed_pub: bytes) -> bytes:
    if len(peer_uncompressed_pub) != 65 or peer_uncompressed_pub[0] != 4:
        raise ValueError("invalid peer P-256 uncompressed public key")
    px = int.from_bytes(peer_uncompressed_pub[1:33], "big")
    py = int.from_bytes(peer_uncompressed_pub[33:65], "big")
    if not _is_on_curve((px, py)):
        raise ValueError("peer public key not on P-256")
    d = int.from_bytes(private_bytes, "big")
    shared = _scalar_mul(d, (px, py))
    if shared is None:
        raise ValueError("invalid ECDH shared point")
    return shared[0].to_bytes(32, "big")


def build_vapid_headers(audience: str, subject: str, vapid_keys: dict, ttl_seconds: int = 3600) -> dict[str, str]:
    header = b64url_encode(json.dumps({"typ": "JWT", "alg": "ES256"}, separators=(",", ":")).encode("utf-8"))
    claims = b64url_encode(json.dumps({
        "aud": audience,
        "exp": int(time.time()) + ttl_seconds,
        "sub": subject,
    }, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header}.{claims}".encode("ascii")
    sig = b64url_encode(ecdsa_sign_p256(b64url_decode(vapid_keys["privateKey"]), signing_input))
    jwt = f"{header}.{claims}.{sig}"
    pub = vapid_keys["publicKey"]
    return {
        "Authorization": f"vapid t={jwt}, k={pub}",
        "Crypto-Key": f"p256ecdsa={pub}",
    }


# ===== Pure-Python AES-128 & GCM (FIPS 197 + SP 800-38D) =====
_SBOX = (
    0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
    0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
    0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
    0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
    0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
    0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
    0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
    0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
    0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
    0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
    0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
    0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
    0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
    0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
    0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
    0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16,
)
_RCON = (0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1B, 0x36)


def _xtime(a: int) -> int:
    return ((a << 1) ^ 0x1B) & 0xFF if (a & 0x80) else (a << 1)


def _aes128_expand_key(key: bytes) -> list[list[int]]:
    assert len(key) == 16
    w = [list(key[i : i + 4]) for i in range(0, 16, 4)]
    for i in range(4, 44):
        temp = w[i - 1][:]
        if i % 4 == 0:
            temp = [_SBOX[temp[1]] ^ _RCON[i // 4 - 1], _SBOX[temp[2]], _SBOX[temp[3]], _SBOX[temp[0]]]
        w.append([w[i - 4][j] ^ temp[j] for j in range(4)])
    return [sum(w[r * 4 : (r + 1) * 4], []) for r in range(11)]


def _aes128_encrypt_block(round_keys: list[list[int]], block: bytes) -> bytes:
    s = [block[i] ^ round_keys[0][i] for i in range(16)]
    for r in range(1, 11):
        s = [_SBOX[b] for b in s]
        # ShiftRows (column-major state)
        s = [
            s[0], s[5], s[10], s[15],
            s[4], s[9], s[14], s[3],
            s[8], s[13], s[2], s[7],
            s[12], s[1], s[6], s[11],
        ]
        if r < 10:
            for c in range(0, 16, 4):
                a0, a1, a2, a3 = s[c], s[c + 1], s[c + 2], s[c + 3]
                t = a0 ^ a1 ^ a2 ^ a3
                s[c] ^= t ^ _xtime(a0 ^ a1)
                s[c + 1] ^= t ^ _xtime(a1 ^ a2)
                s[c + 2] ^= t ^ _xtime(a2 ^ a3)
                s[c + 3] ^= t ^ _xtime(a3 ^ a0)
        rk = round_keys[r]
        s = [s[i] ^ rk[i] for i in range(16)]
    return bytes(s)


def _gf_mul(x: int, y: int) -> int:
    z = 0
    v = y
    for i in range(127, -1, -1):
        if (x >> i) & 1:
            z ^= v
        lsb = v & 1
        v >>= 1
        if lsb:
            v ^= 0xE1000000000000000000000000000000
    return z


def _ghash(h_int: int, aad: bytes, ciphertext: bytes) -> bytes:
    y = 0
    for data in (aad, ciphertext):
        pad = (-len(data)) % 16
        buf = data + (b"\x00" * pad)
        for i in range(0, len(buf), 16):
            y = _gf_mul(y ^ int.from_bytes(buf[i : i + 16], "big"), h_int)
    len_block = struct.pack(">QQ", len(aad) * 8, len(ciphertext) * 8)
    y = _gf_mul(y ^ int.from_bytes(len_block, "big"), h_int)
    return y.to_bytes(16, "big")


def aes128_gcm_encrypt(key: bytes, nonce: bytes, plaintext: bytes, aad: bytes = b"") -> bytes:
    """Return ciphertext || 16-byte authentication tag."""
    assert len(key) == 16 and len(nonce) == 12
    rks = _aes128_expand_key(key)
    h_int = int.from_bytes(_aes128_encrypt_block(rks, b"\x00" * 16), "big")
    j0 = nonce + b"\x00\x00\x00\x01"
    ct = bytearray()
    ctr = 2
    for i in range(0, len(plaintext), 16):
        ks = _aes128_encrypt_block(rks, nonce + struct.pack(">I", ctr))
        chunk = plaintext[i : i + 16]
        ct.extend(chunk[j] ^ ks[j] for j in range(len(chunk)))
        ctr += 1
    s = _ghash(h_int, aad, bytes(ct))
    ek0 = _aes128_encrypt_block(rks, j0)
    tag = bytes(s[i] ^ ek0[i] for i in range(16))
    return bytes(ct) + tag


def _hkdf_extract(salt: bytes, ikm: bytes) -> bytes:
    return hmac.new(salt, ikm, hashlib.sha256).digest()


def _hkdf_expand(prk: bytes, info: bytes, length: int) -> bytes:
    return hmac.new(prk, info + b"\x01", hashlib.sha256).digest()[:length]


def encrypt_rfc8291_aes128gcm(
    plaintext: bytes,
    ua_public_b64: str,
    auth_secret_b64: str,
    *,
    salt: bytes | None = None,
    as_priv: bytes | None = None,
    as_pub: bytes | None = None,
) -> bytes:
    """Encrypt push payload using RFC 8291 (aes128gcm content encoding)."""
    ua_pub = b64url_decode(ua_public_b64)
    auth_secret = b64url_decode(auth_secret_b64)
    if as_priv is None or as_pub is None:
        as_priv, as_pub = generate_p256_keypair()
    if salt is None:
        salt = secrets.token_bytes(16)

    ecdh_secret = ecdh_shared_secret(as_priv, ua_pub)
    key_info = b"WebPush: info\x00" + ua_pub + as_pub
    prk_key = _hkdf_extract(auth_secret, ecdh_secret)
    ikm = _hkdf_expand(prk_key, key_info, 32)

    prk = _hkdf_extract(salt, ikm)
    cek = _hkdf_expand(prk, b"Content-Encoding: aes128gcm\x00", 16)
    nonce = _hkdf_expand(prk, b"Content-Encoding: nonce\x00", 12)

    # RFC 8188 record: plaintext + 0x02 delimiter (final record)
    padded = plaintext + b"\x02"
    ct_and_tag = aes128_gcm_encrypt(cek, nonce, padded)

    # RFC 8188 header: salt(16) || rs(4, 4096) || idlen(1, 65) || as_pub(65)
    header = salt + struct.pack(">IB", 4096, len(as_pub)) + as_pub
    return header + ct_and_tag
