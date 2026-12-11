"""Priority 3a, on two throwaway members made for this run on the local copy (QA_TEST_ Member One / Two, ROW Test Club):
TokenFreshness (password changed; member row gone), change-password on a non-shared login, DEEP-MEM-PRV-12 both halves.
The passwords are random, made in memory, never printed or stored. Local API + local MySQL copy only."""
import lib, json, time, secrets, bcrypt
from lib import call, rec, sql, short
t = lib.tokens(); sa, ca, da = t["SA"], t["CA"], t["DA"]
C = 31753
def make(n):
    email = f"qa_test_member{n}@example.invalid"; pw = "Qa!" + secrets.token_urlsafe(12) + "9x"
    old = sql(f"select pk_member_master_profile_id from member_master_profile where EmailId='{email}'")
    if old: wipe(int(old))
    print("insert member:", sql(f"insert into member_master_profile (MemberName,EmailId,PrimaryMobileNumber,created_by,isdeleted) values ('QA_TEST_ Member {n}','{email}','00000000{n:02d}',1,0)") or "ok")
    mid = int(sql(f"select pk_member_master_profile_id from member_master_profile where EmailId='{email}'"))
    print("club row:", sql(f"insert into club_members (fk_club_id,fk_member_master_profile_id,JoinedDate,IsActive,created_by,isdeleted) values ({C},{mid},curdate(),1,1,0)") or "ok")
    h = bcrypt.hashpw(pw.encode(), bcrypt.gensalt(rounds=11)).decode().replace("$2b$", "$2a$")
    print("credential:", sql(f"insert into member_credentials (fk_member_master_profile_id,PasswordHash,IsTemporaryPassword,IsActive,created_by,isdeleted) values ({mid},'{h}',0,1,1,0)") or "ok")
    return mid, email, pw
def wipe(mid):
    for tb, col in (("privacy_requests", "fk_member_id"), ("member_credentials", "fk_member_master_profile_id"), ("club_members", "fk_member_master_profile_id"), ("member_roles", "fk_member_master_profile_id"),
                    ("password_reset_tokens", "fk_member_master_profile_id"), ("member_address_details", "fk_member_master_profile_id"), ("member_family_details", "fk_member_master_profile_id"),
                    ("member_master_profile", "pk_member_master_profile_id")):
        r = sql(f"delete from {tb} where {col}={mid}")
        if r: print("  wipe", tb, r[:120])
def signin(email, pw):
    st, b = call("POST", "/api/mobile/auth/login", body={"email": email, "password": pw})
    d = b if isinstance(b, dict) else {}
    tok = d.get("token") or d.get("accessToken") or (d.get("data") or {}).get("token") if isinstance(d.get("data", {}), dict) else None
    return st, tok, (list(d.keys()) if not tok else "ok")
made = {}
m2, e2, p2 = make(2); made["member2"] = m2
m1, e1, p1 = make(1); made["member1"] = m1
json.dump(made, open(lib.HERE / "made_p3a.json", "w"))
PROBE = "/api/privacy/consent"

# ---- member 2: sign-in, change password, old token refused, member row gone -> 401
st, tok2, info = signin(e2, p2)
rec("MEM-1 a plain member signs in on the app login", "POST /api/mobile/auth/login {email, password} (throwaway member QA_TEST_ Member 2)", "200 with a token", f"{st} {info}", st == 200 and tok2)
st, b = call("GET", PROBE, tok2)
rec("TOK-1 fresh token is accepted", f"GET {PROBE} with the member's token", "200", f"{st} {short(b,80)}", st == 200)
newpw = "Qa!" + secrets.token_urlsafe(12) + "7z"
st, b = call("POST", "/api/Auth/change-password", tok2, {"currentPassword": "wrong-" + p2, "newPassword": newpw, "confirmPassword": newpw})
rec("CHG-1 change password with a wrong current password is refused", "POST /api/Auth/change-password {currentPassword: wrong, newPassword, confirmPassword}", "400 or 401, plain message", f"{st} {short(b,140)}", st in (400, 401))
st, b = call("POST", "/api/Auth/change-password", tok2, {"currentPassword": p2, "newPassword": newpw, "confirmPassword": newpw})
rec("CHG-2 change password (normal use, throwaway member, not a shared login)", "POST /api/Auth/change-password {currentPassword, newPassword, confirmPassword}", "200", f"{st} {short(b,140)}", st == 200)
time.sleep(32)   # the member's token state is cached for 30 seconds
st, b = call("GET", PROBE, tok2)
rec("TOK-2 a token issued before the password change is refused", f"GET {PROBE} with the old token, 32 s after the change", "401", f"{st} {short(b,100)}", st == 401)
st, tok2b, info = signin(e2, newpw)
rec("CHG-3 sign in with the new password", "POST /api/mobile/auth/login {email, new password}", "200 with a token", f"{st} {info}", st == 200 and tok2b)
st, b = call("GET", PROBE, tok2b)
rec("TOK-3 the new token is accepted", f"GET {PROBE} with the new token", "200", f"{st}", st == 200)
st0, _, _ = signin(e2, p2)
rec("CHG-4 the old password no longer signs in", "POST /api/mobile/auth/login {email, old password}", "401", f"{st0}", st0 == 401)
wipe(m2)
left = sql(f"select count(*) from member_master_profile where pk_member_master_profile_id={m2}")
time.sleep(32)
st, b = call("GET", PROBE, tok2b)
rec("TOK-4 a valid token for a member id that does not exist answers 401", f"GET {PROBE} with the token of member {m2}, 32 s after the member row was removed (rows left: {left})", "401", f"{st} {short(b,100)}", st == 401 and left == "0")
st, b = call("GET", "/api/clubs/31753/sub-groups?yearId=47", tok2b)
rec("TOK-5 same token on another route", "GET /api/clubs/31753/sub-groups?yearId=47 with that token", "401", f"{st} {short(b,100)}", st == 401)

# ---- member 1: erase requests (DEEP-MEM-PRV-12)
st, tok1, info = signin(e1, p1)
print("member 1 sign-in", st, info)
st, a = call("POST", "/api/privacy/me/erase-request", tok1, {})
ida = (a or {}).get("id") if isinstance(a, dict) else None
st2, a2 = call("POST", "/api/privacy/me/erase-request", tok1, {})
n = sql(f"select count(*) from privacy_requests where fk_member_id={m1} and request_type='erase'")
rec("PRV-1 the member asks twice to delete the account: one request (DEEP-MEM-PRV-12, first half)", "POST /api/privacy/me/erase-request sent twice by the member", "200 both times, same request id, one row",
    f"first {st} id {ida} status {(a or {}).get('status') if isinstance(a, dict) else short(a)}; second {st2} id {(a2 or {}).get('id') if isinstance(a2, dict) else short(a2)}; rows {n}", st == 200 and st2 == 200 and ida and a2.get("id") == ida and n == "1")
# a second waiting request, as left behind before the fix (cannot be made through the API any more)
sql(f"insert into privacy_requests (request_type,fk_member_id,fk_district_id,requested_by,reason,status,requested_at) values ('erase',{m1},1,{m1},'QA_TEST_ older waiting request','awaiting_approval',utc_timestamp())")
idb = sql(f"select max(pk_request_id) from privacy_requests where fk_member_id={m1}")
st, pv = call("GET", f"/api/privacy/members/{m1}/erase-preview", sa)
rec("PRV-2 erase preview for the member (Super Admin)", "GET /api/privacy/members/{id}/erase-preview", "200", f"{st} {short(pv,160)}", st == 200)
st, b = call("POST", f"/api/privacy/members/{m1}/erase", sa, {"reason": "QA_TEST_ replay of PRV-12", "confirm": "wrong name"})
rec("PRV-3 erase with the wrong confirmation name is refused", "POST /api/privacy/members/{id}/erase {reason, confirm:'wrong name'}", "400", f"{st} {short(b,140)}", st == 400)
st, b = call("POST", f"/api/privacy/members/{m1}/erase", sa, {"reason": "QA_TEST_ replay of PRV-12", "confirm": "QA_TEST_ Member 1"})
rows = sql(f"select pk_request_id,status,coalesce(error,'') from privacy_requests where fk_member_id={m1} and request_type='erase' order by pk_request_id")
others = [r.split("\t") for r in rows.splitlines() if r.split("\t")[0] in (str(ida), str(idb))]
rec("PRV-4 erasing the member closes the other waiting erase requests (DEEP-MEM-PRV-12, second half)", "POST /api/privacy/members/{id}/erase {reason, confirm: the member's name} as Super Admin, with two waiting requests on the member",
    "200 completed; both waiting requests end as rejected with a note", f"{st} status {(b or {}).get('status') if isinstance(b, dict) else short(b)}; requests (id, status, note): {rows!r}",
    st == 200 and isinstance(b, dict) and b.get("status") == "completed" and len(others) == 2 and all(o[1] == "rejected" and o[2] for o in others))
print("member row after erase:", sql(f"select MemberName,EmailId,isdeleted from member_master_profile where pk_member_master_profile_id={m1}"))
time.sleep(32)
st, b = call("GET", PROBE, tok1)
rec("TOK-6 the erased member's token is refused", f"GET {PROBE} with the erased member's token, 32 s after the erase", "401", f"{st} {short(b,100)}", st == 401)
st, b = call("POST", f"/api/privacy/members/{m1}/erase", sa, {"reason": "QA_TEST_ again", "confirm": "QA_TEST_ Member 1"})
rec("PRV-5 erasing an erased member again is refused", "POST /api/privacy/members/{id}/erase a second time", "400", f"{st} {short(b,140)}", st == 400)
