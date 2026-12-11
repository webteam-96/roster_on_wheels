"""Build qa/fix/status.json: one state per bug of qa/bugs.json, from the fixers' tables.

Run: python -I qa/fix/build_status.py
Inputs: qa/bugs.json (new ids), qa/fix/bugs-old-numbering.json (old BUG numbers -> cases).
RULES below is a hand transcription of the fixers' md rows; the matching itself is mechanical:
a rule names case ids, old BUG numbers / ranges, or a wildcard, exactly as the fixer wrote them.
HAND holds the few bugs no fixer named by id (matched by route and the same fault).
"""
import json, re, sys, collections
from pathlib import Path

FIX = Path(__file__).resolve().parent
QA = FIX.parent
F, NB, OD, SD, NF = "fixed", "not a bug", "owner decision", "server or data", "not fixed"
CAUTION = [NF, OD, SD, NB, F]  # most cautious first
DEFAULT_NOTE = "No fixer reported on this bug."
R1A, R1D, MON, MOD, FP, R2D, CLB = ("round1-api.md", "round1-admin.md", "money-api.md", "modules-api.md",
                                    "firstpass-api.md", "round2-admin.md", "clubsite.md")

# where-filters for ranges that the fixer scoped in words ("page opens for a role...", "phone width", "broken images")
WHERE = {
    "nav": lambda b: b["title"] == "Protected page refuses this role",
    "resp": lambda b: b["category"] == "responsive",
    "img": lambda b: b["title"] == "Page loads clean" and "broken images" in (b.get("actual") or ""),
}

# (file, refs, state, note, flags)  refs: full case ids, oN / oN-M = old BUG numbers, AUTHZ:a-b, PREFIX-*
# flags: where=<filter>  weak (a class row: a specific row's note is preferred)  over (the fixer took over an item
# an earlier row left open: earlier claims are dropped and named in the note)
RULES = [
    # ---- round1-api.md
    (R1A, "o1-3 DEEP-MNY-MDX-03 AUTHZ:1187-1259", F, "Already fixed in the working copy: both dues controllers check the owning club on every write (WriteDeniedAsync).", ""),
    (R1A, "o4 o5", F, "Already fixed in the working copy: the member list is limited to what the viewer may see (ViewerScope).", ""),
    (R1A, "o10 SEC-API-002", F, "Already fixed in the working copy: page size is capped (PageClampFilter).", ""),
    (R1A, "DEEP-MNY-CIT-43 DEEP-MNY-CIT-34", F, "Fixed: the district is taken from the club, items must belong to this district and year, and points are worked out on the server.", ""),
    (R1A, "DEEP-MNY-CIT-22 DEEP-MNY-CIT-25 DEEP-MNY-CIT-26 DEEP-MNY-CIT-27 DEEP-MNY-CIT-50 DEEP-MNY-CIT-52 DEEP-MNY-CIT-53 DEEP-MNY-CIT-55 DEEP-MNY-CIT-56", F,
     "Fixed: awards setup now refuses negative points, a wrong bonus range, a category of another district or year, and an unknown answer type, activity or year.", ""),
    (R1A, "DEEP-MNY-CIT-57", OD, "Round 1 first left it open, unsure whether a second question on one activity is always wrong.", ""),
    (R1A, "DEEP-MNY-CIT-57", F, "Fixed: the same item twice in one category is refused on create (round 1) and on edit (money); duplicates already stored in older years are left as data.", "over"),
    (R1A, "DEEP-MNY-MDU-04 DEEP-MNY-MDU-09 DEEP-MNY-MDS-03", F, "Fixed: dues amounts and the purpose are checked on the server ([Money] and [Required] on the DTOs).", ""),
    (R1A, "DEEP-MNY-MDU-11", F, "Fixed: a second plan for the same club and year now answers 400 instead of 500.", ""),
    (R1A, "DEEP-MNY-CDU-03 DEEP-MNY-CDU-13", F, "Fixed: district dues rates refuse negative values on the server.", ""),
    (R1A, "DEEP-MNY-CDU-44", F, "Fixed in code without a schema change: deleting a district dues plan works, and is refused with 409 when payments exist.", ""),
    (R1A, "DEEP-MNY-CRE-01 DEEP-MNY-CRE-02 DEEP-MNY-CRE-04 DEEP-MNY-CRE-05 DEEP-MNY-CRE-07", F,
     "Fixed: Add Credits accepts 1 to 10,000,000 credits, no past expiry, and only a district or club that exists.", ""),
    (R1A, "DEEP-MNY-CRE-28", NF, "Round 1 left it: such a pack can no longer be created and the leftover QA pack is data.", ""),
    (R1A, "DEEP-MNY-SUB-09", F, "Fixed: entries of a deleted credit pack are left out of the wallet report.", ""),
    (R1A, "DEEP-DST-OCV-40", F, "Fixed: the OCV dues amount refuses negatives on the server, and the form checks it too.", ""),
    (R1A, "DEEP-DST-GOL-02", F, "Fixed: a goal target must be between 0 and 999,999,999.99.", ""),
    (R1A, "DEEP-MNY-TRF-04", F, "Fixed: a TRF amount has a ceiling of 999,999,999.99.", ""),
    (R1A, "DEEP-MNY-WAL-21", F, "Fixed: the largest single top-up is 100,000 on the server (error in the quote, no 500) and on the screen (Pay disabled); the owner should confirm the number.", ""),
    (R1A, "DEEP-MNY-EPL-02 DEEP-MNY-EPL-07", F, "Fixed: a payment link needs a title and at least one registration type.", ""),
    (R1A, "DEEP-MNY-EPL-34 DEEP-MNY-EPL-35", F, "Fixed: an offline payment needs a valid registration type and cannot be recorded twice.", ""),
    (R1A, "DEEP-MNY-EPL-30", F, "Fixed: deleting an active link answers 400 with a clear message instead of 500.", ""),
    (R1A, "DEEP-DST-DCM-04", F, "Fixed: committee member mobile follows the phone rule and an unknown year answers 400.", ""),
    (R1A, "DEEP-DST-AOF-04 DEEP-DST-CAT-04 DEEP-DST-CAT-05", F, "Fixed: duplicate names and a negative sort order are refused.", ""),
    (R1A, "DEEP-COM-STO-14", F, "Round 1: the API lets a club admin or editor withdraw an approved story.", ""),
    (R1A, "DEEP-MEM-BOD-04", F, "Fixed on create: the same member, office and year cannot be added twice.", ""),
    (R1A, "DEEP-MEM-SRV-01", F, "Fixed: letters in a board member's mobile are refused (200 before, 400 now).", ""),
    (R1A, "DEEP-MTG-SUR-06 DEEP-MTG-SUR-07", F, "Fixed: the survey sub group check now runs inside the transaction, so save and publish no longer fail with the database message.", ""),
    (R1A, "DEEP-COM-WAD-03", F, "Fixed: an advertisement link must be a safe web link on save, and the public feeds drop unsafe links stored earlier.", ""),
    (R1A, "DEEP-MEM-MBR-12 DEEP-MEM-MBX-12", F, "Fixed: the member list search also matches email and Rotary ID.", ""),
    (R1A, "o162", F, "Fixed: a district number must be digits only, on create and update.", ""),
    (R1A, "o137", F, "Already fixed: the broken character in the subdomain message is gone (WebsiteDomainHelper).", ""),
    (R1A, "DEEP-MEM-MBR-04 DEEP-MEM-PRO-02 DEEP-MEM-BOD-02 DEEP-MEM-SUB-01 DEEP-MEM-WEB-01", F,
     "Fixed: the server now answers over-long text with a plain message (round 1) and the input boxes have length limits (round 2 admin).", ""),
    (R1A, "DEEP-MEM-PRV-12", F, "Fixed: a second erase request returns the open one, and other waiting requests are closed when the erase is done.", ""),
    (R1A, "DEEP-MTG-DUT-05", F, "Fixed: a duty date must fall between the last 31 days and the next two years.", ""),
    (R1A, "DEEP-MTG-PRX-01", F, "Fixed: a project with an unknown module is refused.", ""),
    (R1A, "DEEP-MTG-COM-04", F, "Fixed on create: two committees with the same name and year are refused.", ""),
    (R1A, "DEEP-MNY-GRL-03", F, "Fixed: a grant report date must be between 2000 and 2100.", ""),
    (R1A, "DEEP-MNY-MEM-17", F, "Fixed: pending offline approvals answer 403 for a plain member and an AG.", ""),
    (R1A, "DEEP-MEM-DIR-01", F, "Already fixed in the working copy: a member reading another club's members gets 403.", ""),
    (R1A, "SEC-FILE-001", F, "Fixed: uploads go through an allow list, and stored files that are not a picture or PDF are served as a download.", ""),
    (R1A, "o9", F, "Fixed on read: script in event and project descriptions is cleaned on the public club and district routes.", ""),
    (R1A, "o12", F, "Fixed without a schema change: a token older than the last password change, or of a removed member, answers 401.", ""),
    (R1A, "SEC-AUTHN-003", OD, "Not fixed: ending a token at sign out needs a per-member token version column, a schema change the owner must approve.", ""),
    (R1A, "DEEP-DST-OCV-61", OD, "Not changed: OCV files are public by link on purpose (exported reports and the Live Documents page link to them), so closing them is the owner's call.", ""),
    (R1A, "DEEP-DST-OCV-60", SD, "Not a code bug: the download path is right, the older OCV files are missing on the server disk.", ""),
    (R1A, "DEEP-MNY-MEA-09", NF, "Round 1 left it as new report logic.", ""),
    # ---- round1-admin.md
    (R1D, "DEEP-DST-DMR-01 DEEP-DST-DMR-02", F, "Fixed: the district PDF and Word download of a club's monthly report now uses the /admin base path (by code and type check, not run in a browser).", ""),
    (R1D, "DEEP-DST-CMR-05 DEEP-DST-CMR-06", OD, "Not changed: the Download buttons are hidden on the draft preview on purpose (code note of 2 Dec), so showing them again is the owner's call.", ""),
    (R1D, "DEEP-COM-BUL-20", F, "Fixed: the sub group picker opens on the current Rotary year.", ""),
    (R1D, "o18 o20 o21 o31 o33-64 o67 o68 o71-78 o82-86 DEEP-DST-SAV-* DEEP-DST-XDA-09 DEEP-COM-LAN-12", F,
     "Already fixed in the working copy: the tab strip that caused the overflow now scrolls inside the hero.", "weak where=resp"),
    (R1D, "o23 DEEP-DST-DAV-16", F, "Already fixed in the working copy: the district report fits 390 px (measured as district admin in round 2).", ""),
    (R1D, "o24 o45 o70 o81", NF, "Round 1 could not find the 5 px overflow without a signed-in browser.", ""),
    (R1D, "DEEP-MNY-MDX-02", F, "Fixed: the file is saved as .xlsx and the button reads Download Excel report.", ""),
    (R1D, "DEEP-COM-LEG-02", F, "Fixed in the pages: the product name stands in for the company and empty lines are hidden; the owner still has to set the real company details in the server settings and confirm the new Terms wording.", ""),
    (R1D, "DEEP-MTG-ATT-34", F, "Fixed: the attendance standing screen stays on its tab after a save.", ""),
    (R1D, "DEEP-COM-WBN-02 DEEP-COM-WAD-02", F, "Fixed in the shared crop hooks: a PDF picked as the image is refused before the crop box opens.", ""),
    (R1D, "o161", F, "Fixed: the 'is required' hints on New district show only while the field is empty.", ""),
    (R1D, "o94 o95 o126 o154 o171", F, "Already fixed in the working copy: the page no longer calls the API with a NaN id.", ""),
    (R1D, "o96", F, "Fixed: the old monthly report preview got the same id guard as its sibling page.", ""),
    (R1D, "o87 o88", F, "Already fixed in the working copy (events layout).", ""),
    (R1D, "o6-8 o13-16 o69 o80 o145-216", F, "Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).", "weak where=nav"),
    (R1D, "DEEP-MTG-CMP-02", NB, "Not a bug: 0 to 31 is the written rule for the district meeting count.", ""),
    (R1D, "DEEP-MNY-CIT-10", NB, "Not a bug: the footer cells are the bonus total and the points total, there is no count total.", ""),
    (R1D, "DEEP-MTG-ENG-02", NB, "Round 1 could not reproduce it by code.", ""),
    (R1D, "o54 o79", NB, "By design: /settings and an edit address without an id forward to their list.", ""),
    (R1D, "o92 o97-136", SD, "Not code: the picture files are missing on the test server.", "where=img"),
    (R1D, "o112 o130 o132 o156 o159 o163 o166 o172 o175 o182 o187 o191", NF,
     "Not fixed: no small safe fix, most of the load time is many API calls on the small test server; round 2 did not look at it.", ""),
    (R1D, "o19 o93 o32 o144 o65 o66 o173 o174", OD, "Not changed: the page is refused by today's access rules, and the owner has to say if it should open.", ""),
    (R1D, "DEEP-MEM-MBR-01 DEEP-MEM-MBR-06", OD, "Whether a club admin may add members is the owner's call; round 2 only closed the form address to club admins so it matches the hidden button.", ""),
    (R1D, "DEEP-MEM-MBD-01", OD, "Whether a club admin may remove members is the owner's call.", ""),
    (R1D, "DEEP-MTG-DUT-12 DEEP-MTG-EVT-05 DEEP-COM-STO-14 DEEP-MEM-INS-04", OD, "Round 1 admin listed it as a feature choice for the owner.", ""),
    (R1D, "DEEP-DST-XDA-05", OD, "A screen for the cross-district grantee is a feature choice for the owner.", ""),
    (R1D, "DEEP-DST-MOD-03", OD, "Not changed: per-club module switches are menu switches by design, and whether a switched-off module's page and API should refuse is the owner's call.", ""),
    # ---- money-api.md
    (MON, "DEEP-MNY-MDU-06 DEEP-MNY-CDU-05", F, "Fixed: the shared money rule refuses a third decimal.", ""),
    (MON, "DEEP-MNY-INV-43", F, "Fixed: an invoice amount with a third decimal is refused.", ""),
    (MON, "DEEP-MNY-DON-29", F, "Fixed: a campaign goal or minimum amount with a third decimal is refused.", ""),
    (MON, "DEEP-MNY-MDU-08 DEEP-MNY-CDU-08 DEEP-MNY-EPL-09", F, "Fixed: CC and approver emails are checked on the server.", ""),
    (MON, "DEEP-MNY-CDU-07", F, "Fixed: district dues need a purpose.", ""),
    (MON, "DEEP-MNY-ACC-14", F, "Fixed: a second payee with the same name is refused on create and rename.", ""),
    (MON, "DEEP-MNY-MEA-09", F, "Fixed by the money fixer: open hand-made invoices are added to the aged balances report.", "over"),
    (MON, "DEEP-MNY-CRE-28", OD, "Delete of an unused expired pack is fixed (money); editing one stays refused until the owner decides, because an edit would bring expired credits back to life.", "over"),
    # ---- modules-api.md
    (MOD, "DEEP-MTG-EVT-05 DEEP-MTG-EVC-05", F, "Fixed: a rename call was added to the API and a rename in the row to the screen.", "over"),
    (MOD, "DEEP-MTG-DUT-12", F, "Fixed: an edit call was added to the API and an edit button per row to the screen.", "over"),
    (MOD, "DEEP-MTG-YTH-12", F, "Fixed: a youth participant with status applied, withdrawn or declined can be deleted (API and screen).", ""),
    (MOD, "DEEP-MEM-INS-04", F, "Fixed: login activity can be exported as CSV (API and an Export CSV button).", "over"),
    (MOD, "DEEP-MEM-SRT-02", F, "Fixed: the member list sorts by name and status (API sort parameter and clickable headings).", ""),
    (MOD, "DEEP-MEM-MBD-01", F, "Removing a member who does not exist now answers 404 instead of 204 (modules).", ""),
    (MOD, "DEEP-COM-WLN-03", F, "Fixed: website languages are limited to the eight product languages.", ""),
    (MOD, "DEEP-COM-WHL-01", F, "Fixed: a page with no section cannot be published.", ""),
    (MOD, "DEEP-DST-DCG-04", F, "Fixed on create: the same district committee group name twice is refused.", ""),
    (MOD, "DEEP-DST-CGL-03", F, "Fixed: club and district goal targets have a ceiling of 999,999,999 and refuse negatives.", ""),
    (MOD, "DEEP-DST-DCG-16", F, "Fixed: the inline rename of a committee group no longer answers 403 for a district admin.", ""),
    (MOD, "DEEP-DST-DCG-14", F, "Already fixed by round 1: group members use the same phone rule (mobile abc123 answers 400).", ""),
    (MOD, "DEEP-MTG-PRJ-09 DEEP-MTG-PRJ-16 DEEP-MTG-PRJ-24 DEEP-MTG-PRJ-32 DEEP-MTG-PRJ-40", F,
     "Fixed: Auto-suggest stays off by design while no AI key is set, and the screen now shows the plain message beside the button.", ""),
    (MOD, "DEEP-COM-WBN-11 DEEP-COM-WAD-11", F, "Fixed in the API and on the screen: Deactivate keeps the stored link and document.", ""),
    (MOD, "DEEP-COM-MAS-25", OD, "By design today: mass emails keep their own delivery record, and listing them in the Email log is a new feature for the owner to decide.", ""),
    (MOD, "DEEP-MTG-CMR-02", OD, "Not changed: a recorded session feeds the report's attendance figure only, and counting it as a meeting is a new rule for the owner to decide.", ""),
    (MOD, "DEEP-MTG-CMP-02", NB, "Not a bug: 0 to 31 is the written rule for the district meeting count.", ""),
    (MOD, "DEEP-DST-CIT-04 DEEP-DST-CIT-05", F, "Fixed: award category sort order must be 0 or more, and one name per district and year.", ""),
    (MOD, "DEEP-COM-SUR-06 DEEP-COM-SUR-08", F, "Fixed by round 1 (same cause as DEEP-MTG-SUR-06): the sub group check runs inside the transaction, so the draft saves and publish is reached.", ""),
    (MOD, "DEEP-MEM-MBXT-12", F, "Fixed by round 1 in the shared member search: email and Rotary ID are matched.", ""),
    (MOD, "DEEP-COM-WPG-08", SD, "Not code: the public site's certificate is server set-up.", ""),
    (MOD, "DEEP-COM-DWP-08", SD, "Not code: the district site has no host binding on the test server (server set-up).", ""),
    (MOD, "DEEP-COM-ELG-01", F, "Fixed for new rows: the email log is written in UTC; rows written before the deploy stay 5.5 hours ahead until the owner runs the correction script.", ""),
    (MOD, "DEEP-COM-IMG-04", F, "Fixed: deleting a library file that a published page uses answers 409 with the page names unless forced.", ""),
    (MOD, "DEEP-COM-DME-08", F, "Fixed in the API: district non-opener count and resend calls were added; the resend card is on the district sent-email pages in the working copy (seen in code, no fixer table lists the screen).", ""),
    # ---- firstpass-api.md
    (FP, "o28", F, "Fixed: a settings flag that is not sent keeps its stored value.", ""),
    (FP, "o29", F, "Fixed: a self edit can no longer change Rotary ID, donor recognition, youth flag or joining date.", ""),
    (FP, "o139", F, "Fixed: the duplicate check names the holder only to Super Admin or the holder's club manager.", ""),
    (FP, "o141", F, "Fixed: the Rotary.org ping answers 502 with a plain message instead of 500.", ""),
    (FP, "o90 o91", F, "Already fixed in the working copy: another club's or district's state answers 403 (ViewerScope).", ""),
    (FP, "o17", SD, "Not a code bug: the OCV document file is not on the server disk.", ""),
    (FP, "o22", NB, "Correct answer: club 1 is not in the caller's AG group, and it was not reproduced on the local copy.", ""),
    (FP, "o25", OD, "Not fixed: ending a token at sign out needs a per-member token version column, a schema change the owner must approve.", ""),
    (FP, "o26", OD, "Not built: job run history needs a new table, a shared job base and a new screen (about 1 to 2 days), so it waits on the owner.", ""),
    (FP, "o27", OD, "Not changed: documents are public by link on purpose, and signed links would change who can see what.", ""),
    (FP, "o30", NF, "Not fixed: the API half is done (JSON answers carry a strict policy), but the admin app still allows inline scripts and keeps the token in localStorage; nobody took the admin half.", ""),
    (FP, "o138", OD, "By design today (sign-in and public pages need it, with limits for visitors); the owner decides if it should be tighter.", ""),
    (FP, "o140", OD, "Not changed: the app already asks for confirmation and a server password check would break the build in store review, so a typed confirmation waits on the owner.", ""),
    (FP, "o142", SD, "The API no longer sends its own Server header; the IIS, ASP.NET and Plesk headers the test saw must be removed in IIS on the server.", ""),
    (FP, "o143", SD, "The API now sends Permissions-Policy and the admin template carries it, but the header on the site comes from the server's own web.config, which was not touched.", ""),
    # ---- round2-admin.md
    (R2D, "DEEP-DST-SAV-* DEEP-MNY-PHN-17 DEEP-MNY-PHN-18 DEEP-MNY-PHN-19 DEEP-MNY-PHN-20 DEEP-MNY-PHN-21 DEEP-MNY-PHN-22 DEEP-MTG-ATQ-10 DEEP-MTG-AQ2-01 DEEP-COM-LAN-12 DEEP-DST-XDA-09 DEEP-DST-DAV-16 o18 o20 o21 o23 o31 o33-64 o67 o68 o71-78 o82-86", F,
     "Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.", "weak where=resp"),
    (R2D, "o33 DEEP-DST-SAV-32", F, "Fixed in round 2: App maintenance went from 619 px to 390 px wide.", ""),
    (R2D, "o24 o70 o81", F, "Already fixed in the working copy: measured 390 px wide in round 2.", "over"),
    (R2D, "o45", NF, "Not confirmed: round 2 could not measure /disha-goals because the local build sends every role to its dashboard.", ""),
    (R2D, "DEEP-MNY-DWL-02", F, "Fixed: the district wallet page shows the 'Wallet is turned off' text instead of a blank card.", ""),
    (R2D, "DEEP-MTG-ENG-02 DEEP-MTG-EN2-02", F, "Fixed: the Anniversary years card reads the saved years.", "over"),
    (R2D, "DEEP-MEM-MBR-01", F, "The add-member form address is closed to club admins like the hidden button (round 2).", ""),
    (R2D, "DEEP-COM-STO-14", F, "Fixed: the API lets a club admin or editor withdraw an approved story and the Approved tab has a Remove story button.", "over"),
    (R2D, "DEEP-MNY-CDU-41", NF, "Not fixed and not reproduced: the screen asks with non-synced clubs on and the API gives the rows on the local copy, but the QA district is not in the copy.", ""),
    (R2D, "o89", SD, "Not code: the console error was a 502 answer from the test server, and the page loads clean locally.", ""),
    # ---- clubsite.md
    (CLB, "DEEP-COM-WCD-06", OD, "The empty Find us heading is fixed; showing the saved email and phone waits on the owner, because the site hides all contact fields by the 17 Nov decision.", ""),
    (CLB, "DEEP-COM-WLN-04", F, "Fixed for browsers and crawlers that run JavaScript: the site reads the saved search title and description; a crawler without JavaScript still needs a server change.", ""),
]

# Bugs no fixer named by case id or bug number. Key: a case id of the bug. Matched by route and the same fault.
HAND = {
    "DEEP-COM-MAS-36": (F, "Fixed with BUL-20: the same year fault was fixed in both mass email compose pages (the bug's own re-check says count and draft were right).", R1D),
    "DEEP-MEM-MBRT-04": (F, "Same pages as MBR-04 opened for club 1: plain server message (round 1) and input length limits (round 2 admin).", f"{R1A}, {R2D}"),
    "DEEP-MEM-PROT-01": (F, "Same pages as PRO-02 opened for club 1: plain server message (round 1) and input length limits (round 2 admin).", f"{R1A}, {R2D}"),
    "DEEP-MEM-BODT-02": (F, "Same pages as BOD-02 opened for club 1: plain server message (round 1) and input length limits (round 2 admin).", f"{R1A}, {R2D}"),
    "DEEP-MEM-SUBT-01": (F, "Same pages as SUB-01 opened for club 1: plain server message (round 1) and input length limits (round 2 admin).", f"{R1A}, {R2D}"),
    "DEEP-MEM-WEBT-01": (F, "Same pages as WEB-01 opened for club 1: plain server message (round 1) and input length limits (round 2 admin).", f"{R1A}, {R2D}"),
}


def main():
    bugs = json.loads((QA / "bugs.json").read_text(encoding="utf-8"))
    old = json.loads((FIX / "bugs-old-numbering.json").read_text(encoding="utf-8"))
    by_case = {c: b["id"] for b in bugs for c in b["cases"]}
    bug = {b["id"]: b for b in bugs}
    old_to_new = {}
    for o in old:
        ids = {by_case[c] for c in o["cases"] if c in by_case}
        assert len(ids) == 1, (o["id"], ids)  # every old bug maps to exactly one new bug
        old_to_new[int(o["id"][4:])] = ids.pop()

    def resolve(ref):
        m = re.fullmatch(r"o(\d+)(?:-(\d+))?", ref)
        if m:
            return {old_to_new[n] for n in range(int(m[1]), int(m[2] or m[1]) + 1)}
        m = re.fullmatch(r"AUTHZ:(\d+)-(\d+)", ref)
        if m:
            return {i for c, i in by_case.items()
                    if (a := re.match(r"AUTHZ-(\d+)", c)) and int(m[1]) <= int(a[1]) <= int(m[2])}
        if ref.endswith("*"):
            return {i for c, i in by_case.items() if c.startswith(ref[:-1])}
        return {by_case[ref]} if ref in by_case else set()

    claims = collections.defaultdict(list)  # bug id -> [(file, state, note, weak)]
    dropped = collections.defaultdict(list)
    for file, refs, state, note, flags in RULES:
        fl = flags.split()
        where = next((WHERE[x[6:]] for x in fl if x.startswith("where=")), None)
        for ref in refs.split():
            ids = resolve(ref)
            assert ids, f"rule ref matches no bug: {ref} ({file})"
            for i in ids:
                if where and not where(bug[i]):
                    continue
                if "over" in fl:
                    dropped[i] += [c for c in claims[i] if c[1] != state]
                    claims[i] = [c for c in claims[i] if c[1] == state]
                claims[i].append((file, state, note, "weak" in fl))

    out, how = {}, {}
    for b in bugs:
        i = b["id"]
        cl = claims.get(i, [])
        hand = next((HAND[c] for c in b["cases"] if c in HAND), None)
        if cl:
            state = min((c[1] for c in cl), key=CAUTION.index)
            same = [c for c in cl if c[1] == state]
            note = ([c for c in same if not c[3]] or same)[-1][2]
            for st in CAUTION:  # a bug matched to two states: the cautious one wins, the other is named
                oth = [c for c in cl if c[1] == st and st != state]
                if oth:
                    note = note.rstrip(".") + f"; {oth[-1][0]} says '{st}': {oth[-1][2]}"
            for st in {c[1] for c in dropped[i]}:
                d = [c for c in dropped[i] if c[1] == st][-1]
                note = note.rstrip(".") + f"; earlier listed as '{st}' in {d[0]}."
            src = ", ".join(dict.fromkeys(c[0] for c in cl))
            how[i] = "conflict" if len({c[1] for c in cl}) > 1 else ("superseded" if dropped[i] else "mechanical")
        elif hand:
            state, note, src = hand
            how[i] = "hand"
        else:
            state, note, src, how[i] = NF, DEFAULT_NOTE, "", "unmatched"
        out[i] = {"state": state, "note": note, "source": src}

    # self-checks
    assert len(out) == len(bugs) == 382, len(out)
    assert all(v["state"] in CAUTION and v["note"] and "—" not in v["note"] for v in out.values())
    assert all(any(c in by_case for c in [k]) for k in HAND), "HAND key is not a case of any bug"
    # every bug a fixer file names by exact id must have a rule (guards against a missed row)
    text = "\n".join((FIX / f).read_text(encoding="utf-8") for f in (R1A, R1D, MON, MOD, FP, R2D, CLB))
    named = {by_case[t] for t in re.findall(r"[A-Z]+(?:-[A-Z0-9]+)*-\d+", text) if t in by_case}
    missed = sorted(i for i in named if how[i] == "unmatched")
    assert not missed, f"named in a fixer file but no rule: {missed}"

    (FIX / "status.json").write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    sevs = ["Critical", "High", "Medium", "Low"]
    print("COUNTS (state x severity)")
    print(f"{'':16}" + "".join(f"{s:>9}" for s in sevs) + f"{'total':>8}")
    for st in [F, NB, OD, SD, NF]:
        row = [sum(1 for b in bugs if out[b['id']]['state'] == st and b['severity'] == s) for s in sevs]
        print(f"{st:16}" + "".join(f"{n:>9}" for n in row) + f"{sum(row):>8}")
    print(f"{'total':16}" + "".join(f"{sum(1 for b in bugs if b['severity'] == s):>9}" for s in sevs) + f"{len(bugs):>8}")
    hc = collections.Counter(how.values())
    print("\nMATCHING:", dict(hc))
    print("\nCRITICAL AND HIGH")
    for b in bugs:
        if b["severity"] in ("Critical", "High"):
            o = out[b["id"]]
            print(f"{b['id']} | {b['severity']} | {b['title'][:70]} | {o['state']} | {o['note']}")
    print("\nNOT FIXED")
    for b in bugs:
        o = out[b["id"]]
        if o["state"] == NF:
            print(f"{b['id']} | {b['severity']} | {b['title'][:70]} | {b['route'][:50]} | {o['note']}")
    print("\nCONFLICT / SUPERSEDED / HAND")
    for b in bugs:
        if how[b["id"]] in ("conflict", "superseded", "hand"):
            print(f"{b['id']} | {how[b['id']]} | {b['cases'][0]} | {out[b['id']]['state']}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
