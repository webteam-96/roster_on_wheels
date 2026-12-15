"""Events go-live approval, setup comments and event notices, through ROW's bridge against ROW's own Events server
(kaizen_events_merge 81b24581, 14 Dec 2026): an event manager cannot publish a draft, asks for it, a ROW super admin
approves or rejects it, and nobody else reaches the approvals.

    python -I kb/tools/events_approvals_e2e.py <api_base> <mysql_port> <database>
JWT secret from ROW_E2E_JWT_SECRET. Needs the stack started with ROW_VERIFY_EVENTS=1 (see the verify-row skill).
Local copies only, never production: it creates events in district 1 and deletes them.
"""
import base64, hashlib, hmac, json, os, struct, subprocess, sys, time, urllib.error, urllib.request, uuid, zlib

API, PORT, DB = sys.argv[1].rstrip('/'), sys.argv[2], sys.argv[3]
SECRET = os.environ['ROW_E2E_JWT_SECRET']
MYSQL = r"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe"
fails = 0


def sql(q):
    return subprocess.run([MYSQL, "-uroot", "-h127.0.0.1", f"-P{PORT}", DB, "-N", "-e", q],
                          capture_output=True, text=True, check=True).stdout.strip()


def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def token(member_id, roles):
    body = {"memberId": str(member_id), "name": "e2e", "email": "e2e@example.org", "roles": roles,
            "iss": "JwtIssuer", "aud": "JwtAudience", "iat": int(time.time()), "exp": int(time.time()) + 1800}
    signing = f"{b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode())}.{b64(json.dumps(body).encode())}"
    return f"{signing}.{b64(hmac.new(SECRET.encode(), signing.encode(), hashlib.sha256).digest())}"


def send(method, path, who, data=None, ctype="application/json"):
    headers = {"Content-Type": ctype, **({"Authorization": f"Bearer {who}"} if who else {})}
    try:
        with urllib.request.urlopen(urllib.request.Request(API + path, data=data, method=method, headers=headers), timeout=60) as r:
            status, raw = r.status, r.read()
    except urllib.error.HTTPError as e:
        status, raw = e.code, e.read()
    try:
        return status, json.loads(raw or b"{}")
    except ValueError:
        return status, {"raw": raw[:200].decode("utf-8", "replace")}


def ev(method, path, who, body=None):
    """One Events call through the bridge: (status, data on success, error code)."""
    s, b = send(method, "/api/events/" + path, who, json.dumps(body).encode() if body is not None else None)
    err = b.get("error") or {}
    return s, b.get("data"), err.get("code") or b.get("code"), err


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  -> {str(detail)[:400]}"))


def png():
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(b"\0\0\x40\x80")) + chunk(b"IEND", b"")


def new_event(name):
    s, e, code, err = ev("POST", f"orgs/{org}/events", DA, {"name": name, "kind": "registrant"})
    if s not in (200, 201): raise SystemExit(f"event not created: {s} {code} {err}")
    return e


def make_ready(eid, logo):
    s1 = ev("PUT", f"events/{eid}", DA, {"startsOn": "2027-03-01", "endsOn": "2027-03-02", "venue": "Town Hall", "city": "Thane",
                                         "contactEmail": "events@example.org", "registrationEnabled": True, "logoUrl": logo})
    s2 = ev("PUT", f"events/{eid}/form", DA, {"expectedVersion": 0, "schema": {"fields": [
        {"id": "name", "type": "name", "label": "Name", "required": True}, {"id": "email", "type": "email", "label": "Email", "required": True}],
        "pageBreaks": [], "fieldRules": [], "pageRules": [], "pricingRules": []}})
    return s1, s2


ROLE = ("SELECT mr.fk_member_master_profile_id FROM member_roles mr JOIN member_master_profile m ON m.pk_member_master_profile_id = mr.fk_member_master_profile_id "
        "AND m.isdeleted = 0 WHERE mr.IsActive = 1 AND mr.isdeleted = 0 AND mr.fk_role_id = {} {} ORDER BY 1 LIMIT 1")
sa_id = sql(ROLE.format(1, ""))
da_id = sql(ROLE.format(2, "AND mr.fk_district_id = 1 AND (mr.fk_club_id IS NULL OR mr.fk_club_id = 0) AND mr.fk_member_master_profile_id NOT IN "
                           "(SELECT fk_member_master_profile_id FROM member_roles WHERE fk_role_id = 1 AND isdeleted = 0)"))
SA, DA = token(sa_id, "SuperAdmin"), token(da_id, "DistrictAdmin")
made = []

s, b = send("POST", "/api/events-links/platform-admins/sync", SA)
check("super admins are passed on to Events", s == 200, (s, b))
s, link = send("GET", "/api/events-links/district/1", DA)
org = link.get("eventsOrgId")
if not org: raise SystemExit(f"no Events link for district 1: {s} {link}")
send("POST", "/api/events-links/district/1/sync", DA, b"{}")

try:
    tag = uuid.uuid4().hex[:6]
    e = new_event(f"Approval check {tag}"); eid = e["id"]; made.append(eid)
    check("a new event is a draft", e["status"] == "draft", e["status"])

    # The rule itself.
    s, _, code, err = ev("POST", f"events/{eid}/status", DA, {"status": "active"})
    check("an event manager cannot publish the draft", s == 403 and code == "GO_LIVE_APPROVAL_REQUIRED", (s, code, err))
    s, _, code, err = ev("POST", f"events/{eid}/go-live-request", DA, {})
    check("asking too early names the open setup items", s == 409 and code == "SETUP_NOT_READY" and "event.branding" in (err.get("fields") or {}).get("items", []), (s, code, err))

    # ROW stores the logo, Events keeps the link.
    line = uuid.uuid4().hex
    form = (f"--{line}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"logo.png\"\r\nContent-Type: image/png\r\n\r\n").encode() + png() + f"\r\n--{line}--\r\n".encode()
    s, up = send("POST", "/api/mass-email/image", DA, form, f"multipart/form-data; boundary={line}")
    check("the logo is uploaded to ROW", s == 200 and up.get("url", "").endswith(".png"), (s, up))
    saved, formed = make_ready(eid, up.get("url", ""))
    check("the event keeps the logo link", saved[0] == 200 and saved[1].get("logoUrl") == up.get("url"), saved)
    check("the registration form is saved", formed[0] == 200, formed)
    s, setup, *_ = ev("GET", f"events/{eid}/setup", DA)
    check("every required setup item is done", s == 200 and setup["ready"], setup)

    # Ask, and who may decide.
    s, r, code, err = ev("POST", f"events/{eid}/go-live-request", DA, {"note": "Ready for the launch"})
    check("the event manager sends the go-live request", s in (200, 201) and r["status"] == "pending", (s, code, err))
    req = (r or {}).get("id")
    s, _, code, _ = ev("POST", f"events/{eid}/go-live-request", DA, {})
    check("a second request while one waits is refused", s == 409 and code == "GO_LIVE_PENDING", (s, code))
    for name, who in (("an event manager", DA), ("a visitor", None)):
        s1, s2 = ev("GET", "approvals", who)[0], ev("POST", f"approvals/go_live/{req}/approve", who)[0]
        check(f"{name} cannot read or decide approvals", s1 in (401, 403) and s2 in (401, 403), (s1, s2))
    s, inbox, *_ = ev("GET", "approvals", SA)
    item = next((i for i in (inbox or {}).get("items", []) if i["id"] == req), None)
    check("the super admin sees the request with event, sender and note", bool(item) and item["kind"] == "go_live" and item["eventId"] == eid
          and item["note"] == "Ready for the launch" and bool(item["requestedByName"]), (s, item))
    check("money approvals stay closed while Events payments are off", ev("POST", f"approvals/refund/{req}/approve", SA)[0] == 403
          and ev("POST", f"approvals/bank_account/{req}/approve", SA)[0] == 403)

    # Reject, notice, ask again, approve.
    s = ev("POST", f"approvals/go_live/{req}/reject", SA, {"reason": ""})[0]
    check("rejecting needs a reason", s == 422, s)
    s, _, code, err = ev("POST", f"approvals/go_live/{req}/reject", SA, {"reason": "Add the dinner time"})
    check("the super admin rejects with a reason", s == 200, (s, code, err))
    s, st, *_ = ev("GET", f"events/{eid}/go-live-request", DA)
    check("the event manager sees the reason", st["latest"]["status"] == "rejected" and st["latest"]["decisionReason"] == "Add the dinner time", st)
    s, box, *_ = ev("GET", "me/notifications?box=panel", DA)
    hit = [n for n in (box or {}).get("items", []) if eid in (n.get("deepLink") or "") and not n["read"]]
    check("the rejection is in the manager's event notices", bool(hit), (s, box))
    s, r, code, err = ev("POST", f"events/{eid}/go-live-request", DA, {})
    s2, _, code2, err2 = ev("POST", f"approvals/go_live/{(r or {}).get('id')}/approve", SA)
    check("asked again, the super admin approves", s in (200, 201) and s2 == 200, (s, code, err, s2, code2, err2))
    s, now, *_ = ev("GET", f"events/{eid}", DA)
    check("the event is live", now["status"] == "active", now["status"])
    s, _, code, _ = ev("POST", f"approvals/go_live/{(r or {}).get('id')}/approve", SA)
    check("a decided request cannot be decided again", s == 409 and code == "APPROVAL_DECIDED", (s, code))

    # Comments on a setup item.
    e2 = new_event(f"Comment check {tag}")["id"]; made.append(e2)
    items = f"events/{e2}/setup/items/event.contact/comments"
    s, _, code, err = ev("POST", items, DA, {"text": "Whose phone number?"})
    check("the manager comments on a setup item", s in (200, 201), (s, code, err))
    s, th, *_ = ev("GET", items, DA)
    c = (th or {}).get("comments", [{}])[0]
    check("the comment is listed and can be changed by its writer", c.get("text") == "Whose phone number?" and c.get("canEdit") is True, th)
    s, counts, *_ = ev("GET", f"events/{e2}/setup/comments", DA)
    check("the checklist counts it", {"key": "event.contact", "count": 1} in (counts or {}).get("items", []), counts)
    s = ev("PUT", f"events/{e2}/setup/comments/{c.get('id')}", DA, {"text": "Whose phone number? The president's?"})[0]
    th = ev("GET", items, SA)[1]
    check("a changed comment is marked as edited", s == 200 and th["comments"][0]["editedAt"] and th["comments"][0]["text"].endswith("president's?"), (s, th))
    s = ev("DELETE", f"events/{e2}/setup/comments/{c.get('id')}", SA)[0]
    check("a super admin deletes it", s in (200, 204) and ev("GET", items, DA)[1]["comments"] == [], s)

    # A super admin publishes directly.
    make_ready(e2, up.get("url", ""))
    s, _, code, err = ev("POST", f"events/{e2}/status", SA, {"status": "active"})
    check("a super admin publishes without a request", s == 200, (s, code, err))

    # The district's public site lists the live public event, once, with its registration page; a private one never.
    s, _, code, err = ev("PUT", f"events/{e2}", SA, {"registrationVisibility": "invited_only"})
    check("the second event is made private", s == 200, (s, code, err))
    s, month = send("GET", "/api/public/district/1/events?year=2027&month=3", None)
    hits = [x for x in month if tag in x["title"]] if isinstance(month, list) else []
    check("the district site shows the public event and not the private one", s == 200 and [x["title"] for x in hits] == [f"Approval check {tag}"], (s, hits))
    check("with its day, place and registration page", hits and hits[0]["date"].startswith("2027-03-01T00:00:00") and hits[0]["venue"] == "Town Hall, Thane"
          and "/e/" in (hits[0]["registrationLink"] or "") and hits[0]["source"] == "district", hits)

    s = ev("POST", "me/notifications/read-all?box=panel", DA)[0]
    check("notices are marked as read", s == 200 and ev("GET", "me/notifications?box=panel", DA)[1]["unread"] == 0, s)
finally:
    for i in made:   # an active event is archived first, as the admin's bulk delete does
        ev("POST", f"events/{i}/archive", SA)
        s = ev("DELETE", f"events/{i}", SA)
        check("the test event is deleted", s[0] == 200, s)

print("ALL PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)
