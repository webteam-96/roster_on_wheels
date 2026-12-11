"""qa/competitor-features.md: every feature from the competitor research (19 Nov plan, 3 Dec ClubRunner plan),
checked against the code (API file + admin page present) and the QA results."""
import csv, collections, glob, os, re, json
# (feature, source, api keyword (file name part under row/api), admin path part, qa module, e2e script part)
I = [
 ("Printable directory, mailing labels, name badges, table tents", "Gap list 10", "Printable|MemberExport|Label", "print", "members", "print|label|member_export"),
 ("Member directory export (Excel + PDF)", "Area 1.1", "MemberExport", "members", "members", "member_export"),
 ("Attendance makeups, exemptions, leave of absence, rules per member type", "Gap list 5", "AttendanceRule|Makeup|AttendanceExtra", "attendance", "attendance", "attendance"),
 ("Attendance: close / reopen meeting, monthly report to district from recorded attendance", "Gap list 5", "Attendance", "attendance", "attendance", "attendance"),
 ("Email: resend to non-openers, open / click / bounce tracking", "Gap list 6", "MassEmail", "mass-emails", "mass-emails", "resend|bulletin"),
 ("Bulletin builder from stories, stories approval, non-member subscribers, sub-group send", "Gap list 6", "Bulletin|Stor", "bulletins", "bulletins", "bulletin|stor"),
 ("Email templates, attachments, signature", "Area 3", "EmailTemplate|MassEmailCompose", "email", "email-templates", "email_compose|template"),
 ("Invoices and statements (printable), member balances, QuickBooks export", "Gap list 7", "Invoice", "^accounts$|invoices", "accounts", "invoice"),
 ("Meal charges onto invoices", "Gap list 7", "Meal", "^accounts$|meal", "accounts", "meal|invoice"),
 ("Club accounts ledger", "Area 2", "ClubAccounts|Ledger", "^accounts$", "accounts", "ledger|accounts"),
 ("Ledger extras: payees, bank reconciliation, payment voucher PDF, aged balances", "Area 2", "Reconcil|Payee|Voucher", "^accounts$", "accounts", "ledger"),
 ("Grants lifecycle: budgets, approval, interim and final reports, documents", "Gap list 8", "Grant", "grants", "grants", "grant"),
 ("Grants extras: qualified clubs, monthly cash flow, editable email templates", "Gap list 8", "Grant", "grants", "grants", "grant"),
 ("Surveys and polls", "Gap list 9", "Survey", "surveys", "surveys", "survey"),
 ("Website donations with campaigns, tax receipt letters", "Gap list 13a", "Donation", "donation", "donations", "donation"),
 ("District speaker bureau with ratings", "Gap list 13b", "SpeakerBureau", "speaker-bureau", "speaker-bureau", "speaker_bureau"),
 ("Youth programs: RYLA, RLI, Youth Protection", "Gap list 12", "Youth", "youth", "youth-programs", "youth"),
 ("Ask members by email to update their profile (profile update requests)", "Area 1.3", "ProfileUpdate", "profile-update", "profile-updates", "profile"),
 ("Years of service and anniversaries report", "Area 1.4", "Anniversar", "anniversar", "anniversaries", "anniversar|profile"),
 ("Carry committees to next year, nested subcommittees, private committee documents", "Area 1.5", "Committee", "committees", "committees", "committee"),
 ("Contacts export and merge", "Area 1.6", "Contact", "contacts", "contacts", "contact"),
 ("Friends of the club (non-member type)", "Area 1.11", "Friend|Contact", "contacts", "contacts", "friend|contact"),
 ("Prospect tasks assigned to members, new-prospect notifications", "Area 1.7-8", "Prospect", "prospect", "prospective-members", "prospect"),
 ("One-click GDPR erase / anonymise, with second approval", "Area 1.9", "Privacy", "privacy", "privacy", "gdpr|privacy"),
 ("Officer progression auto-filled (PN to PE to P to IPP)", "Area 1.10", "OfficerProgression", "officer|leadership", "club-leadership", "officer"),
 ("Year-end rollover", "Area 1", "Rollover", "rollover|year-end", "year-end", "rollover"),
 ("Tags on members and contacts", "Area 1.12", "Tag", "member-lists|tags", "member-lists", "tag|smart"),
 ("Custom profile fields", "Area 1.13", "CustomField", "member-lists|custom-fields", "member-lists", "custom|tag"),
 ("Smart lists (saved filters reused in email and reports)", "Area 1.14", "SmartList", "member-lists|smart", "member-lists", "smart|tag"),
 ("Custom report builder, scheduled send", "Area 1.15", "ReportBuilder|CustomReport", "custom-reports|report-builder", "custom-reports", "report_builder|custom_report"),
 ("Member map and business directory", "Area 1.16", "MemberMap|BusinessDirectory", "member-map|business-directory", "member-map", "member_map|map"),
 ("Second sign-in step (MFA) and email code sign-in", "Area 4", "Mfa|MagicLink|AccountSecurity", "security|mfa", "account", "mfa|magic"),
 ("Club admin limit (max 3 per club)", "Owner 19 Nov", "ClubAdminLimit|ClubAdminMax", "", "", "club_admin_limit|admin_limit"),
 ("Cross-district access grants", "Area 5", "DistrictAccessGrant|CrossDistrict", "access-grants|cross-district", "", "cross_district|access_grant"),
 ("Website page builder, members-only pages and files", "Area 4", "WebsiteBuilder", "website", "club-website", "builder|members_only"),
 ("Website extras: SEO, social cards, QR, search, sitemap", "Area 4", "WebsiteExtra|Sitemap|WebsiteSeo", "website", "club-website", "website_extra|seo"),
 ("WordPress connector (API keys + plugin with shortcodes)", "Area 4", "Connector", "connector|wordpress", "", "wordpress|connector"),
 ("Service hours and engagement (members log hours with photo)", "Area 5", "ServiceHour", "service-hours", "service-hours", "service_hour"),
 ("Volunteer sign-up sheets with confirmation and follow-up emails", "Area 5", "Volunteer", "volunteers", "volunteers", "volunteer"),
 ("Mobile leader tools (leaders send reset link, etc.)", "Area 4", "LeaderTool|MobileLeader", "", "", "leader"),
 ("RI data tools: officer compare, transfer-in wizard", "Area 5", "RiTool|RiData", "ri-data|ri-tools", "ri-data", "ri_data|ri_tool"),
 ("Job board (jobs + B2B offers)", "Area 5", "JobBoard", "job-board", "job-board", "job"),
 ("Help centre", "Area 4", "Help", "help", "help", "help"),
 ("Meeting duty roster (speakers and duties)", "ClubRunner 3 Dec #1", "Speaker", "speakers", "speakers", "speaker"),
 ("Participation points with leaderboard", "ClubRunner 3 Dec #2", "ParticipationPoint", "participation-points", "participation-points", "points"),
 ("Age distribution report (Member insights)", "ClubRunner 3 Dec #3", "MemberInsight", "member-insights", "member-insights", "insight"),
 ("Member login activity report", "ClubRunner 3 Dec #4", "MemberInsight", "member-insights", "member-insights", "insight"),
 ("Event types, event templates, recurring events", "ClubRunner 3 Dec #5", "EventType|EventTemplate|UpcomingEvent", "upcoming-events", "upcoming-events", "event_type|recurr"),
 ("Image library", "ClubRunner 3 Dec #7", "MediaLibrary|WebsiteMedia|WebsiteBuilder", "website", "club-website", "media"),
 ("Real payments (Stripe Checkout + Connect)", "Gap list 1", "Stripe", "payments|stripe", "payments", "stripe"),
 ("Rotary.org sync on the server", "Gap list 2", "RiMemberImport|RotaryOrg|RiSync", "ri-data|rotary", "ri-data", "ri_"),
 ("Club website hosting on own address", "Gap list 3", "WebsiteDomain", "website", "club-website", "domain"),
 ("Event registration forms (Events + QR)", "Gap list 4", "EventRegistration|Events", "events", "events", "event"),
 ("SMS", "Gap list 11", "ZZZNONE", "ZZZNONE", "", "ZZZNONE"),
]
api = [os.path.basename(p) for p in glob.glob('row/api/**/*.cs', recursive=True) if '\\obj\\' not in p and '/obj/' not in p]
adm = [p.replace('\\', '/') for p in glob.glob('row/admin/src/app/**/page.tsx', recursive=True)]
e2e = [os.path.basename(p) for p in glob.glob('kb/tools/*e2e*') + glob.glob('kb/tools/*.py')]
st = collections.defaultdict(collections.Counter); sev = collections.defaultdict(collections.Counter)
for r in csv.DictReader(open('qa/results.csv', encoding='utf-8')):
    st[r['module']][r['status']] += 1
    if r['status'] == 'FAIL': sev[r['module']][r['severity']] += 1
# Menu state of every admin menu entry: (menu, path part, label, hidden by default)
nav = []
for menu, f in (("club", "row/admin/src/app/club-admin-dashboard/nav.ts"), ("district", "row/admin/src/app/district-admin-dashboard/nav.ts")):
    for line in open(f, encoding='utf-8'):
        m = re.search(r'to: `\$\{B\}/([^`]*)`, label: "([^"]+)"', line)
        if m:
            nav.append((menu, m.group(1), m.group(2), 'defaultOff: true' in line))
deep = collections.defaultdict(collections.Counter)
for r in csv.DictReader(open('qa/results.csv', encoding='utf-8')):
    if r['case_id'].startswith('DEEP-'):
        deep[r['module']][r['status']] += 1


def menu_state(pk):
    hits = [x for x in nav if pk and re.search(pk, x[1], re.I)]
    if not hits:
        return 'No menu entry of its own'
    on = sorted({x[0] for x in hits if not x[3]}); off = sorted({x[0] for x in hits if x[3]})
    if on and off:
        return f'On the {" and ".join(on)} menu; switched off on the {" and ".join(off)} menu'
    return f'On the {" and ".join(on)} menu' if on else f'Built, switched off on the {" and ".join(off)} menu'


rowsout = []; n = collections.Counter()
import sys; sys.path.insert(0, 'qa/tools')
from competitor_text import T
feats = []
for i, (f, src, ak, pk, mod, ek) in enumerate(I, 1):
    a = sum(bool(re.search(ak, x, re.I)) for x in api)
    built = a > 0 or f.startswith(('Printable', 'Member directory export', 'Years of service', 'Custom profile', 'Smart lists', 'Mobile leader'))
    ms = menu_state(pk) if built else 'Not built'
    if f == 'SMS':
        ms = 'Not built (owner decision 19 Oct: no SMS)'
    n['built' if built else 'not built'] += 1
    if built:
        n['off' if 'switched off' in ms and not ms.startswith('On') else 'on' if ms.startswith('On') else 'none'] += 1
    d = deep.get(mod, {}); c = st.get(mod, {}); s = sev.get(mod, {})
    dt = f'{d.get("PASS",0)} pass, {d.get("FAIL",0)} fail' if d else 'Not yet'
    labels = sorted({x[2] for x in nav if pk and re.search(pk, x[1], re.I)})
    what, benefit, where = T[i]
    who = 'ClubRunner' if src.startswith('ClubRunner') else 'ClubRunner and DACdb comparison (19 Nov research)'
    how = ('Super Admin > Settings > Menus: turn on ' + ', '.join(labels)) if 'switched off' in ms else ''
    feats.append({'n': i, 'name': f, 'source': src, 'foundIn': who, 'built': built, 'menu': ms, 'whatItDoes': what, 'benefit': benefit,
                  'where': where or (', '.join(labels) if labels else ''), 'howToShow': how, 'detailed': dt,
                  'tests': dict(c), 'module': mod})
    rowsout.append(f'| {i} | {f} | {src} | {"Yes" if built else "No"} | {ms} | {dt} | {c.get("FAIL",0)} |')
out = ['# ClubRunner and DACdb features in ROW', '',
       '## Why these do not show as modules', '',
       f'The research found {len(I)} features that ClubRunner or DACdb have. {n["built"]} of them are built in ROW. Many do not show on the club or district admin menu for two reasons:', '',
       '- On 9 Dec the club and district admin menus were cut back to the RIZones shape at the owner\'s request. 46 menu entries (28 club, 18 district) were taken off. Most ClubRunner and DACdb features sat behind those entries: Attendance, Speakers and Duties, Speaker Bureau, Volunteers, Service Hours, Youth Programs, Surveys, Contacts, Committees, Member Lists, Profile Updates, RI Data, Member Insights, Anniversaries, Participation Points, Member Map, Business Directory, Accounts, Report Builder, Job Board.',
       '- Several were built as an addition inside an existing screen (for example email tracking inside Mass Emails, makeups inside Attendance), so they never had a module name of their own.', '',
       'The pages still exist and open by their address. Super Admin > Settings > Menus has one switch per menu entry to put any of them back on the menu without a new build. That Menus screen is written but not yet deployed to the test site.', '',
       f'Of the {n["built"]} built features: {n["on"]} have an entry on a menu today, {n["off"]} are switched off on the menus, {n["none"]} have no menu entry of their own (they sit inside another screen or in the mobile app).', '',
       '## The list', '',
       'Sources: docs/superpowers/plans/2026-11-19-competitor-gaps.md and docs/plans/2026-12-03-clubrunner-gaps.md. "Detailed test" counts the full create / edit / delete checks for the module that holds the feature; "Failed checks" counts every failed check of that module, all test kinds.', '',
       '| # | Feature | Source | Built | Menu | Detailed test | Failed checks |', '|---|---|---|---|---|---|---|'] + rowsout
open('qa/competitor-features.md', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
json.dump({'intro': '\n'.join(out[2:11]), 'counts': dict(n), 'features': feats}, open('qa/competitor-features.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(n)
