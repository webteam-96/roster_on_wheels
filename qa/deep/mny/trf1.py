"""The Rotary Foundation giving (TRF contributions) for ROW Test Club: add, validate, edit, totals, delete, access, phone.
The donor is free text (QA_TEST_ name); nobody is billed or notified. Also writes grants rows that could not be run.
usage: python trf1.py"""
import json
from common import *
from dlg import DUMP

LIST, ADD = f"/clubs/{CLUB}/trf/v2", f"/clubs/{CLUB}/trf/v2/add"
W = "ROW Test Club admin > The Rotary Foundation > TRF Contributions. "
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
TAG = f"QA_TEST_ deep trf {STAMP}"
rows = lambda: sql(f"select * from trf_contributions where DonorName like 'QA_TEST_ deep trf%' order by 1") if "DonorName" in COLS else sql("select * from trf_contributions order by 1 desc limit 3")
COLS = sql("show columns from trf_contributions")
print("COLS:", " ".join(l.split("|")[1].strip() for l in COLS.split("\n")[3:-1]))
NAMECOL = next((c for c in ("DonorName", "donor_name", "MemberName", "member_name", "Name") if f"| {c} " in COLS), None)
qa = lambda: sql(f"select * from trf_contributions where {NAMECOL} like 'QA_TEST_ deep trf%' order by 1")
when = time.strftime("%Y-%m-%dT10:30", time.gmtime(time.time() - 86400))


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:600]}")


def note(p):
    d = p.locator("[role=alertdialog]:visible, [role=dialog]:visible, [data-sonner-toast], [role=alert]:visible, .text-red-500, .text-red-600, [class*=text-error], [class*=status-red]")
    return " / ".join(" ".join(t.split())[:140] for t in d.all_inner_texts() if t.strip())[:300]


def okdlg(p):
    b = p.get_by_role("button", name="OK", exact=True)
    if b.count(): b.first.click(); p.wait_for_timeout(400)


with sync_playwright() as pw:
    R.remove("DEEP-MNY-TRF-")
    s = Session(pw, "club_admin"); p = s.page
    r = Rec(s, "TRF", "trf", "club_admin")
    REQ = []
    p.on("request", lambda q: REQ.append((q.method, q.url.replace(BASE, ""), q.post_data)) if q.method != "GET" and "/api/" in q.url else None)
    ST = {}

    def total(p):
        t = flat(p.inner_text("main")); m = re.search(r"Total contributions \| \$([\d,.]+)", t); f = re.search(r"Total: \$([\d,.]+)", t)
        return (float(m.group(1).replace(",", "")) if m else None, float(f.group(1).replace(",", "")) if f else None, t)

    def fill(name, fund, amount):
        p.get_by_placeholder("Enter donor name").fill(name); p.locator("main input[type=datetime-local]").fill(when)
        if fund: p.locator("main select").first.select_option(label=fund)
        p.locator("main input[type=number]").fill(amount)

    def create():
        s.go(LIST); p.wait_for_timeout(2000); ST["t0"] = total(p)[0] or 0.0
        s.go(ADD); p.wait_for_timeout(1500); s.mark(); n0 = one("select count(*) from trf_contributions")
        p.get_by_role("button", name="Add Contribution").last.click(); p.wait_for_timeout(1500); m = note(p); okdlg(p)
        r.add("Add contribution refuses an empty form", "validation", ADD, W + "Add Contribution > save with nothing filled", "Not saved; required fields named", one("select count(*) from trf_contributions") == n0 and "/add" in p.url, f"message: {m}; POSTs {[a for a in s.api if a.startswith('POST')]}", "High", "(empty)")
        for label, amt, sev in (("a negative amount -50", "-50", "High"), ("zero", "0", "Medium"), ("an absurd amount 999999999999", "999999999999", "Medium")):
            s.go(ADD); p.wait_for_timeout(1200); s.mark(); fill(TAG + " probe", "Polio", amt)
            p.get_by_role("button", name="Add Contribution").last.click(); p.wait_for_timeout(2000); m = note(p); okdlg(p)
            n1 = one("select count(*) from trf_contributions")
            r.add(f"Add contribution refuses {label}", "validation", ADD, W + f"Donor, date, fund Polio, amount {amt}; save", "Not saved; amount flagged", n1 == n0, f"message: {m}; calls {s.calls()}; rows before {n0} after {n1}", sev, amt)
            if n1 != n0:
                pid = one(f"select max(pk_trf_id) from trf_contributions where DonorName like '{TAG} probe%' and isdeleted=0"); print("   probe saved, deleting", pid, api(s, "DELETE", f"/api/clubs/{CLUB}/trf/{pid}")[0])
            n0 = n1
        s.go(ADD); p.wait_for_timeout(1200); s.mark(); name = TAG + " " + XSS
        fill(name, "Annual (Unrestricted)", "123.45")
        p.get_by_role("button", name="Add Contribution").last.dblclick(); p.wait_for_timeout(3500); m = note(p); okdlg(p)
        q = qa(); n = len([l for l in q.split("\n") if TAG in l and "probe" not in l]); print("ROWS:", q[:1500]); print("REQ:", [x for x in REQ if "trf" in x[1].lower()][-2:])
        s.go(LIST); p.wait_for_timeout(2500); t1 = total(p); imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length")
        r.add("Add a contribution of 123.45 to the Annual Fund (double click on save)", "functional", ADD, W + "Donor name with script text, date, Annual (Unrestricted), 123.45; double click Add Contribution", "Exactly one row; list shows it; Total contributions and the footer total rise by 123.45; script text printed as text", n == 1 and "123.45" in q and t1[0] is not None and abs(t1[0] - ST["t0"] - 123.45) < 0.01 and imgs == 0, f"rows saved {n}; {m}; calls {s.calls()}; card total {ST['t0']} -> {t1[0]}; footer {t1[1]}; injected img {imgs}", "High", name)
        ST["sum_ok"] = t1

    def more_and_edit():
        s.go(ADD); p.wait_for_timeout(1200); fill(TAG + " second", "Polio", "76.55"); p.get_by_role("button", name="Add Contribution").last.click(); p.wait_for_timeout(3000); okdlg(p)
        s.go(LIST); p.wait_for_timeout(2500); t = total(p); body = [flat(x) for x in p.locator("main tbody tr").all_inner_texts()]
        amts = [float(a.replace(",", "")) for x in body for a in re.findall(r"\$\s?([\d,]+\.\d\d)", x)[:1]]
        r.add("Totals add up across funds", "functional", LIST, W + "Add a second contribution 76.55 to Polio; read the list", "Sum of the rows = footer Total = Total contributions card (start + 200.00); fund split shows Annual 123.45 and Polio 76.55", t[0] is not None and abs(t[0] - ST["t0"] - 200) < 0.01 and (t[1] is None or abs(t[1] - t[0]) < 0.01) and (not amts or abs(sum(amts) - t[0]) < 0.01), f"card {t[0]}; footer {t[1]}; row amounts {amts} sum {sum(amts) if amts else '-'}; text {t[2][150:520]}", "High")
        p.get_by_placeholder("Search donor…").fill("second"); p.wait_for_timeout(1200); n = p.locator("main tbody tr").count(); tx = flat(p.inner_text("main tbody")); p.get_by_placeholder("Search donor…").fill("")
        r.add("Search by donor", "functional", LIST, W + "Type 'second' in Search donor", "Only the second QA contribution", n == 1 and "second" in tx, f"{n} row(s): {tx[:160]}", "Medium")
        p.wait_for_timeout(800); print("ROW BUTTONS:", [b for b in p.evaluate(DUMP)["buttons"] if b][:20])
        ids = [x for x in sql(f"select 1 as marker; ").split() if False]
        pk = COLS.split("\n")[3].split("|")[1].strip(); i2 = one(f"select max({pk}) from trf_contributions where {NAMECOL} like '{TAG} second%'"); ST["pk"], ST["i2"] = pk, i2
        s.go(f"/clubs/{CLUB}/trf/v2/{i2}/edit"); p.wait_for_timeout(2500); shown = (p.get_by_placeholder("Enter donor name").input_value(), p.locator("main input[type=number]").input_value())
        s.mark(); p.get_by_placeholder("Enter donor name").fill(TAG + " second edited"); p.locator("main select").first.select_option(label="Endowment"); p.locator("main input[type=number]").fill("80")
        p.locator("main button").filter(has_text=re.compile("Save|Update")).last.click(); p.wait_for_timeout(3000); m = note(p); okdlg(p)
        row = flat(sql(f"select * from trf_contributions where {pk}={i2}")); s.go(LIST); p.wait_for_timeout(2500); t2 = total(p)
        r.add("Edit a contribution (name, fund, amount)", "functional", f"/clubs/[id]/trf/v2/[trfId]/edit", W + "Edit the second contribution: form opens with saved values; change name, fund to Endowment, amount to 80; save", "Form pre-filled (second / 76.55); SQL and list show the new values; total = start + 203.45", "76.55" in shown[1] and "edited" in row and "80.00" in row and t2[0] is not None and abs(t2[0] - ST["t0"] - 203.45) < 0.01, f"form opened with {shown}; {m}; calls {s.calls()}; card {t2[0]}; row {row[-260:]}", "High")

    def access():
        w = [x for x in REQ if "trf" in x[1].lower() and x[0] == "POST" and x[2]]
        post_url, body = (w[-1][1], json.loads(w[-1][2])) if w and w[-1][2] and w[-1][2].strip().startswith("{") else (None, None)
        put = [x for x in REQ if "trf" in x[1].lower() and x[0] == "PUT"]
        print("POST URL:", post_url, "PUT:", put[-1][:2] if put else None)
        ST["post_url"], ST["body"] = post_url, body
        o = Session(pw, "QA_CA2"); o.go("/")
        res = {}
        if post_url:
            res["POST"] = api(o, "POST", post_url, dict(body, **{k: "QA_TEST_ deep trf hack" for k in body if "name" in k.lower() and isinstance(body[k], str)}))
            base_url = post_url.split("?")[0]
            res["GET list"] = api(o, "GET", post_url); res["DELETE"] = api(o, "DELETE", f"{base_url}/{ST['i2']}")
        if put: res["PUT"] = api(o, "PUT", put[-1][1], json.loads(put[-1][2]) if put[-1][2] and put[-1][2].strip().startswith("{") else {})
        hk = one(f"select count(*) from trf_contributions where {NAMECOL} like 'QA_TEST_ deep trf hack%'"); alive = one(f"select count(*) from trf_contributions where {ST['pk']}={ST['i2']}")
        r.add("Another club's admin cannot read or change these contributions", "authz", str(post_url), "Signed in as the club admin of QA_TEST_ Club A: the same list, add, edit and delete requests for ROW Test Club", "All refused (403)", bool(res) and all(v[0] in (401, 403, 404) for v in res.values()) and hk == "0" and alive == "1", f"statuses { {k: v[0] for k, v in res.items()} }; hack rows {hk}; QA row still there: {alive}", "Critical", shot=False, s=o)
        o.go(LIST); o.page.wait_for_timeout(2500); t = flat(o.page.inner_text("body"))
        r.add("Another club's admin cannot open the page", "authz", LIST, "Club admin of QA_TEST_ Club A opens ROW Test Club's TRF address", "Access denied; no donor names", TAG not in t, t[-260:], "Critical", s=o); o.close()
        m = Session(pw, "club_admin", mobile=True); m.go(LIST); m.page.wait_for_timeout(2500); ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        r.add("TRF page at phone width", "responsive", LIST, "ROW Test Club admin, 390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=m); m.close()

    def delete():
        s.go(LIST); p.wait_for_timeout(2500)
        for k in range(6):
            body = p.locator("main tbody tr").filter(has_text="QA_TEST_ deep trf")
            if not body.count(): break
            s.mark(); b = body.first.get_by_role("button", name=re.compile("Delete|Remove")).or_(body.first.locator("button[title*=elete], button[aria-label*=elete]"))
            if not b.count(): print("no delete button in row; buttons:", body.first.locator("button").count(), [x.get_attribute("aria-label") or x.get_attribute("title") or x.inner_text() for x in body.first.locator("button, a").all()]); break
            b.first.click(); p.wait_for_timeout(1000)
            c = p.locator("[role=alertdialog]:visible, [role=dialog]:visible").last.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|OK)"))
            if c.count(): c.last.click()
            p.wait_for_timeout(2500); okdlg(p); s.go(LIST); p.wait_for_timeout(2000)
        left = qa(); live = [l for l in left.split("\n") if "QA_TEST_ deep trf" in l]
        delcol = next((c for c in ("isdeleted", "IsDeleted", "is_deleted") if f"| {c} " in COLS), None)
        livecount = one(f"select count(*) from trf_contributions where {NAMECOL} like 'QA_TEST_ deep trf%'" + (f" and coalesce({delcol},0)=0" if delcol else ""))
        t = total(p)
        r.add("Delete the QA contributions; totals return", "functional", LIST, W + "Delete each QA contribution from the list and confirm", "Rows gone from the list and deleted in SQL; Total contributions back to the start figure", livecount == "0" and "QA_TEST_ deep trf" not in t[2] and t[0] is not None and abs(t[0] - ST["t0"]) < 0.01, f"live QA rows in SQL: {livecount} (delete column: {delcol}); card {t[0]} vs start {ST['t0']}; calls {s.calls()}", "High")
        ST["left"] = livecount

    for name, fn in [("create", create), ("more_and_edit", more_and_edit), ("access", access), ("delete", delete)]: block(name, fn)
    print("LEFT:", ST.get("left"), "| REQ:", [(m, u) for m, u, b in REQ if "trf" in u.lower()][-6:])
    print(r.tally); s.close()

# grants: rows that depended on a cycle are replaced by one BLOCKED row (QA district has no tenant subscription)
remove_ids([f"DEEP-MNY-GRA-{n:02d}" for n in [6] + list(range(8, 14)) + list(range(23, 43)) + [50, 51]])
R.add(case_id="DEEP-MNY-GRA-50", module="grants", feature="Grants lifecycle: cycle, application, budget, approval, payment, interim and final report, documents, qualified clubs, cash flow export", route="/district-admin-dashboard/grants", role="district_admin", category="functional",
      steps="District admin of the QA district QA_TEST_9901: New cycle (2026-27, open, budget 5,000)", test_data="", expected="Cycle saved; the QA club applies; the whole workflow runs", actual="HTTP 400 'This district is not on ROW yet (no tenant subscription). A SuperAdmin adds it in Settings > Tenants.' The club side answers 'Your district does not run its grants on ROW' and shows the light (per-project) screen. Nothing was saved, so application, approval, payment, reports, documents and cash flow were not reached.",
      status="BLOCKED", severity="", api_calls="POST /api/districts/484/grants/cycles 400", screenshot="", notes="The only district on ROW with test logins is 5656: an open cycle there is offered to five real clubs and its workflow notices go to real district officers. Needs a QA district with a tenant subscription (a Super Admin tenant change, not made). Cycle form validation (rows GRA-01..05, 07) and the cross-district refusal (GRA-44) did run.")
print("grants rows fixed")
