"""Members, part 2 (on the QA member made by m_members.py): foundation recognition, exports and printable outputs, list tools,
phone width, access by another club's admin; with 'remove' as last argument: remove from club.
usage: python m_members2.py club_admin|club_tcv <memberId> [remove]"""
import sys, time, traceback, re, base64
from common import *

run, mid = sys.argv[1], int(sys.argv[2])
REMOVE = len(sys.argv) > 3
CLUB = 1 if run == "club_tcv" else 31753
TAGC = "T" if run == "club_tcv" else ""
VIA = "Thane City View opened as Super Admin through Global Search > Open. " if run == "club_tcv" else "Signed in as the ROW Test Club admin. "
ROLE = "super_admin" if run == "club_tcv" else "club_admin"
me = sql(f"select MemberName, EmailId, PrimaryMobileNumber, RotaryId from member_master_profile where pk_member_master_profile_id={mid}")[0]
NAME2, EMAIL, MOB, RID = me["MemberName"], me["EmailId"], me["PrimaryMobileNumber"], me["RotaryId"]
assert NAME2.startswith("QA TEST deep"), NAME2
rec = Rec("MBD" if REMOVE else "MBX", "members", ROLE, VIA)


def dismiss(p):
    d = p.locator('[role=alertdialog]')
    if d.count() and d.first.is_visible():
        txt = d.first.inner_text().replace(chr(10), " | ")
        d.first.get_by_role("button").last.click(); p.wait_for_timeout(500)
        return txt
    return ""


def case(fn):
    try:
        fn()
    except Exception as e:
        print("CASE ERROR", fn.__name__, str(e)[:300]); traceback.print_exc(limit=1)


def fetch_bytes(s, path):
    st, b64, hdr = s.page.evaluate("""async (u) => { const r = await fetch(u, {headers: {'Authorization': 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); let x = ''; for (let i = 0; i < b.length; i += 32768) x += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return [r.status, btoa(x), r.headers.get('x-members-without-address')]; }""", BASE + path)
    return st, base64.b64decode(b64), hdr


with sync_playwright() as pw:
    s = session(pw, ROLE); p = s.page
    if run == "club_tcv":
        open_club(p)
    R.remove(f"DEEP-MEM-{rec.g}{TAGC}-")
    add = lambda *a, **k: rec.add(s, *a, tag=TAGC, **k)
    if REMOVE:
        pass
    # foundation recognition add / remove on the edit page
    def found_des():
        s.go(f"/members/edit-v2/{mid}?clubId={CLUB}"); p.wait_for_timeout(2500)
        p.locator('label:has-text("Date reached") input').fill("2024-07-01"); p.locator('label:has-text("Notes (optional)") input').fill("QA_TEST_ deep note " + XSS)
        s.mark(); p.get_by_role("button", name="Add", exact=True).click(); p.wait_for_timeout(3000); msg = dismiss(p)
        w1 = writes(s, ok_only=False)
        fd = sql(f"select * from member_foundation_designations order by 1 desc limit 1")
        shown = "QA_TEST_ deep note" in s.text()
        rm = p.locator('button[aria-label*="emove" i], button[aria-label*="elete" i], button:has-text("Remove")')
        s.mark()
        if rm.count():
            rm.last.click(); p.wait_for_timeout(1500)
            c = p.locator('[role=alertdialog] button, [role=dialog] button').filter(has_text=re.compile("Remove|Delete|Yes|Confirm", re.I))
            if c.count():
                c.last.click()
            p.wait_for_timeout(2500)
        w2 = writes(s, ok_only=False)
        left = sql(f"select count(*) c from member_foundation_designations where notes like 'QA_TEST_ deep note%' and ifnull(isdeleted,0)=0") if fd and "isdeleted" in fd[0] else sql("select count(*) c from member_foundation_designations where notes like 'QA_TEST_ deep note%'")
        add("Foundation recognition: add and remove", "functional", "Edit member: pick Paul Harris Fellow, date 01/07/2024, a note with script text; Add; then remove it", "Row saved and listed as text; removed again",
            any(a.endswith("200") or a.endswith("201") for a in w1) and shown and bool(w2) and left and left[0]["c"] == "0", f"add: {w1} {msg}; listed: {shown}; last db row: {str(fd)[:260]}; remove: {w2 or 'no remove button found'}; QA rows left: {left}", "Medium", route="/members/edit-v2/[id]")
    if not REMOVE:
        case(found_des)

    # exports and printable outputs
    def downloads():
        import io, openpyxl
        from pypdf import PdfReader
        s.go(f"/clubs/{CLUB}/members"); p.wait_for_timeout(2500)
        # the page saves files through a blob link and revokes it at once; record whether the browser reports a download
        got = {}
        try:
            with p.expect_download(timeout=25000) as d:
                s.mark(); p.get_by_role("button", name="Export to Excel").click()
            got["event"] = d.value.suggested_filename
        except Exception:
            got["event"] = None
        got["calls"] = s.calls(False)
        p.get_by_role("button", name="Print").click(); p.wait_for_timeout(700); menu = p.get_by_role("menuitem").all_inner_texts(); p.keyboard.press("Escape")
        st, xb, _ = fetch_bytes(s, f"/api/clubs/{CLUB}/members/export?format=xlsx")
        (DL / f"{run}-members.xlsx").write_bytes(xb)
        ws = openpyxl.load_workbook(io.BytesIO(xb)).active
        cells = [[str(c) if c is not None else "" for c in r] for r in ws.iter_rows(values_only=True)]
        hit = [r for r in cells if any(EMAIL in c or NAME2 in c for c in r)]
        dbn = sql(f"select count(*) c from club_members cm join member_master_profile m on m.pk_member_master_profile_id=cm.fk_member_master_profile_id where cm.fk_club_id={CLUB} and cm.isdeleted=0 and m.isdeleted=0 and cm.IsActive=1")[0]["c"]
        add("Member directory export to Excel", "functional", f"/clubs/{CLUB}/members > Export to Excel; then read the same file the button requests", "A file download starts; one row per active member; the QA member's row holds the saved values",
            st == 200 and bool(hit) and abs(len(cells) - 1 - int(dbn)) <= 3 and bool(got["event"]), f"browser download event: {got['event']} (calls: {got['calls']}); file {len(xb)} bytes, {len(cells) - 1} data rows (db active members {dbn}); header {cells[0][:16]}; QA row {hit[:1]}", "High", route="/clubs/[id]/members")
        for label, path, need in (("Member directory (PDF)", "export?format=pdf", ""), ("Mailing labels A4", "print?kind=labels&paper=a4", "Test Lane"), ("Mailing labels Letter", "print?kind=labels&paper=letter", "Test Lane"),
                                  ("Name badges A4", "print?kind=badges&paper=a4", ""), ("Name badges Letter", "print?kind=badges&paper=letter", ""), ("Table tents A4", "print?kind=tents&paper=a4", ""), ("Table tents Letter", "print?kind=tents&paper=letter", "")):
            st, pb, hdr = fetch_bytes(s, f"/api/clubs/{CLUB}/members/{path}")
            if st != 200:
                add(f"Print: {label}", "functional", f"Print > {label}", "A PDF", False, f"answered {st} {pb[:200]!r}", "High", route="/clubs/[id]/members"); continue
            (DL / f"{run}-{label.replace(' ', '_')}.pdf").write_bytes(pb)
            rd = PdfReader(io.BytesIO(pb)); txt = " ".join((pg.extract_text() or "") for pg in rd.pages[:80])
            has = "QA TEST deep" in txt
            box = rd.pages[0].mediabox; size = "x".join(str(v) for v in sorted((round(float(box.width)), round(float(box.height)))))
            want = "612x792" if "Letter" in label else "595x842"  # either orientation
            add(f"Print: {label}", "functional", f"Print menu has it ({label}); read the PDF the menu item requests", "PDF with pages on the right paper size, includes the QA member" + (" with the home address" if need else ""),
                len(rd.pages) > 0 and has and (not need or need in txt) and (label.startswith("Member directory") or size == want), f"{len(pb)} bytes, {len(rd.pages)} pages, page {size} pt; QA member present: {has}; address present: {'Test Lane' in txt}; members without address header: {hdr}; menu: {menu}", "High", route="/clubs/[id]/members")
        st, pb, _ = fetch_bytes(s, f"/api/clubs/{CLUB}/members/print?kind=labels&paper=a3")
        add("Print: wrong paper is refused", "validation", "Request labels on paper 'a3'", "400 with a message", st == 400, f"{st} {pb[:120]!r}", "Low", route="/api/clubs/{id}/members/print")
    if not REMOVE:
        case(downloads)

    # list tools
    def listtools():
        s.go(f"/clubs/{CLUB}/members"); p.wait_for_timeout(2500)
        q = p.get_by_placeholder("Filter this page"); q.fill("zzzz-no-such"); p.wait_for_timeout(800)
        empty = s.text()[-200:]
        q.fill(""); p.get_by_role("button", name="Grid view").click(); p.wait_for_timeout(1500); grid = p.locator("main").get_by_text("@").count() > 0 or "QA" in s.text()
        p.get_by_role("button", name="Table view").click()
        res = {}
        for k, v in (("name", NAME2), ("mobile", MOB), ("email", EMAIL), ("Rotary ID", RID), ("script text", XSS)):
            box = p.get_by_placeholder(re.compile("Name, email or Rotary ID")); box.fill(v); box.press("Enter"); p.wait_for_timeout(2500)
            res[k] = NAME2 in p.locator("main").inner_text()
        add("List: quick filter and grid view", "functional", "Quick filter with no match; Grid view; Table view", "Empty state for no match; grid shows members", grid and "matches" in empty, f"no-match text: {empty[-130:]!r}; grid ok: {grid}", "Medium", route="/clubs/[id]/members")
        add("List: search by name, email and Rotary ID", "functional", "The search box says 'Name, email or Rotary ID, then Enter': search the QA member's name, mobile, email, Rotary ID, then script text",
            "Found by name, by email and by Rotary ID; script text finds nobody", res["name"] and res["email"] and res["Rotary ID"] and not res["script text"], f"member found by: {res}. The API (GET /api/clubs/{CLUB}/members?search=) matches name and mobile only.", "Medium", f"{EMAIL} / {RID}", "/clubs/[id]/members")
    if not REMOVE:
        case(listtools)

    # 12 phone width
    def phone():
        m = session(pw, "super_admin" if run == "club_tcv" else "club_admin", mobile=True)
        if run == "club_tcv":
            open_club(m.page)
        res = {}
        for path in (f"/clubs/{CLUB}/members", f"/members/edit-v2/{mid}?clubId={CLUB}"):
            m.go(path); m.page.wait_for_timeout(2000)
            res[path.split("?")[0]] = m.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        m.shot("members", f"DEEP-MEM-MBR{TAGC}-phone")
        add("Phone width (390)", "responsive", "Open the members list and the edit form at 390 px", "No sideways scroll; Save reachable", all(v <= 4 for v in res.values()), f"sideways overflow in px: {res}", "Low", route="/clubs/[id]/members")
        m.close()
    if not REMOVE:
        case(phone)

    # 13 access by another club's admin
    def access():
        o = session(pw, "QA_CA2")
        g = api(o, "GET", f"/api/members/{mid}")
        pu = api(o, "PUT", f"/api/members/{mid}", {"memberName": "QA TEST hacked", "emailId": EMAIL, "primaryMobileNumber": MOB, "rotaryId": RID})
        de = api(o, "DELETE", f"/api/clubs/{CLUB}/members/{mid}")
        ex = api(o, "GET", f"/api/clubs/{CLUB}/members/export?format=xlsx"); pr = api(o, "GET", f"/api/clubs/{CLUB}/members/print?kind=labels&paper=a4")
        ls = api(o, "GET", f"/api/clubs/{CLUB}/members?page=1&pageSize=5")
        o.go(f"/members/edit-v2/{mid}?clubId={CLUB}"); o.page.wait_for_timeout(2500); ui = o.page.url.replace(ADMIN, "") + " :: " + o.text()[-150:].replace("\n", " ")
        nm = sql(f"select MemberName from member_master_profile where pk_member_master_profile_id={mid}")[0]["MemberName"]
        still = sql(f"select count(*) c from club_members where fk_member_master_profile_id={mid} and fk_club_id={CLUB} and isdeleted=0")[0]["c"]
        leak = g[0] == 200 and (MOB in g[1] or EMAIL in g[1])
        rec.add(o, "Another club's admin cannot read or change the member", "authz", f"Signed in as QA_TEST_ Club Admin Two (club 31766, other district): GET and PUT /api/members/<id>, DELETE /api/clubs/{CLUB}/members/<id>, export, print, list; open the edit page",
                "Write, export and print refused (403); phone and email not disclosed", pu[0] in (401, 403) and de[0] in (401, 403) and ex[0] in (401, 403) and pr[0] in (401, 403) and nm == NAME2 and still == "1" and not leak,
                f"GET member {g[0]} (phone/email in answer: {leak}); PUT {pu[0]} {pu[1][:80]}; DELETE {de[0]}; export {ex[0]}; print {pr[0]}; list {ls[0]} {ls[1][:60]}; name now '{nm}'; edit page: {ui}", "Critical", route="/api/members/{id}", tag=TAGC)
        o.close()
    if not REMOVE:
        case(access)

    # 14 make admin / remove admin skipped on purpose (roles). 15 remove from club
    def remove():
        global s, p
        s.go(f"/clubs/{CLUB}/members"); box = p.get_by_placeholder(re.compile("Name, email or Rotary ID")); box.fill(NAME2); box.press("Enter"); p.wait_for_timeout(2500)
        has = p.locator("tr", has_text=NAME2).first.get_by_role("button", name="More actions").count()
        if run == "club_admin":
            st, body = api(s, "DELETE", f"/api/clubs/{CLUB}/members/0")
            add("Club admin removes a member", "functional", "As club admin: look for the row menu (Edit / Remove) on the members list", "The club's manager can remove a member, or it is clearly a Super Admin only task",
                bool(has), f"row menu for the club admin: {'yes' if has else 'none (the list is read-only for a club admin; only Super Admin gets Edit / Make Admin / Remove)'}; remove call on a non-existent member answers {st} {body[:100]}", "Medium", route="/clubs/[id]/members")
            s.close(); s = session(pw, "super_admin"); p = s.page
            s.go(f"/clubs/{CLUB}/members"); box = p.get_by_placeholder(re.compile("Name, email or Rotary ID")); box.fill(NAME2); box.press("Enter"); p.wait_for_timeout(2500)
        rowl = p.locator("tr", has_text=NAME2).first
        rowl.get_by_role("button", name="More actions").click(); p.wait_for_timeout(600)
        menu = p.get_by_role("menuitem").all_inner_texts()
        s.mark(); p.get_by_role("menuitem").last.click(); p.wait_for_timeout(3000)
        d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true").last
        dlgt = d.inner_text().replace(chr(10), " | ")
        sel = [o for o in d.locator("select option").all_inner_texts()]
        if d.locator("select").count():
            d.locator("select").first.select_option(index=min(1, len(sel) - 1))
        btns = d.get_by_role("button").all_inner_texts()
        d.get_by_role("button", name=re.compile("Remove|Confirm|Yes", re.I)).last.click(); p.wait_for_timeout(4000); s.settle(); after = dismiss(p)
        cmr = sql(f"select IsActive, isdeleted, TerminationDate, TerminationReason, termination_reason_code from club_members where fk_member_master_profile_id={mid} and fk_club_id={CLUB}")
        box = p.get_by_placeholder(re.compile("Name, email or Rotary ID")); box.fill(NAME2); box.press("Enter"); p.wait_for_timeout(2500)
        gone = p.locator("tr", has_text=NAME2).count() == 0  # the empty message repeats the search text, so look for a row
        prof = sql(f"select isdeleted from member_master_profile where pk_member_master_profile_id={mid}")
        term = sql(f"select count(*) c from club_members where fk_member_master_profile_id={mid} and isdeleted=0 and IsActive=1")[0]["c"]
        add("Remove member from club" + (" (done by Super Admin)" if run == "club_admin" else ""), "functional", "Members list: row menu > last item (Remove); read the preview; pick a reason; confirm", "Member leaves the club list; club link is ended or soft-deleted in the database",
            gone and bool(cmr) and (cmr[0]["isdeleted"] == "1" or cmr[0]["IsActive"] == "0"), f"row menu: {menu}; dialog: {dlgt[:300]!r}; reasons {sel[:6]}; buttons {btns}; writes: {writes(s, ok_only=False)}; {after!r}; club_members: {cmr}; profile isdeleted: {prof}; active links left: {term}; gone from list: {gone}", "High", route="/clubs/[id]/members")
    if REMOVE:
        case(remove)
    print("TALLY", rec.tally)
    s.close()
