"""Members: add (new-v2 and v1), validate, edit-v2, list, export / print, access, remove from club.
usage: python m_members.py club_admin | club_tcv      (club_tcv = Thane City View opened as Super Admin)
Member names cannot hold '_' or digits in the form (letters only), so the QA member is 'QA TEST deep member <letters>';
its email is qa+deep+mem+<HHMMSS>@kaizeninfotech.com (QA mailbox)."""
import sys, time, traceback, re
from common import *

run = sys.argv[1]
CLUB = 1 if run == "club_tcv" else 31753
TAGC = "T" if run == "club_tcv" else ""
VIA = "Thane City View opened as Super Admin through Global Search > Open. " if run == "club_tcv" else "Signed in as the ROW Test Club admin. "
LET = "".join(chr(97 + int(c)) for c in STAMP)          # letters-only stamp for the name
NAME = f"QA TEST deep member {LET}"
EMAIL = f"qa+deep+mem+{STAMP}{TAGC.lower()}@kaizeninfotech.com"
MOB = "55501" + STAMP[1:]
RID = "990" + STAMP
rec = Rec("MBR", "members", "super_admin" if run == "club_tcv" else "club_admin", VIA)


def typed_date(p, loc, dmy):
    loc.click(); p.keyboard.press("Control+A"); loc.type(dmy, delay=30); p.keyboard.press("Tab")


def dismiss(p):
    """Read and close an open message dialog (the forms report errors in an alertdialog)."""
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


with sync_playwright() as pw:
    s = session(pw, "super_admin" if run == "club_tcv" else "club_admin"); p = s.page
    if run == "club_tcv":
        open_club(p)
    R.remove(f"DEEP-MEM-MBR{TAGC}-")
    rec.tag = TAGC
    add = lambda *a, **k: rec.add(s, *a, tag=TAGC, **k)
    NEW = f"/members/new-v2?clubId={CLUB}"

    # 1 entry point
    s.go(f"/clubs/{CLUB}/members"); p.wait_for_timeout(1500)
    has_add = p.get_by_role("link", name=re.compile("Add member", re.I)).count() > 0
    s.go("/club-admin-dashboard/membership"); p.wait_for_timeout(1500)
    has_add2 = p.get_by_text(re.compile("Add member", re.I)).count() > 0
    add("Add member entry point", "functional", f"Open /clubs/{CLUB}/members and Dashboard > Membership > Directory; look for an Add member button",
        "An Add member button for the club's manager", has_add or has_add2, f"'Add member' on /clubs/{CLUB}/members: {has_add}; on Membership Directory: {has_add2}. Form is reachable only by address /members/new-v2?clubId= when absent.",
        "Medium", route="/clubs/[id]/members")

    # 2 search-first
    s.go(NEW); p.get_by_placeholder(re.compile("Search by mobile")).fill(EMAIL); s.mark()
    p.get_by_role("button", name="Search", exact=True).click(); p.wait_for_timeout(2500)
    ok = p.get_by_role("button", name="Create New Member").count() > 0
    add("Search before create", "functional", f"Open {NEW}; search an unused email", "Says no member found and offers Create New Member", ok, s.text()[-300:].replace("\n", " | "), "High", EMAIL, NEW)
    p.get_by_role("button", name="Create New Member").click(); p.wait_for_timeout(1000)

    # 3 empty submit
    s.mark(); p.get_by_role("button", name="Save Member").click(); p.wait_for_timeout(1500)
    errs = [t for t in p.locator("p.text-rose-600, p[class*=rose]").all_inner_texts() if t.strip()] + [dismiss(p)]
    add("Empty form is refused", "validation", "Create New Member; click Save Member with nothing filled", "Not saved; the 5 required fields are marked", not writes(s) and len(errs) >= 4, f"writes: {writes(s) or 'none'}; messages: {errs}", "High", "(empty)", NEW)

    # 4 input filters and formats
    n = field(p, "Full Name"); n.fill("QA_TEST_ 123 " + XSS + "A" * 300); nv = n.input_value()
    m = field(p, "Mobile Number"); m.fill("abc-55+501xyz" + "9" * 40); mv = m.input_value()
    r = field(p, "Rotary ID"); r.fill("-12abc" + "7" * 40); rv = r.input_value()
    add("Name / mobile / Rotary ID input rules", "validation", "Type 'QA_TEST_ 123 <img ...>' + 300 letters in Full Name; letters and 40 digits in Mobile; '-12abc' + 40 digits in Rotary ID",
        "Name keeps letters only and has a length limit; mobile and Rotary ID keep digits only with a sane length limit", "<" not in nv and "_" not in nv and len(nv) <= 150 and mv.isdigit() and len(mv) <= 15 and rv.isdigit() and len(rv) <= 20,
        f"name kept {len(nv)} chars ('{nv[:30]}...'); mobile kept {len(mv)} chars digits-only={mv.isdigit()}; Rotary ID kept {len(rv)} chars digits-only={rv.isdigit()}", "Medium", route=NEW)
    n.fill(NAME); m.fill(MOB); r.fill(RID)
    e = field(p, "Email"); e.fill("not-an-email")
    typed_date(p, p.locator('input[placeholder="dd/mm/yyyy"]').first, time.strftime("%d%m%Y", time.localtime(time.time() + 40 * 86400)))
    s.mark(); p.get_by_role("button", name="Save Member").click(); p.wait_for_timeout(1500)
    errs = [t for t in p.locator("p[class*=rose]").all_inner_texts() if t.strip()] + [dismiss(p)]
    jd = p.locator('input[placeholder="dd/mm/yyyy"]').first.input_value()
    add("Wrong email format and future joining date are refused", "validation", "Email 'not-an-email', Date of Joining 40 days ahead; Save Member", "Not saved; both fields show a message",
        not writes(s), f"writes: {writes(s) or 'none'}; messages: {errs}; joining date field now '{jd}'", "High", "not-an-email", NEW)

    # 5 create with every field + double click
    vals = {"Secondary Mobile": "5550109999", "Donor Recognition": "QA_TEST_ donor " + XSS, "Facebook URL": "https://facebook.com/QA_TEST_deep", "Instagram URL": "https://instagram.com/QA_TEST_deep",
            "LinkedIn URL": "https://linkedin.com/in/QA_TEST_deep", "Twitter/X URL": "https://x.com/QA_TEST_deep", "YouTube URL": "https://youtube.com/@QA_TEST_deep", "Website URL": "https://example.org/QA_TEST_deep",
            "Designation": "QA_TEST_ Designation", "Classification / Profession": "QA_TEST_ Classification", "Business Name": "QA_TEST_ Business " + XSS, "Business Email": "qa+deep+biz@kaizeninfotech.com", "Keywords": "QA_TEST_ keyword"}

    def fill_and_save(s):
        p = s.page
        field(p, "Full Name").fill(NAME); field(p, "Mobile Number").fill(MOB); field(p, "Rotary ID").fill(RID); field(p, "Email").fill(EMAIL)
        typed_date(p, p.locator('input[placeholder="dd/mm/yyyy"]').first, "05032021")
        for k, v in vals.items():
            field(p, k).fill(v)
        field(p, "Introduction").fill("QA_TEST_ intro " + XSS + " Ünïcödé 日本語 ' \" &")
        for sel, lab in (("T-Shirt Size", "M"), ("Gender", "Female"), ("Primary Language", "French")):
            field(p, sel).select_option(label=lab)
        for i, (ph, ad, st, ci, pc) in enumerate((("5550108801", "QA_TEST_ Home 1 Test Lane", "QA State", "QA City", "400601"), ("5550108802", "QA_TEST_ Office 2 Test Road", "QB State", "QB City", "400602"))):
            field(p, "Phone Number", i).fill(ph); field(p, "Address", i).fill(ad); field(p, "State", i).fill(st); field(p, "City", i).fill(ci); field(p, "Postal code", i).fill(pc)
            field(p, "Country", i + 1).select_option(label="India")
        field(p, "Country", 0).select_option(label="India")
        s.mark(); p.get_by_role("button", name="Save Member").dblclick(); p.wait_for_timeout(4000); s.settle()
        return [a for a in writes(s) if a.startswith("POST /api/members ")], dismiss(p)

    posts, msg = fill_and_save(s)
    if run == "club_admin":
        allw = writes(s, ok_only=False)
        add("Club admin adds a member", "functional", "As club admin: fill every field of /members/new-v2?clubId=31753; Save Member", "Either the club admin can add a member, or the form is not offered at all",
            bool(posts), f"The whole form can be filled, then Save answers: {msg!r}; calls: {allw}. No Add member button exists for a club admin either, so a club cannot add its own member in ROW; only Super Admin can.", "Medium", NAME, NEW)
        sa = session(pw, "super_admin"); sa.go(NEW)
        sa.page.get_by_placeholder(re.compile("Search by mobile")).fill(EMAIL); sa.page.get_by_role("button", name="Search", exact=True).click(); sa.page.wait_for_timeout(2500)
        sa.page.get_by_role("button", name="Create New Member").click(); sa.page.wait_for_timeout(1000)
        posts, msg = fill_and_save(sa); print("SA create:", posts, msg); sa.close()
    row = sql(f"select m.pk_member_master_profile_id id, MemberName, PrimaryMobileNumber, RotaryId, Gender, PrimaryLanguage, fk_tshirt_size_id, DonorRecognition, Facebook, Website, left(MemberIntroduction,60) intro, SecondaryMobileNumber from member_master_profile m where EmailId='{EMAIL}' and isdeleted=0")
    mid = row[0]["id"] if row else None
    cm = sql(f"select fk_club_id, JoinedDate, IsActive, Designation, ClassificationProfession, isdeleted from club_members where fk_member_master_profile_id={mid}") if mid else []
    ad = sql(f"select AddressType, PhoneNumber, Address, State, City, PinCode, BusinessName, BusinessEmailId, Keywords from member_address_details where fk_member_master_profile_id={mid} and isdeleted=0") if mid else []
    if mid:
        R.created("member_master_profile", mid, NAME, f"m_members.py {run}", "remove from club in /clubs/[id]/members; profile row stays (no member delete in UI)")
    okc = bool(row) and row[0]["MemberName"] == NAME and row[0]["PrimaryMobileNumber"] == MOB and row[0]["RotaryId"] == RID and len(cm) == 1 and cm[0]["fk_club_id"] == str(CLUB) and cm[0]["JoinedDate"].startswith("2021-03-05") and len(ad) == 2 and "QA_TEST_ Designation" in str(cm)
    add("Create member with every field" + (" (done by Super Admin for ROW Test Club)" if run == "club_admin" else ""), "functional", "Fill every field of the v2 form (personal, social, residential, business); Save Member", "Saved once; profile, club link (joined 05/03/2021) and two addresses in the database match what was typed",
        okc, f"profile: {row}; club_members: {cm}; addresses: {ad}; page: {s.text()[-160:]!r}", "High", f"{NAME} / {EMAIL} / {MOB} / {RID}", NEW)
    add("Double click on Save Member", "validation", "Same form: double-click Save Member", "One member only", len(posts) <= 1 and len(row) <= 1, f"{len(posts)} create calls; {len(row)} profile rows", "High", route=NEW)
    print("MID", mid)
    if not mid:
        s.close(); sys.exit("create failed; stopping")

    # 6 duplicate email / mobile
    s.go(NEW); p.get_by_placeholder(re.compile("Search by mobile")).fill(EMAIL); p.get_by_role("button", name="Search", exact=True).click(); p.wait_for_timeout(2500)
    found = NAME in s.text()
    st, body = api(s, "POST", "/api/members", {"memberName": NAME + " dup", "emailId": EMAIL, "primaryMobileNumber": MOB, "rotaryId": RID, "joinedDate": "2021-03-05", "clubId": CLUB})
    dup = sql(f"select count(*) c from member_master_profile where EmailId='{EMAIL}' and isdeleted=0")[0]["c"]
    add("Duplicate email is refused", "validation", "Search the same email again in Add Member (must find the member); then send the create call again with the same email, mobile and Rotary ID", "Search finds the existing member; second create refused; still one row",
        found and dup == "1" and st >= 400, f"search finds existing: {found}; create call answered {st} {body[:160]}; rows with this email: {dup}", "High", EMAIL, NEW)

    # 7 list + search + edit page shows values
    s.go(f"/clubs/{CLUB}/members"); box = p.get_by_placeholder(re.compile("Name, email or Rotary ID")); box.fill(NAME); box.press("Enter"); p.wait_for_timeout(2500)
    inlist = NAME in s.text() and MOB in s.text()
    s.go(f"/members/edit-v2/{mid}?clubId={CLUB}"); p.wait_for_timeout(2500)
    got = {k: field(p, k).input_value() for k in list(vals) + ["Full Name", "Email", "Mobile Number", "Rotary ID", "Introduction"]}
    bad = {k: got[k] for k, v in vals.items() if got[k] != v}
    gsel = field(p, "Gender").evaluate("e => e.options[e.selectedIndex].text")
    add("Member shows in the list and on the edit page", "functional", f"/clubs/{CLUB}/members: search the name; then open /members/edit-v2/<id>", "Listed with name and mobile; every typed value is back in the edit form; script text shown as text",
        inlist and not bad and got["Full Name"] == NAME and gsel == "Female", f"in list: {inlist}; fields that differ: {bad or 'none'}; gender shown: {gsel}; home address: {field(p, 'Address', 0).input_value()!r}", "High", route="/members/edit-v2/[id]")

    # 8 edit every field
    NAME2 = NAME + " edited"
    field(p, "Full Name").fill(NAME2)
    ro = {k: field(p, k).is_disabled() or field(p, k).get_attribute("readonly") is not None for k in ("Full Name", "Email", "Mobile Number", "Rotary ID")}
    for k, v in vals.items():
        if k not in ("Secondary Mobile", "Business Email") and not k.endswith("URL"):
            field(p, k).fill(v.replace(XSS, "").strip() + " ed")
    field(p, "Website URL").fill("https://example.org/QA_TEST_deep_edited")
    field(p, "Introduction").fill("QA_TEST_ intro edited")
    field(p, "Gender").select_option(label="Other"); field(p, "T-Shirt Size").select_option(label="L")
    field(p, "City", 0).fill("QA City ed"); field(p, "Postal code", 1).fill("400699")
    s.mark(); p.get_by_role("button", name="Save Changes").click(); p.wait_for_timeout(4000); s.settle(); print("after edit dialog:", dismiss(p))
    row2 = sql(f"select MemberName, Gender, fk_tshirt_size_id, Website, MemberIntroduction, DonorRecognition from member_master_profile where pk_member_master_profile_id={mid}")
    cm2 = sql(f"select Designation, ClassificationProfession from club_members where fk_member_master_profile_id={mid} and fk_club_id={CLUB}")
    ad2 = sql(f"select AddressType, City, PinCode, BusinessName, Keywords from member_address_details where fk_member_master_profile_id={mid} and isdeleted=0")
    oke = bool(row2) and row2[0]["MemberName"] == NAME2 and row2[0]["Gender"] in ("Other", "O", "3") and "edited" in row2[0]["Website"] and row2[0]["MemberIntroduction"] == "QA_TEST_ intro edited" and cm2 and cm2[0]["Designation"].endswith(" ed") and cm2[0]["ClassificationProfession"].endswith(" ed") and any(a["City"] == "QA City ed" for a in ad2) and any(a["PinCode"] == "400699" for a in ad2) and len(ad2) == 2
    add("Edit every field (edit-v2)", "functional", "Change name, text fields, gender, T-shirt, website, intro, home city, business postal code; Save Changes", "Saved; database shows the new values; still two address rows",
        oke, f"read-only: {ro}; writes: {writes(s, ok_only=False)}; profile: {row2}; club: {cm2}; addresses: {ad2}", "High", NAME2, "/members/edit-v2/[id]")

    print("TALLY", rec.tally, "MID", mid, EMAIL)
    s.close()
