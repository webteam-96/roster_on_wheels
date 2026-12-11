"""Multi-factor sign-in, full cycle, on QA_TEST_ Club Admin Two (member 2216) ONLY: set up, wrong code, sign in with a code, wrong code at sign-in, recovery code (and its reuse), switch off, normal sign-in.
The key and the recovery codes live in this process's memory only: never printed, logged or written. A finally block switches MFA off again whatever happens. 'Require for every member' is never touched."""
import re, json, time, hmac, hashlib, base64, struct
from common import *
from qaenv import creds
MID = 2216; SEC = "/account/security"
ra = Rec("ACC", "security", "QA_CA2", "Signed in as QA_TEST_ Club Admin Two (QA_TEST_ Club A, member 2216). ", start=7); drop("ACC", 8, 99)
qm = f"select enabled, pending_secret_protected is not null pending, enabled_at from member_mfa where fk_member_id={MID}"
pol0 = rows("select * from club_security_policy where fk_club_id=31766") if rows("select 1 x from information_schema.tables where table_schema=database() and table_name='club_security_policy'") else "n/a"
secret = None; codes = []; used_steps = set()


def totp(sec, fresh=True):
    """6-digit code; with fresh=True waits for a 30 s step not used before (a code is accepted once)."""
    while True:
        step = int(time.time()) // 30
        if not fresh or (step not in used_steps and time.time() % 30 < 22):
            break
        time.sleep(1)
    used_steps.add(step)
    key = base64.b32decode(sec.replace(" ", "").upper() + "=" * (-len(sec.replace(" ", "")) % 8))
    h = hmac.new(key, struct.pack(">Q", step), hashlib.sha1).digest(); o = h[-1] & 15
    return f"{(struct.unpack('>I', h[o:o + 4])[0] & 0x7fffffff) % 1000000:06d}"


def signin(pw):
    """Fresh browser at the sign-in page with the password typed and sent. Returns (browser, page, text after the first step)."""
    b = pw.chromium.launch(); pg = b.new_context(viewport={"width": 1440, "height": 900}).new_page(); e, pwd = creds("QA_CA2")
    pg.goto(ADMIN + "/login", wait_until="networkidle", timeout=120000); pg.fill('input[type="email"]', e); pg.fill('input[type="password"]', pwd); pg.click('button[type="submit"]'); pg.wait_for_timeout(4000)
    return b, pg, " ".join(pg.inner_text("body").split())[:400]


def shot(pg, name):
    try:
        d = QA / "screenshots" / "security"; d.mkdir(parents=True, exist_ok=True); f = d / f"{name}.png"; pg.screenshot(path=str(f)); return str(f.relative_to(QA))
    except Exception:
        return ""


def off_by_api():
    """Safety net: switch MFA off with a fresh code (or a recovery code) through the signed-in API."""
    if rows(qm) and rows(qm)[0]["enabled"] == "1" and secret:
        for c in [lambda: totp(secret)] + [(lambda x=x: x) for x in codes[-2:]]:
            st = A.call("POST", "/api/account-security/mfa/disable", role="QA_CA2", body={"code": c()})[0]
            if st == 200: break
        print("safety net disable:", st, rows(qm), flush=True)


with sync_playwright() as pw:
    try:
        print("MFA before", rows(qm), "| club policy rows:", pol0, flush=True)
        s = Session(pw, "QA_CA2"); p = s.page; s.go(SEC); p.wait_for_timeout(2500)
        with p.expect_response(lambda r: "/api/account-security/mfa/enrol" in r.url, timeout=20000) as ri:
            p.get_by_role("button", name="Turn on").click()
        secret = ri.value.json().get("secret"); p.wait_for_timeout(1200); t = " ".join(p.inner_text("main").split())
        shown = bool(secret) and secret in t; qr = p.locator("main svg, main img").count()
        code = p.locator("#mfa-self-code"); code.fill("000000"); s.mark(); p.get_by_role("button", name="Confirm").click(); p.wait_for_timeout(2500); err = alerts(p)[:160]; m1 = rows(qm)
        ra.add(s, "MFA set-up: key and QR shown; a wrong code is refused", "validation", SEC, "Account security > Turn on; the QR and the key appear; type 000000; Confirm", "QR and key shown; 'That code is not right'; MFA stays off", shown and qr > 0 and m1 and m1[0]["enabled"] == "0" and bool(err), f"key shown on screen: {shown}; QR drawn: {qr > 0}; message: {err}; db: {m1}; calls: {writes(s)}", "High")
        code.fill(totp(secret)); s.mark()
        with p.expect_response(lambda r: "/api/account-security/mfa/confirm" in r.url, timeout=20000) as rc:
            p.get_by_role("button", name="Confirm").click()
        codes = list(rc.value.json().get("recoveryCodes") or []); p.wait_for_timeout(2000); t = " ".join(p.inner_text("main").split()); m2 = rows(qm)
        ra.add(s, "MFA set-up: the right code switches it on; recovery codes shown once", "functional", SEC, "Type the 6-digit code from the authenticator key; Confirm", "MFA on; recovery codes listed with 'shown only once'; status reads On with the count", m2[0]["enabled"] == "1" and len(codes) >= 5 and "shown only once" in t and all(c in t for c in codes[:2]), f"db: {m2}; recovery codes given: {len(codes)}; note shown: {'shown only once' in t}; status line: {t[t.find('On'):][:70] if 'On' in t else '?'}; calls: {writes(s)}", "High")
        s.go(SEC); p.wait_for_timeout(2500); t2 = " ".join(p.inner_text("main").split())
        ra.add(s, "MFA: recovery codes are not shown again", "security", SEC, "Reload Account security", "Status On with 'Unused recovery codes: N'; the codes themselves are gone from the screen", "Unused recovery codes" in t2 and not any(c in t2 for c in codes), f"status: {t2[t2.find('On'):][:80]}; any code still on screen: {any(c in t2 for c in codes)}")
        st_api = A.call("POST", "/api/account-security/mfa/disable", role="QA_MEM1", body={"code": "000000"}); m2b = rows(qm)
        ra.add(None, "MFA: another member's call cannot switch it off", "security", "/api/account-security/mfa/disable", "As QA member 2219 call 'switch off' with a made-up code", "Refused; member 2216 still has MFA on", st_api[0] in (400, 401, 403) and m2b[0]["enabled"] == "1", f"{st_api[0]} {json.dumps(st_api[1])[:100]}; 2216 still on: {m2b[0]['enabled']}", "High", shot=False)
        s.close()
        # ---- sign in: second step
        b, pg, t = signin(pw); step2 = pg.locator("#mfa-code").count() > 0 and "/login" in pg.url
        pg.fill("#mfa-code", "000000") if step2 else None; pg.click('button[type="submit"]') if step2 else None; pg.wait_for_timeout(3000); e1 = " ".join(pg.locator("[role=alert]").all_inner_texts())[:160]; still = "/login" in pg.url; sh = shot(pg, "DEEP-COM-ACC-12")
        ra.add(None, "MFA sign-in: password alone is not enough; a wrong code is refused", "security", "/login", "Sign out; sign in with the right email and password; the 'Verify it is you' step appears; type 000000", "No dashboard after the password; the code step is shown; wrong code refused, still on the sign-in page", step2 and still and bool(e1), f"code step shown after the password: {step2}; screen: {t[:120]}; after 000000: still on sign-in {still}, message: {e1}", "Critical", shot=False)
        if step2:
            pg.fill("#mfa-code", totp(secret)); pg.click('button[type="submit"]')
            try: pg.wait_for_url(lambda u: "/login" not in u, timeout=30000)
            except Exception: pass
            pg.wait_for_timeout(2500); inn = "/login" not in pg.url
            ra.add(None, "MFA sign-in: the right code opens the account", "functional", "/login", "Type the current 6-digit code; continue", "Signed in: the club admin dashboard opens", inn, f"landed on {pg.url.split('/admin')[-1][:70]}", "Critical", shot=False)
        b.close()
        # ---- recovery code, then the same one again
        b, pg, t = signin(pw); rcode = codes[0]; pg.fill("#mfa-code", rcode); pg.click('button[type="submit"]')
        try: pg.wait_for_url(lambda u: "/login" not in u, timeout=30000)
        except Exception: pass
        pg.wait_for_timeout(2500); inn = "/login" not in pg.url; left = A.call("GET", "/api/account-security/mfa", role="QA_CA2")[1]; b.close()
        ra.add(None, "MFA sign-in: a recovery code works once", "functional", "/login", "Sign in again; at the code step type one of the recovery codes", "Signed in; the count of unused recovery codes drops by one", inn and isinstance(left, dict) and left.get("recoveryCodesLeft") == len(codes) - 1, f"signed in: {inn}; unused recovery codes now: {left.get('recoveryCodesLeft') if isinstance(left, dict) else left} of {len(codes)}", "High", shot=False)
        b, pg, t = signin(pw); pg.fill("#mfa-code", rcode); pg.click('button[type="submit"]'); pg.wait_for_timeout(3500); e2 = " ".join(pg.locator("[role=alert]").all_inner_texts())[:160]; still = "/login" in pg.url; b.close()
        ra.add(None, "MFA sign-in: a used recovery code is refused", "security", "/login", "Sign in again; type the same recovery code a second time", "Refused; still on the sign-in page", still and bool(e2), f"still on sign-in: {still}; message: {e2}", "Critical", shot=False)
        # ---- switch off through the screen (needs a full sign-in with a code first)
        b, pg, t = signin(pw); pg.fill("#mfa-code", totp(secret)); pg.click('button[type="submit"]'); pg.wait_for_url(lambda u: "/login" not in u, timeout=30000); pg.wait_for_timeout(2000)
        pg.goto(ADMIN + SEC, wait_until="domcontentloaded"); pg.wait_for_timeout(3500); req = "Required for your account" in pg.inner_text("main")
        pg.get_by_role("button", name="Turn off").click(); pg.wait_for_timeout(600); pg.fill("#mfa-self-code", "000000"); pg.get_by_role("button", name="Confirm").click(); pg.wait_for_timeout(2500); e3 = " ".join(pg.locator("main [role=alert]").all_inner_texts())[:160]; m3 = rows(qm)
        ra.add(None, "MFA switch off: a wrong code is refused", "security", SEC, "Account security > Turn off; type 000000; Confirm", "Refused; MFA stays on", m3[0]["enabled"] == "1" and bool(e3), f"message: {e3}; db enabled: {m3[0]['enabled']}; 'required by your club' note shown: {req}", "High", shot=False)
        pg.fill("#mfa-self-code", totp(secret)); pg.get_by_role("button", name="Confirm").click(); pg.wait_for_timeout(3000); t4 = " ".join(pg.inner_text("main").split()); m4 = rows(qm); sh = shot(pg, "DEEP-COM-ACC-17"); b.close()
        ra.add(None, "MFA switch off: the right code switches it off", "functional", SEC, "Type the current code; Confirm", "Status reads Off; the Turn on button is back", m4[0]["enabled"] == "0" and "Off." in t4, f"db: {m4}; screen: {t4[t4.find('Multi-factor'):][:140]}", "High", shot=False)
        s = Session(pw, "QA_CA2"); landed = s.page.url.split("/admin")[-1][:60]; s.go(SEC); s.page.wait_for_timeout(2000); t5 = " ".join(s.page.inner_text("main").split())
        pol1 = rows("select * from club_security_policy where fk_club_id=31766") if pol0 != "n/a" else "n/a"
        ra.add(s, "After switching off: a normal sign-in works; club policy untouched", "functional", "/login", "Sign out; sign in with email and password only; open Account security", "Dashboard opens with no code step; MFA Off; 'require for every member' unchanged", "/login" not in s.page.url and "Off." in t5 and pol1 == pol0, f"landed on {landed}; status: {t5[t5.find('Off'):][:60]}; club policy before {pol0}, after {pol1}", "Critical")
        s.close()
    except Exception as ex:
        ra.add(None, "MFA cycle stopped", "functional", SEC, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; MFA switched off by the safety net, see log", shot=False)
    finally:
        off_by_api()
print("MFA after", rows(qm))
