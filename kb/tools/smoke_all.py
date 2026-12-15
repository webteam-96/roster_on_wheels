"""Feature guard: runs the kb/tools/*_e2e.py checks, then says for every feature of ROW whether it still works.

    ROW_VERIFY_E2E=1 ROW_VERIFY_EVENTS=1 python .claude/skills/verify-row/scripts/row_verify.py up
    python -I kb/tools/smoke_all.py [name-filter ...]

Run it after every change, before anything is uploaded. It uses the throwaway copy that `up` started (its address, its
secret and a test password), so nothing has to be set by hand and no email, phone message or payment leaves this PC.
feature_checks.json lists every feature and the checks that cover it, hidden features included. A feature with no check
fails the run, so a new feature cannot be added without one. A check that could not run (it needs Stripe's own test
site) is shown as NOT RUN, never as a pass.

The checks run one at a time because several switch platform features on and off. Some need the API started with other
settings (SETTINGS below): the API is restarted for them and put back at the end. Each check signs in from its own
address, so one check cannot use up another's sign-in limit. Exit code 1 when a check fails or a feature has none.
"""
import json, os, pathlib, random, subprocess, sys, time

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
RUN = ROOT / "_local" / "verify" / "run"
VERIFY = ROOT / ".claude" / "skills" / "verify-row" / "scripts" / "row_verify.py"
API, PORT, DB = "http://127.0.0.1:5166", "3327", "row_prod_copy"
MYSQL = r"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe"
PASSWORD = "Row-guard-2026!"

# Checks that need the API started differently.
SETTINGS = {
    "subscriptions": {"Subscriptions__Enforce": "true"},
    "subscriptions_officers": {"Subscriptions__Enforce": "true", "RotaryOrgApi__BaseUrl": "http://127.0.0.1:5599",
                               "RotaryOrgApi__Username": "x", "RotaryOrgApi__Password": "x"},
    "localization": {"Translation__Provider": "libretranslate", "Translation__ApiUrl": "http://127.0.0.1:5199", "Translation__VisitorDailyChars": "200"},
    "message_language": {"Translation__Provider": "libretranslate", "Translation__ApiUrl": "http://127.0.0.1:5298"},
    "payments_district_lock": {"ASPNETCORE_ENVIRONMENT": "Staging", "Payments__SimulatedDistricts": "5656"},
}
# Checks that need Stripe's test site or its offline stand-in: run them by hand, see their first lines.
BY_HAND = {"payments_stripe": "needs a Stripe test key", "payments_stripe_connect": "needs stripe-mock"}
# Runs one check with its own client address (the API trusts this header from this PC only). The fake mail and
# translation servers inside the checks say that they close each connection: without it the API reuses a dead one.
WRAP = ("import runpy,sys,socketserver,http.server as h,urllib.request as u;o=u.build_opener();"
        "socketserver.TCPServer.request_queue_size=128;e=h.BaseHTTPRequestHandler.end_headers;"
        "h.BaseHTTPRequestHandler.end_headers=lambda s:(s.send_header('Connection','close'),e(s))[1];"
        "o.addheaders=[('User-agent','row-guard'),('X-Forwarded-For',sys.argv[1])];u.install_opener(o);"
        "sys.argv=sys.argv[2:];runpy.run_path(sys.argv[0],run_name='__main__')")


def sql(q):
    return subprocess.run([MYSQL, "--no-defaults", "-uroot", "-h127.0.0.1", f"-P{PORT}", DB, "-N", "-e", q],
                          capture_output=True, text=True, check=True).stdout.strip()


def settings():
    """Environment of the checks: the running copy's secrets and one club admin and plain member with a known password."""
    state = json.loads((RUN / "state.json").read_text())
    import bcrypt
    hashed = bcrypt.hashpw(PASSWORD.encode(), bcrypt.gensalt(11)).decode()
    live = "m.isdeleted=0 AND IFNULL(m.EmailId,'')<>'' AND EXISTS(SELECT 1 FROM member_credentials k WHERE k.fk_member_master_profile_id=m.pk_member_master_profile_id AND k.isdeleted=0)"
    roles = "SELECT 1 FROM member_roles x WHERE x.fk_member_master_profile_id=m.pk_member_master_profile_id AND x.IsActive=1 AND x.isdeleted=0"
    admin, club = sql(f"""SELECT m.pk_member_master_profile_id, r.fk_club_id FROM member_master_profile m
        JOIN member_roles r ON r.fk_member_master_profile_id=m.pk_member_master_profile_id AND r.fk_role_id=2 AND r.IsActive=1 AND r.isdeleted=0 AND r.fk_club_id>0
        JOIN club_members cm ON cm.fk_member_master_profile_id=m.pk_member_master_profile_id AND cm.fk_club_id=r.fk_club_id AND cm.IsActive=1 AND cm.isdeleted=0
        JOIN club_master c ON c.pk_club_id=r.fk_club_id AND c.IsActive=1 AND c.isdeleted=0
        WHERE {live} AND NOT EXISTS({roles} AND (x.fk_role_id NOT IN (1,2) OR (x.fk_role_id=2 AND x.fk_club_id<>r.fk_club_id)))
        ORDER BY (SELECT COUNT(*) FROM club_members z WHERE z.fk_club_id=r.fk_club_id) DESC, 1 LIMIT 1""").split()
    member = sql(f"""SELECT m.pk_member_master_profile_id FROM member_master_profile m
        JOIN club_members cm ON cm.fk_member_master_profile_id=m.pk_member_master_profile_id AND cm.fk_club_id={club} AND cm.IsActive=1 AND cm.isdeleted=0
        WHERE m.isdeleted=0 AND IFNULL(m.EmailId,'')<>'' AND m.pk_member_master_profile_id<>{admin} AND NOT EXISTS({roles} AND x.fk_role_id<>1)
        AND NOT EXISTS(SELECT 1 FROM board_of_directors b WHERE b.fk_member_master_profile_id=m.pk_member_master_profile_id AND b.isdeleted=0)
        ORDER BY EXISTS(SELECT 1 FROM member_credentials k WHERE k.fk_member_master_profile_id=m.pk_member_master_profile_id) DESC, 1 LIMIT 1""")
    for m in (admin, member):
        sql(f"""UPDATE member_credentials SET PasswordHash='{hashed}', IsTemporaryPassword=0, FailedLoginAttempts=0, LockoutEndTime=NULL WHERE fk_member_master_profile_id={m};
            INSERT INTO member_credentials (fk_member_master_profile_id, PasswordHash, IsTemporaryPassword, IsActive, isdeleted)
            SELECT {m}, '{hashed}', 0, 1, 0 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM member_credentials WHERE fk_member_master_profile_id={m})""")
    email, admin_email = (sql(f"SELECT EmailId FROM member_master_profile WHERE pk_member_master_profile_id={m}") for m in (member, admin))
    return {"ROW_E2E_JWT_SECRET": state["jwt_secret"], "ROW_E2E_WEBHOOK_SECRET": state["stripe_webhook_secret"],
            "ROW_E2E_BREVO_WEBHOOK_SECRET": "verify-webhook-secret", "ROW_E2E_EMAIL_SAFE": "1", "ROW_E2E_FAKE_BREVO_PORT": "5198",
            "ROW_E2E_API_DIR": str(RUN / "content"), "ROW_E2E_WWWROOT": str(RUN / "content" / "wwwroot"),
            "ROW_E2E_ADMIN_ID": admin, "ROW_E2E_MEMBER_ID": member, "ROW_E2E_PASSWORD": PASSWORD, "ROW_E2E_EMAIL": email, "ROW_E2E_ADMIN_EMAIL": admin_email}


def restart(extra):
    env = {**os.environ, "ROW_VERIFY_E2E": "1", "ROW_VERIFY_API_ENV": json.dumps(extra)}
    subprocess.run([sys.executable, str(VERIFY), "restart-api"], env=env, check=True, capture_output=True)


def main(filters):
    features = json.loads((HERE / "feature_checks.json").read_text(encoding="utf8"))["features"]
    scripts = sorted(p.name[:-len("_e2e.py")] for p in HERE.glob("*_e2e.py"))
    wanted = [s for s in scripts if not filters or any(f in s for f in filters)]
    missing = sorted({c for f in features for c in f["checks"]} - set(scripts))
    if missing:
        sys.exit("feature_checks.json names checks that do not exist: " + ", ".join(missing))
    if not (RUN / "state.json").exists():
        sys.exit("The local copy is not running. Start it first (see the first lines of this file).")
    env = {**os.environ, **settings()}
    result, current, start = {}, {}, time.time()
    try:
        for i, name in enumerate(sorted(wanted, key=lambda s: (s in SETTINGS, json.dumps(SETTINGS.get(s, {})), s))):
            if name in BY_HAND:
                result[name] = "NOT RUN"
                print(f"NOT RUN  {name:36} {BY_HAND[name]}", flush=True)
                continue
            if SETTINGS.get(name, {}) != current:
                current = SETTINGS.get(name, {})
                restart(current)
            t = time.time()
            try:
                run = subprocess.run([sys.executable, "-I", "-c", WRAP, f"10.{random.randrange(256)}.{random.randrange(256)}.{i % 250 + 1}", str(HERE / f"{name}_e2e.py"), API, PORT, DB],
                                     capture_output=True, text=True, encoding="utf8", errors="replace", timeout=1500, env={**env, "PYTHONIOENCODING": "utf8"})
                out = (run.stdout + run.stderr).strip().splitlines()
                ok, last = run.returncode == 0, out[-1] if out else "(no output)"
                fails = [line for line in out if line.startswith("FAIL")]
            except subprocess.TimeoutExpired:
                ok, last, fails = False, "timed out after 25 minutes", []
            result[name] = "PASS" if ok else "FAIL"
            print(f"{result[name]:7}  {name:36} {time.time() - t:6.1f}s  {last[:90]}", flush=True)
            for line in fails[:12]:
                print(f"         {line[:230]}", flush=True)
    finally:
        if current:
            restart({})

    print(f"\nChecks: {list(result.values()).count('PASS')} pass, {list(result.values()).count('FAIL')} fail, "
          f"{list(result.values()).count('NOT RUN')} not run ({time.time() - start:.0f}s)")
    if filters:
        sys.exit(1 if "FAIL" in result.values() else 0)
    bad = False
    for origin in dict.fromkeys(f["from"] for f in features):
        group = [f for f in features if f["from"] == origin]
        state = lambda f: ("NO CHECK" if not f["checks"] else "FAIL" if any(result.get(c) == "FAIL" for c in f["checks"])
                           else "PASS" if any(result.get(c) == "PASS" for c in f["checks"]) else "NOT RUN")
        states = [(f, state(f)) for f in group]
        print(f"\n{origin}: {sum(s == 'PASS' for _, s in states)} of {len(group)} features work")
        for f, s in states:
            if s != "PASS":
                bad = bad or s != "NOT RUN"
                print(f"  {s:8}  {f['name']}" + (f"  ({', '.join(c for c in f['checks'] if result.get(c) != 'PASS')})" if f["checks"] else ""))
    sys.exit(1 if bad or "FAIL" in result.values() else 0)


if __name__ == "__main__":
    main(sys.argv[1:])
