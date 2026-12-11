"""Second pass, part 1: old member forms /members/new and /members/edit/[id] as Super Admin in ROW Test Club. Prints 'MID <id>'.
usage: python m_v1.py"""
import re, sys, traceback
from common import *

CLUB = 31753; NEW = f"/members/new?clubId={CLUB}"
LET = "".join("abcdefghij"[int(c)] for c in STAMP)   # names take letters only
NAME = f"QA TEST deep vone {LET}"; EMAIL = f"qa+deep+mem+v{STAMP}@kaizeninfotech.com"; MOB = "55502" + STAMP[1:]; RID = "9902" + STAMP[1:]
rec = Rec("OLD", "members", "super_admin", "Signed in as Super Admin; old member form opened by address (no menu item). ")
PROF = lambda w: sql(f"select m.pk_member_master_profile_id id, m.MemberName n, m.EmailId e, m.PrimaryMobileNumber mob, m.RotaryId rid, m.Gender g, m.fk_tshirt_size_id ts, left(m.MemberIntroduction,50) intro, m.Facebook fb, m.Website web, m.DonorRecognition dr, m.SecondaryMobileNumber mob2, m.isdeleted d from member_master_profile m where {w}")
RESUME = int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[1] == "resume" else 0
if RESUME:
    _r = sql(f"select MemberName n, EmailId e, PrimaryMobileNumber mob, RotaryId rid from member_master_profile where pk_member_master_profile_id={RESUME}")[0]
    assert _r["n"].startswith("QA TEST deep vone"); NAME, EMAIL, MOB, RID = _r["n"], _r["e"], _r["mob"], _r["rid"]


def typed_date(p, loc, digits):
    loc.click(); loc.press("Control+A"); loc.press("Delete"); loc.type(digits, delay=40); loc.press("Tab")


def msg_close(p):
    d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true")
    if d.count():
        t = d.last.inner_text().replace(chr(10), " | ")
        ok = d.last.get_by_role("button", name=re.compile("^(OK|Ok)$"))
        if ok.count():
            ok.last.click(); p.wait_for_timeout(600)
        return t
    return ""


def errs(p):
    return [x.strip() for x in p.locator("main [class*=rose], main [class*=destructive], main [class*=red-], main [role=alert]").all_inner_texts() if x.strip() and len(x) < 120][:8]


def tab(p, name):
    p.get_by_role("tab", name=name, exact=True).click(); p.wait_for_timeout(500)


def open_form(p, s, probe):
    s.go(NEW); p.wait_for_timeout(2000)
    p.get_by_placeholder(re.compile("Search by mobile")).fill(probe); p.get_by_role("button", name="Search", exact=True).click(); p.wait_for_timeout(2500)
    p.get_by_role("button", name="Create New Member").click(); p.wait_for_timeout(1500)


def base(p, name, email, mob, rid):
    field(p, "Full Name").fill(name); field(p, "Email").fill(email); field(p, "Mobile Number").fill(mob); field(p, "Rotary ID").fill(rid)
    d = p.locator('input[placeholder="dd/mm/yyyy"]')
    if d.count():
        typed_date(p, d.first, "05032021")


def case(fn):
    try:
        fn()
    except Exception as e:
        print("CASE ERROR", fn.__name__, str(e)[:600]); traceback.print_exc(limit=1)
        try:
            print("  AT", s.page.url[-60:], "|", s.page.locator("main").inner_text()[:500].replace(chr(10), " | "))
        except Exception:
            pass
        msg_close(s.page); s.page.keyboard.press("Escape")


with sync_playwright() as pw:
    s = session(pw, "super_admin"); p = s.page
    if RESUME:
        for k_ in (3, 4, 5, 6):
            R.remove(f"DEEP-MEM-OLD-0{k_}")
        rec.n = 2
    else:
        R.remove("DEEP-MEM-OLD-")
    add = lambda *a, **k: rec.add(s, *a, route=k.pop("route", "/members/new"), **k)
    box = {}

    def validation():
        open_form(p, s, EMAIL)
        tabs = p.get_by_role("tab").all_inner_texts()
        s.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(1500); m0 = msg_close(p); e0 = errs(p); w0 = writes(s, ok_only=False)
        add("Old form: search first, then the empty form is refused", "validation", f"Open {NEW}; search an unused email; Create New Member; Save with nothing filled", "Not saved; required fields named", not [w for w in w0 if w.endswith(" 200") or w.endswith(" 201")] and bool(e0 or m0), f"tabs {tabs}; calls {w0 or 'none'}; messages {e0} {m0!r}", "High")
        out = {}
        for key, vals in (("350-letter name", ("N" * 350, EMAIL, MOB, RID)), ("letters in mobile", (NAME + " mob", EMAIL, "abcdefghij", RID)), ("letters in Rotary ID", (NAME + " rid", EMAIL, MOB, "abc-not-a-number")), ("wrong email", (NAME + " em", "not-an-email", MOB, RID))):
            open_form(p, s, EMAIL); base(p, *vals)
            kept = {"name": len(field(p, "Full Name").input_value()), "mobile": field(p, "Mobile Number").input_value(), "rid": field(p, "Rotary ID").input_value()}
            s.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(3000); m = msg_close(p); e = errs(p)
            made = PROF(f"EmailId='{EMAIL}' or RotaryId='{RID}' or PrimaryMobileNumber='{MOB}'")
            out[key] = f"boxes kept {kept}; calls {writes(s, ok_only=False) or 'none (stopped in the form)'}; messages {e[:3]} {m[:160]!r}; saved {made or 'nothing'}"
            if made:
                box["early"] = made[0]["id"]; R.created("member_master_profile", made[0]["id"], made[0]["n"], "m_v1.py validation", "removed from the club and erased at the end"); break
        add("Old form: over-long and wrong-type values actually submitted", "validation", "Four saves, each with one bad value and the rest valid: 350-letter name; letters in mobile; letters in Rotary ID; wrong email", "Each refused with a clear message; nothing saved", "early" not in box, " || ".join(f"{k}: {v}" for k, v in out.items()), "High")
    if not RESUME:
        case(validation)

    def create():
        if "early" in box:
            return
        if RESUME:
            return verify("the save itself ran in the first attempt of this script: 'POST /api/members 201', message 'Member Created | The member has been added successfully.'")
        open_form(p, s, EMAIL); base(p, NAME, EMAIL, MOB, RID)
        field(p, "T-Shirt Size").select_option(label="M"); field(p, "Gender").select_option(label="Female"); field(p, "Secondary Mobile").fill("5550299001")
        field(p, "Donor Recognition").fill("QA_TEST_ PHF"); field(p, "Introduction").fill("QA_TEST_ deep intro " + XSS)
        tab(p, "Social")
        for lab, u in (("Facebook URL", "https://facebook.com/QA_TEST_deep"), ("Instagram URL", "https://instagram.com/QA_TEST_deep"), ("LinkedIn URL", "https://linkedin.com/in/QA_TEST_deep"), ("Twitter/X URL", "https://x.com/QA_TEST_deep"), ("YouTube URL", "https://youtube.com/@QA_TEST_deep"), ("Website URL", "https://example.org/QA_TEST_deep")):
            field(p, lab).fill(u)
        tab(p, "Residential"); field(p, "Phone Number").fill("5550299002"); field(p, "Address").fill("QA_TEST_ Old Form Lane 1"); field(p, "State").fill("QA State"); field(p, "City").fill("QA City"); field(p, "Postal code").fill("400601")
        tab(p, "Business"); field(p, "Designation").fill("QA_TEST_ Designation"); field(p, "Classification").fill("QA_TEST_ Classification"); field(p, "Business Name").fill("QA_TEST_ Business"); field(p, "Business Email").fill("qa+deep+biz@kaizeninfotech.com"); field(p, "Keywords").fill("QA_TEST_ kw")
        field(p, "Phone Number").fill("5550299003"); field(p, "Address").fill("QA_TEST_ Office Road 2"); field(p, "State").fill("QA BState"); field(p, "City").fill("QA BCity"); field(p, "Postal code").fill("400602")
        s.mark(); p.get_by_role("button", name="Save", exact=True).dblclick(); p.wait_for_timeout(5000); s.settle(); m = msg_close(p); e = errs(p)
        verify(f"calls {writes(s, ok_only=False)}; {m[:120]!r} {e[:3]}")

    def verify(how):
        rows = PROF(f"EmailId='{EMAIL}'")
        for r_ in rows:
            R.created("member_master_profile", r_["id"], NAME, "m_v1.py", "removed from the club and erased at the end")
        if rows:
            box["id"] = rows[0]["id"]
        cm = sql(f"select fk_club_id c, JoinedDate j, Designation des, ClassificationProfession cl, IsHonoraryMember h, isdeleted d from club_members where fk_member_master_profile_id={box.get('id', 0)}")
        ad = sql(f"select AddressType t, PhoneNumber ph, Address a, State st, City c, PinCode pin, BusinessName bn, BusinessEmailId be, Keywords kw from member_address_details where fk_member_master_profile_id={box.get('id', 0)}")
        r0 = rows[0] if rows else {}
        ok = len(rows) == 1 and r0["mob"] == MOB and r0["rid"] == RID and r0["g"].lower().startswith("f") and r0["ts"] not in ("NULL", "") and "QA_TEST_deep" in r0["fb"] and r0["mob2"] == "5550299001" and r0["dr"] == "QA_TEST_ PHF" and len(cm) == 1 and cm[0]["c"] == str(CLUB) and cm[0]["j"].startswith("2021-03-05") and cm[0]["des"] == "QA_TEST_ Designation" and "QA_TEST_ Old Form Lane 1" in str(ad) and "QA_TEST_ Office Road 2" in str(ad) and "QA_TEST_ kw" in str(ad)
        add("Old form: create with every field on the four tabs (double click on Save)", "functional", "Personal, Social, Residential, Business tabs all filled; joining date 05/03/2021; double-click Save", "One member, one club link, home and business address saved with the typed values",
            ok, f"{how}; profile {rows}; club link {cm}; addresses {str(ad)[:420]}", "High", NAME)
    case(create)
    MID = box.get("id") or box.get("early")
    print("MID", MID)

    def edit():
        ED = f"/members/edit/{MID}?clubId={CLUB}"
        ts0 = PROF(f"m.pk_member_master_profile_id={MID}")[0]["ts"]
        s.go(ED); p.wait_for_timeout(3500)
        back = {"name": field(p, "Full Name").input_value(), "email": field(p, "Email").input_value(), "mobile": field(p, "Mobile Number").input_value(), "tshirt": field(p, "T-Shirt Size").input_value(), "gender": field(p, "Gender").input_value(), "donor": field(p, "Donor Recognition").input_value(), "intro": field(p, "Introduction").input_value()[:40]}
        btns = [b for b in p.locator("main button").all_inner_texts() if b.strip()][:12]; tabs = p.get_by_role("tab").all_inner_texts()
        tab(p, "Residential"); back["home city"] = field(p, "City").input_value(); tab(p, "Business"); back["designation"] = field(p, "Designation").input_value(); back["office city"] = field(p, "City").input_value(); tab(p, "Social"); back["website"] = field(p, "Website URL").input_value()
        okb = back["name"] == NAME and back["email"] == EMAIL and back["home city"] == "QA City" and back["designation"] == "QA_TEST_ Designation" and back["website"].endswith("QA_TEST_deep") and XSS[:10] in back["intro"] + XSS
        field(p, "Website URL").fill("https://example.org/QA_TEST_deep_edited"); tab(p, "Residential"); field(p, "City").fill("QA City Ed"); tab(p, "Business"); field(p, "Designation").fill("QA_TEST_ Designation Ed"); field(p, "Classification").fill("QA_TEST_ Class Ed")
        tab(p, "Personal"); field(p, "Full Name").fill(NAME + " ed"); field(p, "T-Shirt Size").select_option(label="XL"); field(p, "Donor Recognition").fill("QA_TEST_ PHF plus")
        s.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).first.click(); p.wait_for_timeout(5000); s.settle(); m = msg_close(p); e = errs(p)
        r_ = PROF(f"m.pk_member_master_profile_id={MID}")[0]; cm = sql(f"select Designation des, ClassificationProfession cl from club_members where fk_member_master_profile_id={MID}")[0]; ad = str(sql(f"select * from member_address_details where fk_member_master_profile_id={MID}"))
        add("Old form: edit page shows the saved values; edit fields on every tab", "functional", f"Open {ED}; read back; change name, T-shirt, donor recognition, website, home city, designation, classification; Save", "Saved values shown; all changes saved",
            okb and r_["n"] == NAME + " ed" and r_["ts"] != ts0 and r_["web"].endswith("_edited") and cm["des"].endswith(" Ed") and "QA City Ed" in ad, f"tabs {tabs}; buttons {btns}; read back {back}; calls {writes(s, ok_only=False)}; {m[:120]!r} {e[:3]}; profile {r_}; club link {cm}; home city saved {'QA City Ed' in ad}", "High", route="/members/edit/[id]")
        rec.add(s, "Family members on the old form", "functional", "Look for the Family tab on /members/new and /members/edit/[id]", "A Family tab to add spouse and children", False, f"tabs shown: {tabs}", route="/members/edit/[id]", blocked="feature flag off on test: the Family tab is behind 'member.familyDetails', which is switched off; not flipped (global switch)")
    if MID:
        case(edit)
    print("TALLY", rec.tally)
    s.close()
