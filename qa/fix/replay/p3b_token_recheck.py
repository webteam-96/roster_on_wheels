"""Re-run of the two TokenFreshness steps of p3a whose set-up (not the API) was wrong:
- TOK-2: the first run changed the password in the same second the token was issued (a script, not a person); here 3 s pass first.
  The same-second result is kept as a note row (TOK-2a).
- TOK-4/5: member rows cannot be hard-deleted on this database (trigger "Hard delete not allowed"), so a member id that does not
  exist cannot be produced without forging a token (the signing key lives only in the running API's environment and was not read).
  Replayed instead on a removed (soft-deleted) account, the other half of the same check."""
import lib, json, time, secrets, bcrypt
from lib import call, rec, sql, short
made = json.load(open(lib.HERE / "made_p3a.json")); m2 = made["member2"]
rows = [json.loads(l) for l in lib.RESULTS.read_text(encoding="utf-8").splitlines() if l.strip()]
out = []
for r in rows:
    if r["case"].startswith(("TOK-4", "TOK-5")): continue
    if r["case"].startswith("TOK-2"):
        r["case"] = "TOK-2a old token after a password change made in the same second the token was issued"
        r["expected"] = "401"; r["note"] = "sign-in and change were under one second apart (script speed). LastPasswordChangeDate has whole seconds and the check is 'changed > issued', so a change in the token's own second does not end it. See TOK-2 for a real gap"
    out.append(r)
lib.RESULTS.write_text("\n".join(json.dumps(r) for r in out) + "\n", encoding="utf-8")
email = "qa_test_member2@example.invalid"; pw = "Qa!" + secrets.token_urlsafe(12) + "9x"
h = bcrypt.hashpw(pw.encode(), bcrypt.gensalt(rounds=11)).decode().replace("$2b$", "$2a$")
sql(f"delete from member_credentials where fk_member_master_profile_id={m2}")
sql(f"insert into member_credentials (fk_member_master_profile_id,PasswordHash,IsTemporaryPassword,IsActive,created_by,isdeleted) values ({m2},'{h}',0,1,1,0)")
st, b = call("POST", "/api/mobile/auth/login", body={"email": email, "password": pw}); tok = (b or {}).get("token") or (b or {}).get("accessToken")
print("sign-in", st, bool(tok))
PROBE = "/api/privacy/consent"
time.sleep(3)
newpw = "Qa!" + secrets.token_urlsafe(12) + "7z"
st, b = call("POST", "/api/Auth/change-password", tok, {"currentPassword": pw, "newPassword": newpw, "confirmPassword": newpw})
print("change", st, short(b, 80))
time.sleep(32)
st, b = call("GET", PROBE, tok)
rec("TOK-2 a token issued before the password change is refused", f"GET {PROBE} with a token issued 3 s before POST /api/Auth/change-password, 32 s after the change (state is cached 30 s)", "401", f"{st} {short(b,100)}", st == 401)
st, b2 = call("POST", "/api/mobile/auth/login", body={"email": email, "password": newpw}); tok2 = (b2 or {}).get("token") or (b2 or {}).get("accessToken")
st, b = call("GET", PROBE, tok2)
rec("TOK-3b the token from the new password is accepted", f"GET {PROBE} with the new token", "200", f"{st}", st == 200)
sql(f"update member_master_profile set isdeleted=1 where pk_member_master_profile_id={m2}")
time.sleep(32)
st, b = call("GET", PROBE, tok2)
rec("TOK-4 a valid token of a removed account answers 401", f"GET {PROBE} with the token of member {m2}, 32 s after the member row was marked deleted", "401", f"{st} {short(b,100)}", st == 401,
    "the 'member id that does not exist' form was not replayed: rows cannot be hard-deleted here (trigger) and no token was forged")
st, b = call("GET", "/api/clubs/31753/sub-groups?yearId=47", tok2)
rec("TOK-5 same token on another route", "GET /api/clubs/31753/sub-groups?yearId=47 with that token", "401", f"{st} {short(b,100)}", st == 401)
