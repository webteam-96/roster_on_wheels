#!/usr/bin/env python3
"""Disposable local ROW stack (MySQL copy + API + admin + proxy) for verification. See ../SKILL.md.

  up [--rebuild-admin]        build what is stale, copy the database, start everything, wait until usable
  doctor                      read-only: is this instance worth driving?
  login <role>                sign in through the real form, open a browser session for that role
  pw <role> <args...>         playwright-cli in that role's session (click, fill, goto, snapshot, find ...)
  proof <role> <name>         save <name>.aria.txt + <name>.png into this run's evidence folder
  api <role> <METHOD> <path> [json]   call the API as that role (a second view of the data)
  sql "<sql>"                 run SQL on this run's throwaway database, never on live
  restart-api                 kill the API like a crash, start the same build again
  rebuild-api                 build the API from the current source and restart only it
  down                        stop what `up` started, delete scratch state, keep the evidence
Roles: super_admin, district_admin, club_admin, ag
"""
import base64, ctypes, json, os, re, shutil, socket, subprocess, sys, time, urllib.error, urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
BASE_DIR = ROOT / "_local" / "verify"            # gitignored: member data, tokens
RUN, STATE = BASE_DIR / "run", BASE_DIR / "run" / "state.json"
ADMIN_BUILD = BASE_DIR / "admin-build"           # kept between runs, rebuilt when the source changes
GOLDEN_DB = ROOT / "_local" / "rowdb" / "data"   # only ever read
NEXT = ROOT / "row" / "admin" / ".next"
NEXT_KEEP = ROOT / "row" / "admin" / ".next.verify-keep"
MYSQL_BIN = Path(os.environ.get("MYSQL_BIN", "C:/Program Files/MySQL/MySQL Server 8.4/bin"))
DB_PORT, API_PORT, ADMIN_PORT, PORT = 3327, 5166, 3166, 5180   # not the developer stack's 3317/5066/3066/5080
ORIGIN, DB = f"http://127.0.0.1:{PORT}", "row_prod_copy"
ROLES = {"super_admin": "SA", "district_admin": "DA", "club_admin": "CA", "ag": "AG"}
DETACHED = 0x00000008 | 0x00000200 | 0x08000000   # DETACHED_PROCESS | NEW_PROCESS_GROUP | NO_WINDOW
sys.stdout.reconfigure(encoding="utf-8", errors="replace")


EVENTS_PORT = 5170   # only with ROW_VERIFY_EVENTS=1
EVENTS_PACKAGE = ROOT / "deploy" / "events"


def die(msg): raise SystemExit("ERROR: " + msg)
def load(): return json.loads(STATE.read_text()) if STATE.exists() else None
def save(s): STATE.write_text(json.dumps(s, indent=1))


def listening(port):
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", port)) == 0


def started_at(pid):
    """Creation time of a live process, or None. With the pid it identifies OUR process (Windows reuses pids)."""
    k = ctypes.windll.kernel32
    k.OpenProcess.restype = ctypes.c_void_p
    h = k.OpenProcess(0x1000, False, pid)
    if not h: return None
    h = ctypes.c_void_p(h)
    try:
        code, t = ctypes.c_ulong(), [ctypes.c_ulonglong() for _ in range(4)]
        k.GetExitCodeProcess(h, ctypes.byref(code))
        if code.value != 259: return None
        return t[0].value if k.GetProcessTimes(h, *[ctypes.byref(x) for x in t]) else None
    finally: k.CloseHandle(h)


def alive(p): return started_at(p["pid"]) == p["started"]


def start(state, name, cmd, cwd, env=None):
    log = open(RUN / f"{name}.log", "ab")
    p = subprocess.Popen([str(c) for c in cmd], cwd=cwd, env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=log, creationflags=DETACHED)
    state["procs"][name] = {"pid": p.pid, "started": started_at(p.pid)}
    save(state)


def wait(what, ok, secs, state, proc):
    end = time.time() + secs
    while time.time() < end:
        if not alive(state["procs"][proc]): die(f"{proc} stopped while waiting for {what}; read {RUN / (proc + '.log')}, then run down")
        if ok(): print(f"  ready: {what}"); return
        time.sleep(1)
    die(f"{what} not ready after {secs}s; read {RUN / (proc + '.log')}, then run down")


def http(method, url, tok=None, body=None, timeout=60):
    h = {"Content-Type": "application/json"}
    if tok: h["Authorization"] = "Bearer " + tok
    rq = urllib.request.Request(url, data=None if body is None else json.dumps(body).encode(), headers=h, method=method)
    try:
        with urllib.request.urlopen(rq, timeout=timeout) as r: return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e: return e.code, e.read().decode("utf-8", "replace")
    except OSError as e: return 0, str(e)


def mysql(sql, port=DB_PORT):
    return subprocess.run([str(MYSQL_BIN / "mysql.exe"), "--no-defaults", "-h127.0.0.1", f"-P{port}", "-uroot", "--table",
                           "--default-character-set=utf8mb4", DB, "-e", sql], capture_output=True, text=True, encoding="utf-8")


def creds(role):
    if role not in ROLES: die("role must be one of " + ", ".join(ROLES))
    f = ROOT / "qa" / ".env"
    if not f.exists(): die("qa/.env (test logins, gitignored) is missing; ask the owner for it")
    env = dict(l.strip().split("=", 1) for l in f.read_text(encoding="utf-8").splitlines() if "=" in l and not l.startswith("#"))
    # The AG's password is not known; `up` gives the AG the Club Admin's password on the throwaway database.
    return env[ROLES[role] + "_EMAIL"], env[("CA" if role == "ag" else ROLES[role]) + "_PASSWORD"]


# ---- builds -------------------------------------------------------------------------------------------------------
def newest(*paths):
    t = 0
    for p in paths:
        for f in ([p] if p.is_file() else p.rglob("*")):
            if f.is_file(): t = max(t, f.stat().st_mtime)
    return t


def admin_source_time():
    a = ROOT / "row" / "admin"
    return newest(a / "src", a / "public", a / "messages", a / "next.config.mjs", a / "package-lock.json")


def foreign_hosts():
    """Other API hosts compiled into our admin build. Must be empty: such a build would drive that server."""
    bad = set()
    for f in (ADMIN_BUILD / ".next" / "static").rglob("*.js"):
        bad |= set(re.findall(r"https?://(?:test|admin|api|www)?\.?rosteronwheels\.com/api|https://test\.rosteronwheels\.com", f.read_text(encoding="utf-8", errors="ignore")))
    return bad


def patient(step):
    """Windows keeps files locked for a moment after a build or a delete (indexer, virus scanner)."""
    for i in range(30):
        try: return step()
        except OSError:
            if i == 29: raise
            time.sleep(1)


def restore_next():
    if NEXT_KEEP.exists():
        if NEXT.exists(): patient(lambda: shutil.rmtree(NEXT))
        patient(lambda: NEXT_KEEP.rename(NEXT))


def build_admin(force):
    stamp = ADMIN_BUILD / "source-time.txt"
    src = admin_source_time()
    if not force and stamp.exists() and float(stamp.read_text()) == src:
        print("admin build: up to date"); return
    print("admin build: building against", ORIGIN, "(several minutes)", flush=True)
    restore_next()                      # left over from an interrupted build
    if NEXT.exists(): patient(lambda: NEXT.rename(NEXT_KEEP))   # may be the build meant for the server: put back afterwards
    try:
        env = dict(os.environ, NEXT_PUBLIC_API_URL=ORIGIN, NEXT_PUBLIC_BASE_PATH="/admin", NEXT_TELEMETRY_DISABLED="1")
        BASE_DIR.mkdir(parents=True, exist_ok=True)
        with open(BASE_DIR / "admin-build.log", "wb") as log:
            rc = subprocess.run(["node", "node_modules/next/dist/bin/next", "build"], cwd=ROOT / "row" / "admin", env=env, stdout=log, stderr=log).returncode
        if rc: die(f"next build failed, read {BASE_DIR / 'admin-build.log'}")
        if ADMIN_BUILD.exists():   # \\?\: the page cache the server writes there has paths over 260 characters
            patient(lambda: shutil.rmtree("\\\\?\\" + str(ADMIN_BUILD) if os.name == "nt" else ADMIN_BUILD))
        shutil.copytree(NEXT / "standalone", ADMIN_BUILD)
        shutil.copytree(NEXT / "static", ADMIN_BUILD / ".next" / "static")
        shutil.copytree(ROOT / "row" / "admin" / "public", ADMIN_BUILD / "public", dirs_exist_ok=True)
        stamp.write_text(str(src))
    finally:
        if NEXT_KEEP.exists(): restore_next()


# ---- commands -----------------------------------------------------------------------------------------------------
def up(args):
    s = load()
    if s:
        if all(alive(p) for p in s["procs"].values()) and len(s["procs"]) >= 4: die("already up; use doctor, or down first")
        die("a half-started or dead run is there; run down first")
    for p in (DB_PORT, API_PORT, ADMIN_PORT, PORT, EVENTS_PORT):
        if listening(p): die(f"port {p} is in use by a process this script did not start; do not stop it, find out whose it is")
    if not (GOLDEN_DB / DB).exists(): die(f"{GOLDEN_DB} is missing. See 'Database copy' in SKILL.md")
    if listening(3317): die("the developer MySQL on 3317 is running, so its data folder cannot be copied safely. Ask its owner to shut it down")
    creds("super_admin")
    build_admin("--rebuild-admin" in args)
    if foreign_hosts(): die(f"the admin build points at {foreign_hosts()}; run up --rebuild-admin")

    RUN.mkdir(parents=True)
    run_id = datetime.now().strftime("%Y%m%d-%H%M%S")
    evidence = BASE_DIR / "evidence" / run_id
    evidence.mkdir(parents=True)
    head = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    s = {"run": run_id, "evidence": str(evidence), "head": head, "procs": {}}
    save(s)

    print("api build", flush=True)
    build_api(s)
    # Own content folder: uploads land here, and the real Firebase key is never copied.
    content = RUN / "content"
    content.mkdir()
    for f in (ROOT / "row" / "api").glob("appsettings*.json"): shutil.copy2(f, content)
    shutil.copytree(ROOT / "row" / "api" / "wwwroot", content / "wwwroot")
    shutil.copytree(ROOT / "row" / "api" / "App_Data", content / "App_Data", ignore=shutil.ignore_patterns("firebase*.json"))
    for f in (RUN / "api").rglob("firebase*.json"): f.unlink()

    print("database copy", flush=True)
    shutil.copytree(GOLDEN_DB, RUN / "db", ignore=shutil.ignore_patterns("binlog.*"))
    start(s, "mysql", [MYSQL_BIN / "mysqld.exe", "--no-defaults", f"--datadir={(RUN / 'db').as_posix()}", f"--port={DB_PORT}",
                       "--bind-address=127.0.0.1", "--mysqlx=OFF", "--skip-log-bin", "--console"], RUN)
    wait("database", lambda: "1" in mysql("SELECT COUNT(*) > 0 FROM member_master_profile").stdout, 90, s, "mysql")

    prepare_data()
    s["stripe_webhook_secret"] = "whsec_" + os.urandom(16).hex()   # made up per run: a check can sign its own events
    s["jwt_secret"] = os.urandom(48).hex()
    if os.environ.get("ROW_VERIFY_EVENTS") == "1":
        s["events_secret"] = os.urandom(32).hex()
        start_events(s)
    start_api(s)
    start(s, "admin", ["node", "server.js"], ADMIN_BUILD, dict(os.environ, PORT=str(ADMIN_PORT), HOSTNAME="127.0.0.1", NODE_ENV="production"))
    start(s, "proxy", ["node", Path(__file__).with_name("proxy.js"), PORT, ADMIN_PORT, API_PORT], RUN)
    wait("admin sign-in page", lambda: http("GET", ORIGIN + "/admin/login")[0] == 200, 60, s, "proxy")
    print(f"UP {ORIGIN}/admin  commit {head}\nevidence: {evidence}")


def prepare_data():
    """Changes to the throwaway copy that the roles and recipes need."""
    ag, ca = creds("ag")[0], creds("club_admin")[0]
    if "'" in ag + ca: die("unexpected quote in a test e-mail")
    who = "(SELECT pk_member_master_profile_id FROM member_master_profile WHERE {} = '{}' AND isdeleted = 0 LIMIT 1)"
    col = "EmailId"
    r = mysql(f"UPDATE member_credentials a JOIN member_credentials c ON c.fk_member_master_profile_id = {who.format(col, ca)} "
              f"SET a.PasswordHash = c.PasswordHash, a.IsTemporaryPassword = 0, a.LockoutEndTime = NULL, a.FailedLoginAttempts = 0 "
              f"WHERE a.fk_member_master_profile_id = {who.format(col, ag)}")
    if r.returncode: die("AG sign-in not prepared: " + r.stderr)
    (RUN / "verify.pdf").write_bytes(b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
                                     b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n")


def start_api(s):
    env = {k: v for k, v in os.environ.items() if "__" not in k}   # no stray ASP.NET settings from this shell
    dead = "http://127.0.0.1:9"   # .NET HttpClient honours these: every outside call (email, push, payments, sync) fails
    env.update({
        "ASPNETCORE_ENVIRONMENT": "Development", "ASPNETCORE_URLS": f"http://127.0.0.1:{API_PORT}",
        "ConnectionStrings__DefaultConnection": f"Server=127.0.0.1;Port={DB_PORT};Database={DB};User=root;Password=;AllowUserVariables=true",
        "JwtSettings__Secret": s["jwt_secret"], "Database__SkipInit": "true",
        "BackgroundJobs__Enabled": "false", "ProspectFollowUp__Job": "false", "DailyStatsReport__Enabled": "false",
        "DistrictPerformanceReport__Enabled": "false", "WebsiteProvisioning__Enabled": "false", "Translation__Provider": "none",
        "Firebase__ServiceAccountPath": "", "Brevo__ApiKey": "", "Payments__Provider": "simulated",
        "Payments__Stripe__WebhookSecret": s["stripe_webhook_secret"],
        "FrontendUrl": ORIGIN + "/admin", "PublicFrontend__BaseUrl": ORIGIN + "/admin", "Api__BaseUrl": ORIGIN,
        "HTTP_PROXY": dead, "HTTPS_PROXY": dead, "ALL_PROXY": dead, "NO_PROXY": "127.0.0.1,localhost",
    })
    if os.environ.get("ROW_VERIFY_E2E") == "1":
        # For kb/tools/*_e2e.py: the timed jobs run, and email and DNS go to the fake servers those scripts start here.
        env.update({
            "Brevo__ApiUrl": "http://127.0.0.1:5198/v3/smtp/email", "Brevo__ApiKey": "fake", "Brevo__WebhookSecret": "verify-webhook-secret",
            "Comms__DnsServers__0": "127.0.0.1:5397", "BackgroundJobs__Enabled": "true", "VolunteerReminders__Enabled": "true",
            "VolunteerFollowups__Enabled": "true", "VolunteerFollowups__TickSeconds": "5", "YouthReminders__Enabled": "true",
            "ProspectFollowUp__Job": "true",
        })
    if "events_secret" in s:
        env.update({"Events__Enabled": "true", "Events__BaseUrl": f"http://127.0.0.1:{EVENTS_PORT}", "Events__ClientId": "row",
                    "Events__ClientSecret": s["events_secret"], "Events__GrantSuperAdmin": "true"})
    env.update(json.loads(os.environ.get("ROW_VERIFY_API_ENV") or "{}"))   # smoke_all.py: settings one check needs
    start(s, "api", ["dotnet", RUN / "api" / "RotaryApi.dll"], RUN / "content", env)
    # A wrong password answered 400/401 proves routing, database and sign-in code, not just an open port.
    wait("API", lambda: http("POST", f"http://127.0.0.1:{API_PORT}/api/Auth/login", body={"email": "nobody@example.invalid", "password": "x"})[0] in (400, 401), 180, s, "api")


def start_events(s):
    """ROW's own Events server: the package in deploy/events (what would be uploaded) on an empty database of this run."""
    home = RUN / "events"
    shutil.copytree(EVENTS_PACKAGE / "api", home, ignore=shutil.ignore_patterns("App_Data"))
    if mysql("CREATE DATABASE row_events CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci").returncode: die("row_events not created")
    key = lambda: base64.b64encode(os.urandom(32)).decode()
    env = {k: v for k, v in os.environ.items() if "__" not in k}
    dead = "http://127.0.0.1:9"
    env.update({
        "ASPNETCORE_ENVIRONMENT": "Development", "ASPNETCORE_URLS": f"http://127.0.0.1:{EVENTS_PORT}",
        "ConnectionStrings__Default": f"server=127.0.0.1;port={DB_PORT};database=row_events;user=root;password=",
        "Media__Root": str(RUN / "events-media"), "Public__BaseUrl": ORIGIN, "Captcha__Provider": "Fake", "Payments__Mode": "Fake",
        "ServiceClients__Enabled": "true", "ServiceClients__AllowSuperAdminGrant": "true",
        "ServiceClients__Clients__0__Id": "row", "ServiceClients__Clients__0__Name": "ROW", "ServiceClients__Clients__0__Secret": s["events_secret"],
        "Cct__SessionPasskey": "verify", "Events__OrgAdminsManageLifecycle": "true", "Otp__ExposeInResponse": "true",
        "HTTP_PROXY": dead, "HTTPS_PROXY": dead, "ALL_PROXY": dead, "NO_PROXY": "127.0.0.1,localhost",
    })
    for k in ("Jwt__SigningKey", "Media__SigningKey", "Otp__Pepper", "Payments__CredentialKey", "Payments__TokenKey", "Payments__VenueCodeKey",
              "Badges__TokenKey", "Gate__BoothPasswordKey", "Finance__BankDataKey", "Finance__ActionCodeKey"): env[k] = key()
    r = subprocess.run([str(EVENTS_PACKAGE / "cli" / "Kaizen.Cli.exe"), "migrate"], cwd=RUN, env=env, capture_output=True, text=True)
    if r.returncode: die("Events migrate failed: " + (r.stdout + r.stderr)[-800:])
    start(s, "events", ["dotnet", home / "Kaizen.Api.dll"], home, env)
    wait("Events", lambda: listening(EVENTS_PORT), 120, s, "events")
    r = mysql("DELETE FROM events_org_links; DELETE FROM events_user_links;")   # they point at an earlier Events database
    if r.returncode: die("old Events links not cleared: " + r.stderr)
    mysql("INSERT INTO district_modules (fk_district_id, fk_module_id, IsEnabled) SELECT 1, pk_module_id, 1 FROM module_master m WHERE ModuleKey = 'events_qr' "
          "AND NOT EXISTS (SELECT 1 FROM district_modules d WHERE d.fk_district_id = 1 AND d.fk_module_id = m.pk_module_id)")


def stop(s, name):
    p = s["procs"].get(name)
    if not p or not alive(p): return False
    if name == "mysql": subprocess.run([str(MYSQL_BIN / "mysqladmin.exe"), "--no-defaults", "-h127.0.0.1", f"-P{DB_PORT}", "-uroot", "shutdown"], capture_output=True)
    else: subprocess.run(["taskkill", "/PID", str(p["pid"]), "/T", "/F"], capture_output=True)
    for _ in range(60):
        if not alive(p): return True
        time.sleep(0.5)
    die(f"{name} (pid {p['pid']}) did not stop")


def build_api(s):
    with open(RUN / "api-build.log", "wb") as log:
        if subprocess.run(["dotnet", "build", "RotaryApi.csproj", "-o", str(RUN / "api"), "--nologo", "-v", "q"], cwd=ROOT / "row" / "api", stdout=log, stderr=log).returncode:
            die(f"dotnet build failed, read {RUN / 'api-build.log'}, then run down")
    s["api_source_time"] = api_source_time(); save(s)


def rebuild_api(_):
    """Build the API from the current source and restart only it. The admin build and the database stay as they are."""
    s = need_up()
    stop(s, "api")
    build_api(s)
    start_api(s)


def restart_api(_):
    """Kill the API the hard way (like a crash) and start the same build again."""
    s = need_up()
    stop(s, "api")
    start_api(s)


def api_source_time():
    a = ROOT / "row" / "api"
    return max((f.stat().st_mtime for f in a.rglob("*.cs") if not {"bin", "obj"} & set(f.relative_to(a).parts)), default=0)


def doctor(_):
    s = load()
    if not s: die("not up: run up")
    bad = 0
    def line(ok, text):
        nonlocal bad
        bad += not ok
        print(("ok    " if ok else "BAD   ") + text)
    for name, port in (("mysql", DB_PORT), ("api", API_PORT), ("admin", ADMIN_PORT), ("proxy", PORT)):
        p = s["procs"].get(name)
        line(bool(p and alive(p) and listening(port)), f"{name} is our process and listens on {port}")
    line(api_source_time() == s.get("api_source_time"), "API was built from the current source (else: down, up)")
    stamp = ADMIN_BUILD / "source-time.txt"
    line(stamp.exists() and float(stamp.read_text()) == admin_source_time(), "admin was built from the current source (else: down, up)")
    line(not foreign_hosts(), "admin build calls only this stack")
    r = mysql("SELECT @@port p, DATABASE() d, (SELECT COUNT(*) FROM member_master_profile) members").stdout
    line(str(DB_PORT) in r and DB in r, "database is the throwaway copy")
    line(http("GET", ORIGIN + "/admin/login")[0] == 200, "sign-in page answers")
    for role in ROLES:
        f = RUN / f"token_{role}.txt"
        if f.exists(): line(http("GET", ORIGIN + "/api/dashboard/resolve-landing", f.read_text())[0] == 200, f"{role} token still valid (else: login {role})")
    print(f"run {s['run']} commit {s['head']} evidence {s['evidence']}")
    if bad: raise SystemExit(1)


def token(role):
    f = RUN / f"token_{role}.txt"
    if f.exists(): return f.read_text()
    e, pw = creds(role)
    st, b = http("POST", ORIGIN + "/api/Auth/login", body={"email": e, "password": pw})
    if st != 200: die(f"API sign-in as {role} answered {st}: {b[:200]}" + (" (limit is 10 a minute)" if st == 429 else ""))
    f.write_text(json.loads(b)["token"])
    return f.read_text()


def cli(role, *args):
    """playwright-cli, one named session per role. It drops its snapshot files in the run folder, not the repo."""
    js = Path(os.environ["APPDATA"]) / "npm" / "node_modules" / "@playwright" / "cli" / "playwright-cli.js"
    if not js.exists(): die("playwright-cli is missing: npm install -g @playwright/cli")
    r = subprocess.run(["node", str(js), f"-s=rowverify-{role}", *args], cwd=RUN, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, re.sub(r"\n?[╔║╚][^\n]*", "", r.stdout + r.stderr)   # drop the "update available" box


def route(p):
    """Git Bash turns an argument like /clubs/1 into C:/Program Files/Git/clubs/1; turn it back."""
    m = re.match(r"^[A-Za-z]:[\\/]Program Files[\\/]Git([\\/].*)$", p)
    return m[1].replace("\\", "/") if m else p


def need_up():
    s = load()
    if not s: die("not up: run up")
    return s


def login(args):
    from playwright.sync_api import sync_playwright
    s, role = need_up(), args[0]
    e, pw = creds(role)
    f = RUN / f"browser_{role}.json"
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 1440, "height": 900}); pg = ctx.new_page()
        pg.goto(ORIGIN + "/admin/login", wait_until="networkidle")
        pg.get_by_placeholder("Enter your email").first.fill(e)
        pg.get_by_placeholder("Enter your password").fill(pw)
        with pg.expect_response(lambda r: r.url.lower().endswith("/api/auth/login")) as r: pg.locator('button[type="submit"]').first.click()
        st = r.value.status
        if st == 200:
            pg.wait_for_url(lambda u: "/login" not in u, timeout=45000)
            pg.wait_for_timeout(1500)
            home = pg.url
            ctx.storage_state(path=str(f))
        b.close()
    if st != 200: die(f"sign-in as {role} answered {st}" + (" (limit is 10 a minute: wait)" if st == 429 else ""))
    cli(role, "close")
    for a in (["open", "about:blank"], ["state-load", str(f)], ["resize", "1440", "900"], ["goto", home]):
        rc, out = cli(role, *a)
        if rc: die(f"playwright-cli {a[0]}: {out[-600:]}")
    s.setdefault("sessions", [])
    if role not in s["sessions"]: s["sessions"].append(role); save(s)
    print(f"signed in as {role} -> {home}")


def pw_cmd(args):
    need_up()
    role, rest = args[0], args[1:]
    if role not in ROLES: die("first argument is the role")
    if rest[0] == "goto":
        rest[1] = route(rest[1])
        if rest[1].startswith("/"): rest[1] = ORIGIN + "/admin" + rest[1]
    rc, out = cli(role, *rest)
    print(out.strip())
    raise SystemExit(rc or ("### Error" in out))


def proof(args):
    s, role, name = need_up(), args[0], re.sub(r"[^\w.-]", "_", args[1])
    ev = Path(s["evidence"])
    for a in (["snapshot", f"--filename={ev / (name + '.aria.txt')}"], ["screenshot", f"--filename={ev / (name + '.png')}"]):
        rc, out = cli(role, *a)
        if rc or "### Error" in out: die(out[-600:])
    for ext in (".aria.txt", ".png"):
        f = ev / (name + ext)
        if not f.exists() or not f.stat().st_size: die(f"{f} was not written")
        print(f)


def api(args):
    s = need_up()
    role, method, path = args[0], args[1], route(args[2])
    st, b = http(method.upper(), ORIGIN + path, token(role), json.loads(args[3]) if len(args) > 3 else None)
    with open(Path(s["evidence"]) / "api.log", "a", encoding="utf-8") as f: f.write(f"{role} {method.upper()} {path} -> {st}\n{b[:4000]}\n\n")
    print(st); print(b)


def sql(args):
    s = need_up()
    r = mysql(args[0])
    with open(Path(s["evidence"]) / "sql.log", "a", encoding="utf-8") as f: f.write(f"{args[0]}\n{r.stdout}{r.stderr}\n")
    print((r.stdout + r.stderr).strip()); raise SystemExit(r.returncode)


def down(_):
    restore_next()
    s = load()
    if not s:
        if RUN.exists(): shutil.rmtree(RUN)
        print("nothing was up"); return
    for role in s.get("sessions", []): cli(role, "close")
    ev = Path(s["evidence"])
    for name in ("api", "events", "admin", "proxy", "mysql"):
        log = RUN / f"{name}.log"
        if log.exists(): shutil.copy2(log, ev)
        if stop(s, name): print("stopped", name)
    patient(lambda: shutil.rmtree(RUN))
    left = [p for p in (DB_PORT, API_PORT, ADMIN_PORT, PORT, EVENTS_PORT) if listening(p)]
    if left: die(f"ports still in use: {left}")
    print("scratch removed, ports free\nevidence kept:", ev)
    for f in sorted(ev.iterdir()): print("  ", f.name, f.stat().st_size)


CMDS = {"up": (up, 0), "doctor": (doctor, 0), "login": (login, 1), "pw": (pw_cmd, 2), "proof": (proof, 2), "api": (api, 3), "sql": (sql, 1), "restart-api": (restart_api, 0), "rebuild-api": (rebuild_api, 0), "down": (down, 0)}
if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] not in CMDS or len(a) - 1 < CMDS[a[0]][1]: raise SystemExit(__doc__)
    CMDS[a[0]][0](a[1:])
