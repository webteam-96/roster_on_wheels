"""Shared helper for the replay scripts: local API only, tokens cached outside the repo, results appended to a JSON lines file.
Credentials come from qa/.env through qa/tools/qaenv.py and are never printed or written."""
import json, os, sys, time, uuid, urllib.request, urllib.error, subprocess
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
from qaenv import ENV
B = os.environ.get("QA_LOCAL", "http://127.0.0.1:5090")
assert B.startswith("http://127.0.0.1"), "local API only"
HERE = Path(__file__).parent
CACHE = Path(os.environ.get("REPLAY_TOKENS", str(Path(os.environ.get("TEMP", ".")) / "row_replay_tokens.json")))
RESULTS = HERE / "results.jsonl"
MYSQL = r"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe"


def call(m, u, tok=None, body=None, raw=None, ctype="application/json", headers=None):
    h = {"Content-Type": ctype}
    if tok:
        h["Authorization"] = "Bearer " + tok
    h.update(headers or {})
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    r = urllib.request.Request(B + u, data=data, method=m, headers=h)
    try:
        x = urllib.request.urlopen(r, timeout=90); out = x.read(); st = x.status
    except urllib.error.HTTPError as e:
        out = e.read(); st = e.code
    try:
        return st, json.loads(out) if out else None
    except Exception:
        return st, out[:300].decode("utf-8", "replace")


def multipart(fields, files):
    """fields: {name: value}; files: [(name, filename, content_type, bytes)] -> (body, content type)"""
    bnd = "----replay" + uuid.uuid4().hex
    out = b""
    for k, v in fields.items():
        out += f'--{bnd}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
    for name, fn, ct, data in files:
        out += f'--{bnd}\r\nContent-Disposition: form-data; name="{name}"; filename="{fn}"\r\nContent-Type: {ct}\r\n\r\n'.encode() + data + b"\r\n"
    return out + f"--{bnd}--\r\n".encode(), "multipart/form-data; boundary=" + bnd


def tokens():
    """One sign-in per role, reused by every script (sign-in is limited to 10 a minute)."""
    t = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    for k, path in (("SA", "/api/Auth/login"), ("DA", "/api/Auth/login"), ("CA", "/api/Auth/login"), ("QA_CA2", "/api/Auth/login"), ("QA_MEM1", "/api/mobile/auth/login")):
        if t.get(k) or k + "_EMAIL" not in ENV:
            continue
        st, b = call("POST", path, body={"email": ENV[k + "_EMAIL"], "password": ENV[k + "_PASSWORD"]})
        d = b if isinstance(b, dict) else {}
        tok = d.get("token") or d.get("accessToken") or (d.get("data") or {}).get("token") if isinstance(d.get("data", {}), dict) else None
        print("login", k, st, "ok" if tok else "keys=" + str(list(d.keys()))[:150])
        if tok:
            t[k] = tok
        time.sleep(1)
    CACHE.write_text(json.dumps(t))
    return t


def sql(q):
    r = subprocess.run([MYSQL, "-h127.0.0.1", "-P3317", "-uroot", "row_prod_copy", "-N", "-B", "-e", q], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


def rec(case, request, expected, actual, ok, note=""):
    row = dict(case=case, request=request, expected=expected, actual=str(actual)[:400], ok=bool(ok), note=note)
    with RESULTS.open("a", encoding="utf-8") as f:
        f.write(json.dumps(row) + "\n")
    print("PASS" if ok else "FAIL", case, "|", request[:110], "|", str(actual)[:260], flush=True)
    return ok


def short(b, n=220):
    return json.dumps(b)[:n] if not isinstance(b, str) else b[:n]
