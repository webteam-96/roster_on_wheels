"""Tiny API client for setup, authz sweeps and load: token per role, cached in memory."""
import json, sys, urllib.request, urllib.error
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from qaenv import BASE, ENV, creds
_tok = {}


def login(email, password):
    r = call("POST", "/api/Auth/login", body={"email": email, "password": password})
    if r[0] != 200:
        raise RuntimeError(f"login failed {r[0]} {str(r[1])[:120]}")
    return r[1]


CACHE = Path(__file__).resolve().parents[1] / "tmp" / "tokens.json"


def token(role):
    """role: super_admin | district_admin | club_admin, or a QA account key (QA_DA2, QA_CA2, QA_AG1, QA_AG2); QA_MEM* sign in on the app API.
    Tokens last 8 hours and sign-in is limited to 10 a minute per IP, so they are cached in qa/tmp/tokens.json (gitignored)."""
    import time
    if role in _tok:
        return _tok[role]
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    if role in cache and cache[role]["at"] > time.time() - 6 * 3600:
        _tok[role] = cache[role]["token"]
        return _tok[role]
    e, p = (ENV[role + "_EMAIL"], ENV[role + "_PASSWORD"]) if role + "_EMAIL" in ENV else creds(role)
    path = "/api/mobile/auth/login" if role.startswith("QA_MEM") else "/api/Auth/login"
    for attempt in range(8):
        s, b, _ = call("POST", path, body={"email": e, "password": p})
        if s == 200:
            break
        if s != 429:
            raise RuntimeError(f"login failed for {role}: {s}")
        time.sleep(20)
    else:
        raise RuntimeError(f"login still rate limited for {role}")
    _tok[role] = b["token"]
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    cache[role] = {"token": b["token"], "at": time.time()}
    CACHE.write_text(json.dumps(cache))
    return _tok[role]


def call(method, path, role=None, body=None, tok=None, timeout=60, raw=False, headers=None):
    h = {"Content-Type": "application/json", **(headers or {})}
    t = tok or (token(role) if role and role != "anon" else None)
    if t:
        h["Authorization"] = "Bearer " + t
    data = json.dumps(body).encode() if body is not None else (b"" if method in ("POST", "PUT", "PATCH") else None)
    req = urllib.request.Request(BASE + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            b = r.read()
            status, hdr = r.status, dict(r.headers)
    except urllib.error.HTTPError as e:
        b, status, hdr = e.read(), e.code, dict(e.headers)
    except Exception as e:
        return (0, f"{type(e).__name__}: {e}", {})
    if raw:
        return (status, b, hdr)
    try:
        return (status, json.loads(b) if b else None, hdr)
    except Exception:
        return (status, b[:300].decode("utf-8", "replace"), hdr)
