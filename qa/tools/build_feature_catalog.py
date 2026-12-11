"""Builds qa/feature-catalog.json and qa/feature-catalog.md, then checks module coverage.
Run from the repo root: python qa/tools/build_feature_catalog.py
Competitor facts were read from the public URLs below on 2026-12-10."""
import json, os

REF = 'reference/RotaryIndia_Admin_API_Claude/'
CR = {k: 'https://site.clubrunner.ca/' + v for k, v in dict(
    feat='page/features', price='page/pricing', app='Page/mobile-app', lang='Page/clubrunner-multi-lingual',
    pay='Page/Payment-Processing', dist='Page/District', ri='page/ri-integration', dues='page/dues-and-billing',
    comm='Page/Communication', att='Page/attendance', rep='Page/reports-and-directories', web='page/website-designer',
    gr='Page/Grants', ms='Page/membership-success', ev='Page/cloud-events', vol='Page/volunteers',
    com='page/committees').items()}
M = 'https://www.memberminderpro.com/'
DA = dict(home=M, prod=M + 'products/', fin=M + 'product/finance/', app=M + 'product/ignite-mobile-app/',
          give=M + 'product/ez-giving/', eng=M + 'product/engagement/', web=M + 'product/ezwebsites/',
          wp=M + 'product/dacdbplus/', store='https://apps.apple.com/us/app/dacdb-mobile/id6471272612',
          grants='https://www.dacdb.com/Grants/Help/Grants_Module_District_Setup_November_2016_Instructions.pdf',
          basics='https://dacdb.com/Accounts/7630/Downloads/0/DaCdb%20-%20How%20To/Rotary%20DACdb%20The%20Basics%202024%20REV%201.pdf',
          broch='https://www.dacdb.com/Rotary/Accounts/6980/Downloads/4399/DacDb%20Brochure.pdf')
CR_HELP = 'https://www.clubrunnersupport.com/search?term=GDPR'
NV_CR = 'unverified: not described on the ClubRunner pages checked (' + CR['feat'] + ')'
NV_DA = 'unverified: not described on the DACdb pages checked (' + DA['prod'] + ')'
INT = 'unverified: internal platform tool, competitors do not publish an equivalent'

inv = json.load(open('qa/inventory.json', encoding='utf-8'))
page_of = {}
for p in inv['pages']:
    page_of.setdefault(p['module'], []).append(p['file'])


def ref_evidence(modules, ctl):
    out = []
    for c in ctl:
        path = REF + 'RotaryApi/Controllers/' + c + 'Controller.cs'
        if os.path.exists(path):
            out.append(path)
        else:
            print('WARN controller missing in reference:', c)
    for m in modules:
        for f in page_of.get(m, []):
            rf = REF + 'rotary-frontend/' + f.replace('row/admin/', '')
            if os.path.exists(rf):
                out.append(rf)
                break
        if len(out) >= 3:
            break
    return out


def row_evidence(modules):
    return [page_of[m][0] for m in modules if m in page_of][:2]


FEATURES = []


def F(id, name, area, modules, roles, what, benefit, origin, also, vcr, vda, status='live', ctl=(), ev=''):
    if origin == 'From RIZones':
        r = ref_evidence(modules, ctl)
        if not r:
            print('WARN no RIZones evidence for', id)
        evidence = '; '.join(r) + ((' | ' + ev) if ev else '')
    else:
        evidence = ev + ' | ROW code: ' + ', '.join(row_evidence(modules))
    FEATURES.append(dict(id=id, name=name, area=area, modules=modules, roles=roles, whatItDoes=what, benefit=benefit,
                         origin=origin, alsoIn=also, originEvidence=evidence, vsClubRunner=vcr, vsDACdb=vda,
                         status=status))


A, MEM, CA, AG, DAD, SA = 'anon', 'member', 'club_admin', 'ag', 'district_admin', 'super_admin'
RZ, C, D = 'RIZones', 'ClubRunner', 'DACdb'
HID = 'hidden by default'
GAPPLAN = 'Built for ROW from the 2026-11-19 gap plan (docs/superpowers/plans/2026-11-19-competitor-gaps.md). '

# ---------------- Sign-in and account
a = 'Sign-in and account'
F('sign-in', 'Sign in, forgot password and single sign-on', a, ['login', 'forgot-password', 'reset-password', 'sso'],
  [A, MEM, CA, AG, DAD, SA],
  'Everyone signs in with an email address and password. A forgotten password is reset through an emailed link, and the single sign-on page carries a signed-in user between ROW screens.',
  'One login for the web admin and the app, with self-service recovery so admins are not asked to reset passwords by hand.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner has password sign-in and adds magic link and biometric sign-in on its app (' + CR['app'] + ')',
  'same: DACdb uses one login for site and app (' + DA['store'] + ')', ctl=['Auth', 'WebSso'])
F('account-security', 'Account security: second sign-in step, email code sign-in, club password resets', a,
  ['security', 'exec-signin', 'password-resets'], [MEM, CA, DAD, SA],
  'A user can add a second sign-in step on the Account security page. Executives can sign in with a code sent by email. A club admin can send a password reset to a member of the club.',
  'Protects admin accounts that hold member data, and lets a club help a locked-out member without calling support.',
  'ROW-native', [],
  'unverified: ClubRunner lists biometric and magic link sign-in on its app page; a second sign-in step is not mentioned (' + CR['app'] + ')',
  'unverified: DACdb Ignite lists password help for leaders; a second sign-in step is not mentioned (' + DA['app'] + ')',
  ev='Built for ROW (row/ROW-CHANGES.md, section "Security and privacy"). Competitor match unverified.')

# ---------------- Members and directory
a = 'Members and directory'
F('member-directory', 'Directory and member records', a, ['members', 'membership', 'edit', 'new', 'edit-v2', 'new-v2'],
  [CA, AG, DAD, SA],
  'Club and district admins search the member directory, add a member, edit a profile and export the list. The same add and edit forms are used for clubs and districts by the Super Admin.',
  'One current member list per club that the district can also see, so nobody keeps a separate spreadsheet.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner has a secure member directory (' + CR['feat'] + ')',
  'same: DACdb has a member directory on web and app (' + DA['app'] + ')', ctl=['Members', 'DistrictDirectory'])
F('member-lists', 'Member lists: tags, custom fields and smart lists', a, ['member-lists'], [CA],
  'A club admin tags members, adds custom fields and saves filtered lists (for example joined between two dates) to reuse for emails and printing.',
  'Reach the right group of members without rebuilding the filter each time.',
  'Matches ClubRunner', [C],
  'same: ClubRunner keeps custom groups and auto-updated lists (' + CR['comm'] + ')', NV_DA, HID,
  ev='ClubRunner custom groups: ' + CR['comm'] + '. DACdb: unverified.')
F('member-insights', 'Member Insights: age bands and login activity', a, ['member-insights'], [CA],
  'A club admin sees the age spread of active members and when each member last signed in on the web or opened the app, with filters for "never" and "not in 90 days".',
  'Shows which members are not using the system and how the club is ageing, so the board can act.',
  'Matches ClubRunner', [C],
  'same: ClubRunner lists Age Distribution and login activity reports (' + CR['rep'] + ')', NV_DA, HID,
  ev='ClubRunner reports: ' + CR['rep'] + '. Earlier comparison: docs/plans/2026-12-03-clubrunner-gaps.md.')
F('contacts', 'Contacts (non-members)', a, ['contacts'], [CA, DAD],
  'Clubs and districts keep an address book of people who are not members, such as friends of the club, speakers and donors, and can merge duplicates.',
  'Guests, donors and partners can be emailed and tracked without adding them as members.',
  'Matches ClubRunner', [C],
  'same: ClubRunner has a Contacts module for non-member contacts (' + CR['feat'] + ')',
  'unverified: DACdb EZ Giving keeps a separate donor list for non-members (' + DA['give'] + '); a general contacts book was not confirmed',
  HID, ev='ClubRunner Contacts: ' + CR['feat'])
F('profile-updates', 'Profile update requests', a, ['profile-update', 'profile-updates'], [A, MEM, CA],
  'A member opens a link, corrects their own details and submits them. The club admin reviews each request and accepts or rejects it.',
  'Member data stays current without the secretary retyping it, and nothing changes without a check.',
  'Matches both', [C, D],
  'same: ClubRunner members edit their own profile in the app (' + CR['app'] + '); ROW adds a club review step',
  'same: DACdb members maintain their own record (' + DA['basics'] + '); ROW adds a club review step', HID,
  ev='ClubRunner: ' + CR['app'] + '. DACdb: ' + DA['basics'])
F('board-and-past-presidents', 'Board of Directors and Past Presidents', a, ['board-of-directors', 'past-presidents'],
  [CA],
  'A club admin records the board for each Rotary year and the list of past presidents.',
  'The club leadership history is kept in one place and feeds the app and the club website.',
  'From RIZones', [RZ, C],
  'same: ClubRunner shows current, past and future executives and directors (' + CR['app'] + ')', NV_DA,
  ctl=['BoardOfDirectors', 'PastPresidents'])
F('district-committee', 'District committee and leadership records', a,
  ['district-committee', 'club-leadership', 'district-governor', 'international-president'], [DAD, SA],
  'The district admin builds the district committee with positions and members. The Super Admin maintains club leadership, district governors and the international president.',
  'Everyone can see who holds which district post this year, and the lists feed the app and websites.',
  'From RIZones', [RZ, C],
  'same: ClubRunner districts keep executives and an organisation structure (' + CR['dist'] + ')', NV_DA,
  ctl=['DistrictGovernor', 'ClubLeadership', 'InternationalPresident'])
F('committees', 'Committees', a, ['committees'], [CA, DAD],
  'Clubs and districts create committees, add members with roles and share committee files.',
  'Committee membership and papers are kept with the member records.',
  'Matches both', [C, D],
  'same: ClubRunner has committees with chairs, documents and email; private documents need its paid Enhanced add-on (' + CR['com'] + ')',
  'same: DACdb committee chairs manage their committee and email it (' + DA['basics'] + ')', HID,
  ev='ClubRunner: ' + CR['com'] + '. DACdb: ' + DA['basics'])
F('sub-groups-and-weblinks', 'Sub-groups and web links', a, ['sub-groups', 'weblinks'], [CA, DAD],
  'Admins create named sub-groups of members and a list of useful web links shown to members.',
  'Messages can be aimed at a group, and members find key links in one place.',
  'From RIZones', [RZ, C],
  'same: ClubRunner supports custom groups (' + CR['comm'] + ') and app quick links (' + CR['app'] + ')', NV_DA,
  ctl=['SubGroups', 'Weblinks'])
F('member-map-business-directory', 'Member map and business directory', a, ['member-map', 'business-directory'],
  [CA, DAD],
  'Shows members on a map and lists member businesses by classification.',
  'Members find each other nearby and can give business to fellow members.',
  'ROW-native', [], NV_CR, NV_DA, HID,
  ev=GAPPLAN + 'Competitor match unverified: checked ' + CR['com'] + ' and ' + DA['app'])
F('greetings-anniversaries', 'Birthday and anniversary greetings', a, ['greetings', 'anniversaries'], [CA, DAD],
  'Admins set up greeting messages that are sent on birthdays and anniversaries, and see the upcoming dates.',
  'No member milestone is missed and nobody has to remember to send the message.',
  'From RIZones', [RZ, C],
  'unverified: ClubRunner lists a Birthdays and Anniversaries report (' + CR['rep'] + '); automatic greetings not confirmed',
  NV_DA, ctl=['Greetings'])
F('prospects', 'Rotary network and prospective members', a, ['rotary-network', 'prospective-member'], [A, CA, DAD],
  'A visitor sends an enquiry from the public form. The club tracks each prospect, records follow-ups and converts the person to a member.',
  'Leads are not lost between the website and the membership chair.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner Membership Success has a website lead form and a recruiting funnel (' + CR['ms'] + ')',
  'same: DACdb Ignite sends membership applications to prospects (' + DA['app'] + ')', ctl=['PotentialMembers'])
F('year-end-rollover', 'Year-end rollover', a, ['rollover'], [CA, DAD],
  'At the end of the Rotary year the admin previews the changes, confirms them and can undo the last rollover.',
  'Officers and year-based records move to the new year in one checked step.',
  'ROW-native', [], NV_CR, NV_DA,
  ev=GAPPLAN + 'Competitor match unverified: checked ' + CR['feat'] + ' and ' + DA['prod'])
F('privacy-gdpr', 'Privacy requests and data erasure', a, ['privacy'], [CA, DAD],
  'Admins handle privacy requests: export a member\'s data, preview an erasure and anonymise a former member, with an approval step.',
  'Lets a club answer a data request from a member in Europe or elsewhere without help from support.',
  'ROW-native', [],
  'unverified: nothing about privacy tools on the pages checked (' + CR['feat'] + '; ' + CR_HELP + ' returned no results)',
  NV_DA, ev='Built for ROW (row/ROW-CHANGES.md "Security and privacy"). Competitor match unverified.')

# ---------------- Meetings and attendance
a = 'Meetings and attendance'
F('attendance', 'Attendance with QR check-in', a, ['attendance', 'attendance-qr'], [CA, SA],
  'A club admin creates meetings and marks who attended, including make-ups, exemptions and leave. Members can check in by scanning a QR code with the app.',
  'Attendance percentages are worked out for the club and check-in at the door takes seconds.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner tracks meetings, make-ups, exemptions and leave (' + CR['att'] + '); it sells a barcode scanner as a paid add-on (' + CR['price'] + ')',
  'same: DACdb Engagement records attendance and make-ups (' + DA['eng'] + ')', HID,
  ctl=['Attendance', 'AttendanceQrSettings'])
F('speakers-duties', 'Speakers and meeting duties', a, ['speakers'], [CA],
  'A club admin schedules the speaker for each meeting and assigns meeting duties. Members see their duties in the app and get reminders.',
  'Members know when it is their turn and the programme is visible ahead of time.',
  'Matches ClubRunner', [C],
  'same: ClubRunner shows upcoming speakers and topics in its app (' + CR['app'] + '); the duty roster part is unverified',
  NV_DA, HID,
  ev='ClubRunner speakers: ' + CR['app'] + '. Duty roster: unverified, taken from docs/plans/2026-12-03-clubrunner-gaps.md.')
F('speaker-bureau', 'Speaker Bureau', a, ['speaker-bureau'], [CA, DAD],
  'A shared list of speakers with topics and ratings that clubs in the district can book.',
  'Programme chairs find a proven speaker without asking around.',
  'ROW-native', [], NV_CR, NV_DA, HID,
  ev=GAPPLAN + 'Competitor match unverified: checked ' + CR['com'] + ' (not mentioned).')
F('ocv', 'Governor\'s official club visit (OCV)', a, ['ocv-gov', 'ocv-live-documents'], [A, CA],
  'Before the governor\'s visit the club fills in each category, uploads documents and produces the visit report. A public link shows the live documents.',
  'The club arrives at the official visit with one complete, shareable file.',
  'From RIZones', [RZ], NV_CR, NV_DA, ctl=['OcvGov', 'PublicOcvLiveDocuments'])

# ---------------- Events
a = 'Events'
F('calendar-events', 'Club and district calendar', a, ['upcoming-events', 'district-events', 'event-masters', 'invite'],
  [A, CA, DAD, SA],
  'Admins add upcoming events with a type, save an event as a template and repeat it weekly or monthly. Invited guests answer through an RSVP link.',
  'Regular meetings are set up once and members see one calendar in the app.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner has an Event Planner and app calendar (' + CR['feat'] + ')',
  'same: DACdb has a calendar with RSVP and phone calendar sync (' + DA['app'] + ')',
  ctl=['UpcomingEvents', 'EventMasters'])
F('events-qr', 'Events and QR (registration, tickets, check-in)', a, ['events', 'e', 'register', 'badge'],
  [A, CA, DAD, SA],
  'Organisers build an event page and registration form, sell tickets with coupons, take payments, print badges and check people in at the gate by QR code. The public registers on the event page.',
  'A conference or fundraiser is run end to end in ROW, from sign-up to the door.',
  'Matches both', [C, D],
  'better: ClubRunner Cloud Events lists forms, tickets, add-ons and discount codes; QR check-in and badges are not mentioned (' + CR['ev'] + ')',
  'unverified: DACdb lists event registration and RSVP (' + DA['app'] + '); depth not compared',
  ev='ClubRunner: ' + CR['ev'] + '. DACdb: ' + DA['app'] + '. ROW build: row/ROW-CHANGES.md 2026-12-01 "Events + QR module".')
F('payment-links', 'Payment links and public pay pages', a, ['event-payment-links', 'payment-links', 'pay', 'report'],
  [A, CA, DAD, SA],
  'An admin creates a payment link for an event or a collection and shares it. The payer opens the pay page, pays and gets a thank-you page; the report page shows who paid.',
  'Money for an event is collected with one link and reconciled without a spreadsheet.',
  'From RIZones', [RZ, C],
  'same: ClubRunner takes event payments online through the club\'s own merchant account (' + CR['pay'] + ')',
  'unverified: DACdb EZ Giving has public donation links and QR codes (' + DA['give'] + ')',
  ctl=['EventPaymentLinks', 'PublicEventPayment'])

# ---------------- Projects and service
a = 'Projects and service'
F('service-projects', 'Service projects and public image', a,
  ['projects', 'project', 'service-projects-and-public-image', 'avenue', 'club-service', 'community-service',
   'international-service', 'vocational-service', 'new-generation-service', 'public-image-initiative'],
  [A, CA, AG, DAD],
  'Clubs record each project under its avenue of service with photos, beneficiaries and cost. The district and AG review them, and a public page shows a shared project.',
  'The club\'s service record is complete for awards, reports and publicity.',
  'From RIZones', [RZ, D], NV_CR,
  'unverified: DACdb Engagement lets clubs create service projects (' + DA['eng'] + '); depth not compared',
  ctl=['Projects', 'PublicProject', 'ProjectApproval'])
F('volunteers', 'Volunteer sign-up sheets', a, ['volunteers', 'volunteer'], [A, CA],
  'A club admin creates a sign-up sheet with shifts. Members and the public pick a slot through a link.',
  'Shifts fill themselves and the organiser sees gaps at a glance.',
  'Matches ClubRunner', [C],
  'same: ClubRunner has sign-up lists; public sign-up needs its paid Enhanced Volunteers add-on (' + CR['vol'] + ')',
  NV_DA, HID, ev='ClubRunner: ' + CR['vol'])
F('service-hours', 'Service hours', a, ['service-hours'], [CA, DAD],
  'Members log hours of service, the club approves them and the district sees totals.',
  'The club can state its volunteer hours with numbers behind them.',
  'Matches DACdb', [D],
  'unverified: hours tracking is not mentioned on ClubRunner\'s volunteers page (' + CR['vol'] + ')',
  'same: DACdb Engagement tracks service hours and members log their own in the app (' + DA['eng'] + ')', HID,
  ev='DACdb: ' + DA['eng'] + ' and ' + DA['app'])
F('youth-programs', 'Youth programs', a, ['youth-programs'], [CA, DAD],
  'Clubs and districts record youth programme participants and youth protection details.',
  'Youth activity and its safeguarding records are kept together.',
  'ROW-native', [], NV_CR, NV_DA, HID,
  ev=GAPPLAN + 'Competitor match unverified: checked ' + CR['feat'] + ' and ' + DA['prod'])
F('grants', 'Grants', a, ['grants'], [CA, DAD],
  'A club applies for a district grant with a budget, the district signs it off, and the club files interim and final reports with documents.',
  'The grant file is complete and auditable from application to closure.',
  'Matches both', [C, D],
  'unverified: ClubRunner Grants also has bank reconciliation and the Foundation\'s District Grant Plan and Report, and costs 995 to 1,495 USD a year (' + CR['gr'] + ')',
  'same: DACdb has a premium Grants module with budget, signatures and status emails (' + DA['grants'] + ')',
  ev='ClubRunner: ' + CR['gr'] + '. DACdb: ' + DA['grants'])
F('job-board', 'Job board', a, ['job-board'], [DAD],
  'The district reviews and publishes job posts shared by members.',
  'Members help each other find work or staff inside the Rotary network.',
  'ROW-native', [], NV_CR, NV_DA, HID,
  ev=GAPPLAN + 'Competitor match unverified: checked ' + CR['com'] + ' (not mentioned).')

# ---------------- Foundation and giving
a = 'Foundation and giving'
F('foundation', 'The Rotary Foundation giving and designations', a,
  ['foundation', 'trf', 'foundation-goal', 'foundation-designations'], [CA, AG, DAD],
  'Clubs record Foundation contributions and recognition levels, districts set Foundation goals and AGs see their clubs\' giving.',
  'Giving against goal is visible at club, AG and district level.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner shows the member\'s Foundation contribution report and Paul Harris levels (' + CR['app'] + ')',
  'same: DACdb Ignite shows personal giving levels (' + DA['app'] + ')',
  ctl=['TrfContributions', 'ClubFoundationGoals'])
F('donations', 'Donation campaigns and receipt letters', a, ['donations', 'donate'], [A, CA, DAD],
  'A club or district opens a campaign with a goal and suggested amounts, shares the public page or QR code, and issues a receipt letter to each donor.',
  'The public can give to a named cause and the donor gets a proper receipt.',
  'Matches both', [RZ, C, D],
  'same: ClubRunner collects donations and campaigns on the club website (' + CR['pay'] + ')',
  'same: DACdb EZ Giving has giving pages, QR codes and tax letters (' + DA['give'] + ')',
  ev='ClubRunner: ' + CR['pay'] + '. DACdb: ' + DA['give'] + '. RIZones had a simpler donate page (' + REF + 'RotaryApi/Controllers/PublicDonateController.cs).')

# ---------------- Goals, awards and reporting
a = 'Goals, awards and club reporting'
F('goal-setting', 'Goal setting, targets and district-set goals', a,
  ['goal-setting', 'goal-overviews', 'district-set-goals', 'targets', 'membership-goal', 'goal-imports', 'disha-goals'],
  [CA, AG, DAD, SA],
  'The district sets goals for its clubs, clubs enter their own goals and progress, and AGs and the district follow targets club by club. The Super Admin can import goal data.',
  'Every club knows its targets for the year and the district sees progress without chasing.',
  'From RIZones', [RZ], NV_CR, NV_DA, HID, ctl=['GoalSetting', 'GoalFlow', 'DishaAwards'])
F('rotary-org-goals', 'Rotary.org goals', a, ['goal-setting-rotary'], [DAD],
  'Shows the goals held on Rotary.org for the district\'s clubs next to ROW.',
  'Saves the district from opening Rotary Club Central club by club.',
  'From RIZones', [RZ], NV_CR, NV_DA, HID, ctl=['GoalSettingRotary', 'GoalRotarySync'])
F('rcc', 'RCC and RCC goals', a, ['rcc', 'rcc-goals'], [CA, DAD],
  'Clubs list their Rotary Community Corps and enter RCC goals; the district reviews them per club.',
  'RCC activity is planned and reported like club activity.',
  'From RIZones', [RZ], NV_CR, NV_DA, ctl=['RccGoals', 'RccGoalsReport'])
F('citation-awards', 'Citation and awards scoring', a, ['citation'], [CA, DAD],
  'The district defines the citation categories and points. Clubs see their score and what is still missing.',
  'Award results come from recorded work and are open for clubs to check.',
  'From RIZones', [RZ],
  'unverified: awards are not described on ClubRunner\'s district page (' + CR['dist'] + ')', NV_DA,
  ctl=['CitationMatrix', 'DistrictAwardsConfig'])
F('e-governance', 'E-Governance: monthly club reports to the district', a,
  ['e-governance', 'egovernance', 'club-monthly-report', 'club-report', 'district-report'], [CA, AG, DAD],
  'Each month the club submits its report. The AG and district see which clubs have reported and open each report.',
  'The district has a full picture every month without collecting files by email.',
  'From RIZones', [RZ],
  'unverified: ClubRunner sends month-end attendance to the district (' + CR['att'] + '); a full monthly club report was not found',
  NV_DA, ctl=['ClubMonthlyReport', 'ClubReport', 'DistrictReport'])
F('report-builder', 'Report Builder', a, ['custom-reports'], [CA, DAD],
  'An admin picks a data source and columns, saves the report and can have it sent on a schedule.',
  'Answers one-off questions without asking for a new report to be built.',
  'Matches ClubRunner', [C],
  'same: ClubRunner lets users design their own reports and export them (' + CR['rep'] + ')', NV_DA, HID,
  ev='ClubRunner: ' + CR['rep'])
F('planning-mode', 'Planning for the incoming year', a, ['planning'], [MEM, CA, DAD],
  'Incoming leaders accept an invitation and prepare next year\'s officers and events before the year starts.',
  'The new team starts on day one with its plan already in the system.',
  'ROW-native', [], NV_CR, NV_DA,
  ev='Built for ROW (row/ROW-CHANGES.md 2026-10-23 part 2, "planning mode"). Competitor match unverified.')

# ---------------- Dashboards
a = 'Dashboards and engagement'
F('dashboards', 'Club and district dashboards', a,
  ['club-admin-dashboard', 'district-admin-dashboard', 'dashboard', 'overview'], [CA, DAD, SA],
  'The first screen after sign-in shows members, projects, giving, dues and reporting status as cards and charts.',
  'Leaders see the state of the club or district in one look.',
  'From RIZones', [RZ, C],
  'same: ClubRunner lists Club and District Dashboards (' + CR['rep'] + ')', NV_DA,
  ctl=['ClubAdminDashboard', 'DistrictAdminDashboard'])
F('ag-dashboard', 'Assistant Governor dashboard', a,
  ['ag-dashboard', 'ag', 'district', 'ag-reports', 'excellence', 'youth'], [AG, DAD],
  'The district assigns clubs to each AG. The AG sees those clubs\' members, projects, giving, reports and targets.',
  'An AG can coach clubs from facts and spot the one falling behind.',
  'From RIZones', [RZ, C],
  'same: ClubRunner gives AGs access to their clubs\' data and growth reports (' + CR['dist'] + ')', NV_DA,
  ctl=['AgDashboard', 'AgReports'])
F('engagement-spotlights', 'Engagement spotlight cards', a, ['engagement'], [CA, DAD],
  'ROW drafts spotlight cards for membership milestones, new Paul Harris Fellows and targets reached. The admin approves and downloads them.',
  'Recognition goes out on time with a ready-made card.',
  'ROW-native', [], NV_CR,
  'unverified: DACdb sells an Engagement module for service hours and attendance (' + DA['eng'] + '), which is a different thing',
  HID, ev='Built for ROW. Competitor match unverified: checked ' + DA['eng'] + ' and ' + CR['feat'])
F('escalation-compliance', 'Escalation alerts and meeting compliance', a, ['escalation', 'meeting-compliance'], [DAD],
  'The district sets rules, such as a late monthly report, and ROW alerts the AG and then the governor after set delays. A compliance page lists clubs against the meeting rule.',
  'Problems reach the right person without anyone having to watch a list.',
  'ROW-native', [], NV_CR, NV_DA, HID,
  ev='Built for ROW (row/ROW-CHANGES.md 2026-10-23 part 2, "escalation"). Competitor match unverified.')
F('participation-points', 'Participation Points', a, ['participation-points'], [CA],
  'Points per Rotary year are worked out from meetings attended, duties, volunteer sign-ups and service hours, with weights the club sets and manual awards. Members see their points and rank in the app.',
  'Gives the club a fair, automatic way to recognise active members.',
  'Matches ClubRunner', [C],
  'same: ClubRunner lists a Participation Points report (' + CR['rep'] + ')', NV_DA, HID,
  ev='ClubRunner: ' + CR['rep'] + '. Earlier comparison: docs/plans/2026-12-03-clubrunner-gaps.md.')

# ---------------- Communication
a = 'Communication'
F('announcements', 'Announcements and in-app notices', a, ['announcements', 'communication', 'login-announcement'],
  [CA, DAD, SA],
  'Admins post an announcement to members, who get it in the app and by email. The Super Admin can show a notice on the login screen.',
  'Important news reaches every member on the phone they carry. ROW sends in-app and email only.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner sends push broadcasts from club admins (' + CR['app'] + ')',
  'same: DACdb Ignite has broadcast messages (' + DA['app'] + ')', ctl=['Announcements', 'LoginAnnouncement'])
F('mass-email', 'Mass email, templates and email log', a,
  ['mass-emails', 'quick-links', 'email-log', 'comms-settings', 'unsubscribe'], [A, CA, DAD, SA],
  'Admins write an email from a template, choose recipients, schedule it and follow opens, clicks and bounces in the log. Recipients can unsubscribe. The district has the same tools under Quick Links.',
  'Club email goes out from one place with a record of who received it.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner has email templates, scheduling and open, click and bounce stats (' + CR['comm'] + ')',
  'same: DACdb has PMail for members and committees (' + DA['basics'] + ')', ctl=['ClubMassEmails', 'EmailLog'])
F('newsletters-bulletins', 'Newsletters, bulletins and stories', a, ['newsletters', 'bulletins', 'stories'], [CA, DAD],
  'Members submit stories, the club approves them and builds a bulletin or newsletter that is emailed and archived.',
  'The weekly bulletin is assembled from content already in ROW.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner builds bulletins from stories with templates and an archive (' + CR['comm'] + ')',
  'unverified: DACdb is described as having EZ Stories (' + DA['basics'] + '); a bulletin builder was not confirmed',
  ctl=['Newsletters'])
F('documents', 'Documents', a, ['documents'], [CA, DAD],
  'Admins upload documents into folders and choose who can see them.',
  'Minutes, bylaws and forms are found in one place.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner hosts documents with public or members-only access (' + CR['web'] + ')',
  'same: DACdb has Files (' + DA['basics'] + ')', ctl=['Documents'])
F('surveys', 'Surveys and polls', a, ['surveys'], [CA, DAD],
  'Clubs and districts send a survey or poll to members and see the results.',
  'The board hears from members without paper forms.',
  'ROW-native', [], NV_CR, NV_DA, HID,
  ev=GAPPLAN + 'Competitor match unverified: checked ' + CR['com'] + ' (not mentioned).')
F('chat-moderation', 'Chat moderation', a, ['chat-moderation'], [CA, DAD],
  'Admins review reported messages from the member chat in the app and remove them.',
  'Keeps member chat safe without switching chat off.',
  'Matches both', [C, D],
  'unverified: ClubRunner\'s app has chat and discussions (' + CR['app'] + '); moderation tools not described',
  'unverified: DACdb Ignite has one-to-one chat (' + DA['app'] + '); moderation tools not described', HID,
  ev='ClubRunner chat: ' + CR['app'] + '. DACdb chat: ' + DA['app'])
F('email-credits-wallet', 'Wallet and email credits', a,
  ['wallet', 'email-credits', 'club-email-credits', 'district-email-credits', 'credit-management'], [CA, DAD, SA],
  'A club or district buys email credits into its wallet. The Super Admin grants credits and sees balances.',
  'Large mailings are paid for by the club that sends them.',
  'From RIZones', [RZ, C],
  'unverified: ClubRunner lists Email Credits on its pricing page without prices (' + CR['price'] + ')', NV_DA, HID,
  ctl=['Wallet', 'CreditManagement'])
F('help-centre', 'Help centre', a, ['help-centre'], [SA],
  'The Super Admin writes help articles that admins read inside ROW.',
  'Answers are next to the screen they describe.',
  'ROW-native', [],
  'unverified: ClubRunner runs a separate support site (https://www.clubrunnersupport.com)',
  'unverified: DACdb has a support tab (' + DA['basics'] + ')',
  ev=GAPPLAN)

# ---------------- Dues and payments
a = 'Dues and payments'
F('membership-dues', 'Club dues from members', a, ['membership-dues', 'dues-approval', 'payments-and-dues'],
  [A, CA, SA],
  'The club sets the dues for the year, bills its members and records payments. An approver confirms a dues plan through an approval link.',
  'The treasurer sees who has paid and who has not.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner Dues and Billing bills members and tracks balances (' + CR['dues'] + ')',
  'same: DACdb Finance sends batch member invoices (' + DA['fin'] + ')',
  ctl=['MembershipDues', 'PublicDuesApproval', 'PublicMembershipDues'])
F('district-dues', 'District dues from clubs', a, ['club-dues', 'club-dues-approval'], [A, CA, DAD, SA],
  'The district bills each club for district dues, the club pays and the district tracks what is outstanding.',
  'District dues are collected and reconciled without a separate ledger.',
  'From RIZones', [RZ],
  'unverified: district billing of clubs is not mentioned on ClubRunner\'s dues page (' + CR['dues'] + ')', NV_DA,
  ctl=['ClubDues', 'PublicClubDuesApproval', 'PublicClubDues'])
F('invoices-accounts', 'Invoices, statements and club accounts', a, ['invoices', 'accounts'], [CA],
  'The treasurer raises invoices for dues and other items, prints statements, exports to QuickBooks and keeps the club ledger with vouchers.',
  'Club books and member balances live next to the member list.',
  'Matches both', [C, D],
  'same: ClubRunner has invoices, statements, balances and QuickBooks integration (' + CR['dues'] + ')',
  'unverified: DACdb Finance is a full double-entry system with budget variance reports (' + DA['fin'] + '); ROW ledger depth not compared',
  HID, ev='ClubRunner: ' + CR['dues'] + '. DACdb: ' + DA['fin'])
F('online-payments', 'Online payments and payout accounts (Stripe)', a, ['payment-accounts', 'payments'], [CA, DAD],
  'A club or district connects its own payout account. Payers pay by card and see the price and card fee before paying. Built and tested in a Stripe sandbox; live keys are still to come.',
  'Money goes to the club\'s own account, and the fee is clear to the payer.',
  'Matches both', [C, D],
  'unverified: ClubRunner needs the club to bring its own merchant account and gateway (' + CR['pay'] + '); fees not published',
  'unverified: DACdb takes card and ACH bank payments (' + DA['fin'] + '); bank payments not confirmed in ROW',
  HID,
  ev='ClubRunner: ' + CR['pay'] + '. DACdb: ' + DA['fin'] + '. ROW build: row/ROW-CHANGES.md 2026-12-03 "Stripe payments". RIZones used India-only gateways.')
F('legacy-india-payments', 'Legacy India payment screens (Cashfree KYC, Razorpay Route)', a,
  ['cashfree-kyc', 'razorpay-route-accounts'], [SA],
  'Super Admin screens carried over for two India-only payment providers. ROW does not use them; payments run on Stripe.',
  'None for ROW users. Listed so the pages are accounted for.',
  'From RIZones', [RZ], 'not offered', 'not offered', 'removed/legacy', ctl=['CashfreeKyc', 'RazorpayRouteAccounts'])
F('subscriptions', 'Subscriptions and plans', a,
  ['subscription', 'subscriptions', 'club-subscription', 'district-subscription'], [CA, DAD, SA],
  'A club or district sees its plan, trial and renewal date and buys or renews. The Super Admin manages every subscription.',
  'Clubs buy and renew by themselves, and access follows the subscription.',
  'ROW-native', [],
  'unverified: ClubRunner sells Lite, Standard and Admin plans by quote with a 199 USD setup fee (' + CR['price'] + '); self-service purchase not described',
  'unverified: DACdb prices by organisation size on request (' + DA['fin'] + ')',
  ev='Built for ROW (row/ROW-CHANGES.md 2026-11-16 "District and Club subscriptions").')

# ---------------- Websites
a = 'Websites'
F('club-website', 'Club website', a,
  ['my-club-website', 'website', 'website-purchase', 'website-data', 'club-websites', 'themes',
   'website-data-modules'], [CA, DAD, SA],
  'A club buys a website, picks a theme and edits its pages, banners, gallery and media. Member and event data fill in from ROW. The Super Admin manages sites and themes.',
  'The club has a current public site with no second system to update.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner has a drag and drop Website Designer with members-only pages (' + CR['web'] + ')',
  'same: DACdb EZ Websites are template sites fed from the database (' + DA['web'] + ')',
  ctl=['ClubWebsites', 'ClubWebsiteTheme', 'WebsiteBilling', 'WebsiteDataModules'])
F('district-website', 'District website', a, ['my-district-website', 'district-websites', 'district-themes'],
  [DAD, SA],
  'The district edits its own site and chooses one of the designed themes. Clubs, leaders and events come from ROW data.',
  'The district site stays current because it reads the same data as the admin.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner District Version includes a district website (' + CR['dist'] + ')',
  'same: DACdb EZ Websites are priced for clubs or districts (' + DA['web'] + ')',
  ctl=['DistrictWebsites', 'DistrictThemes'])

# ---------------- Rotary International
a = 'Rotary International data'
F('rotary-org-sync', 'Rotary.org sync and RI data tools', a, ['rotary-org', 'project-sync', 'ri-data', 'ri-codes'],
  [CA, SA],
  'ROW reads club and member data from Rotary.org. The Super Admin runs and reviews syncs, and a club admin compares its ROW list with the Rotary.org list and chooses what to fix.',
  'Member lists match Rotary International without typing them twice.',
  'From RIZones', [RZ, C, D],
  'unverified: ClubRunner advertises two-way sync with field-level compare (' + CR['ri'] + '); whether ROW writes back to Rotary.org was not confirmed',
  'unverified: DACdb is described as integrated with My Rotary (' + DA['basics'] + ')',
  ctl=['RotaryOrgSync', 'RotaryOrgManualSync', 'RotaryOrgProjectSync', 'ClubRotaryOrgCredentials'])

# ---------------- Platform administration
a = 'Platform administration (Super Admin)'
F('clubs-districts', 'Clubs and districts', a, ['clubs', 'districts'], [CA, AG, DAD, SA],
  'The Super Admin adds districts and clubs. District admins and AGs open their clubs from the club list.',
  'The district and club structure is set up once and everything else hangs from it.',
  'From RIZones', [RZ, C],
  'same: ClubRunner District Version manages all clubs in a district (' + CR['dist'] + ')', NV_DA,
  ctl=['Clubs', 'Districts'])
F('master-data', 'Setup and master data', a,
  ['settings', 'rotary-years', 'area-of-focus', 'currency', 'funding', 'designations', 'project-categorization'],
  [SA],
  'The Super Admin maintains the lists the product depends on: Rotary years, areas of focus, currencies, funding types and designations.',
  'Dropdowns are the same for every club, so reports add up.',
  'From RIZones', [RZ], INT, INT, ctl=['RotaryYears', 'AreaOfFocus', 'Funding'])
F('module-switches', 'Modules per club and district', a,
  ['admin', 'modules', 'module-master', 'module-categories', 'club-modules', 'district-modules'], [SA],
  'The Super Admin defines modules and switches them on or off for a club or a district.',
  'Each club sees only what it has chosen to use.',
  'From RIZones', [RZ], INT, INT, ctl=['Modules', 'DistrictModules'])
F('tenants-editions-menus', 'Tenants, editions, feature switches and menus', a,
  ['tenants', 'editions', 'features', 'menus'], [SA],
  'The Super Admin opens, suspends and closes tenants, defines editions, turns platform features on or off and switches each side menu entry for clubs and districts.',
  'New features can be released to one customer at a time, and menus stay short.',
  'ROW-native', [], INT, INT,
  ev='Built for ROW (row/ROW-CHANGES.md 2026-10-21 "Tenant lifecycle and editions"; 2026-12-10 "Super Admin > Menus").')
F('roles-and-access', 'Admin rights and access rules', a,
  ['year-wise-admin-rights', 'super-admin-role-config', 'club-admin-limit', 'cross-district-access'], [SA],
  'The Super Admin sets who is admin for which Rotary year, limits how many admins a club can have and grants access across districts.',
  'Outgoing officers lose access on time and nobody sees another district by mistake.',
  'From RIZones', [RZ, D], NV_CR,
  'unverified: DACdb uses numbered security levels (' + DA['basics'] + ')', ctl=['YearRuleSettings', 'SuperAdmin'],
  ev='The club admin limit and cross-district access are ROW additions.')
F('languages', 'Eight languages', a, ['translations'], [SA],
  'The web admin and the app are shown in English, French, German, Italian, Japanese, Korean, Portuguese and Spanish. The Super Admin reviews and corrects translations.',
  'Clubs outside English-speaking countries can use ROW in their own language.',
  'Matches ClubRunner', [C],
  'same: ClubRunner lists Chinese, Croatian, Dutch, English, French, Italian, Portuguese, Romanian, Russian, Spanish and Swedish (' + CR['lang'] + ') at 15 USD a month per extra language (' + CR['price'] + '); ROW has German, Japanese and Korean, which that list does not',
  'better: the DACdb Mobile store listing shows English only (' + DA['store'] + ')',
  ev='ClubRunner: ' + CR['lang'] + '. ROW build: row/ROW-CHANGES.md 2026-11-12 "Eight languages only".')
F('global-search', 'Global search and member search', a, ['global-search', 'global-member-search'], [SA],
  'The Super Admin searches every club, district and member from one box.',
  'Support finds the right record in seconds.',
  'From RIZones', [RZ], INT, INT, ctl=['GlobalSearch', 'GlobalMemberSearch'])
F('app-admin', 'App maintenance, versions and push logs', a,
  ['app-maintenance', 'mobile-version', 'mobile-login-check', 'push-logs'], [SA],
  'The Super Admin puts the app in maintenance mode, sets the minimum app version, checks whether a member can sign in to the app and reads the push notification log.',
  'App problems are diagnosed without a developer.',
  'From RIZones', [RZ], INT, INT, ctl=['MobileVersion', 'MobileLoginCheck', 'PushLogs', 'RouteMaintenance'])
F('audit-and-login-logs', 'Audit log and login logs', a, ['audit-log', 'login-logs'], [SA],
  'The Super Admin sees who signed in and who changed what.',
  'There is a trail when something has to be explained.',
  'From RIZones', [RZ],
  'unverified: ClubRunner mentions an audit log only for its Grants module (' + CR['gr'] + ')', NV_DA)
F('platform-reports', 'Platform and district performance reports', a,
  ['reports', 'daily-stats-report', 'district-performance-report'], [AG, SA],
  'The Super Admin runs cross-district reports, a daily statistics email and a district performance report. AGs have a reports list for their clubs.',
  'Platform use and district health are measured the same way every day.',
  'From RIZones', [RZ], INT, INT, ctl=['Reports', 'DailyStatsReport', 'DistrictPerformanceReport'])
F('booth-signups', 'Booth sign-ups', a, ['booth', 'booth-signups'], [A, SA],
  'A visitor at a ROW stand fills in a short form with district and plan of interest. The Super Admin sees the list.',
  'Sales leads from events are captured in the product.',
  'ROW-native', [], INT, INT, ev='Built for ROW.')
F('internal-design-preview', 'Internal design preview page', a, ['astryx-preview'], [SA],
  'A signed-in page that shows the admin interface components. It is for the build team.',
  'None for customers. Listed so the page is accounted for.',
  'ROW-native', [], 'not offered', 'not offered', HID, ev='Internal page, not in any menu.')

# ---------------- Public site and legal
a = 'Public site and legal'
F('public-site', 'ROW public website', a,
  ['home', 'about-us', 'contact-us', 'download', 'tutorial', 'websites', 'international-national', 'our-leaders',
   'regional-leaders', 'district-governors', 'committee', 'past-events'], [A, SA],
  'The public pages introduce ROW, list leaders and past events, link to the app download and tutorials, and take contact messages. The Super Admin edits About us, Contact us and Tutorials.',
  'Visitors and new members learn what ROW is and how to get the app.',
  'From RIZones', [RZ], INT, INT)
F('legal-pages', 'Legal pages', a,
  ['privacy-policy', 'terms-and-conditions', 'refunds-and-cancellations', 'cookies', 'data-processing-agreement'],
  [A],
  'Privacy Policy, Terms, Refunds and Cancellations, Cookies and the Data Processing Agreement are public pages linked from the footer.',
  'Clubs and members can read the terms they are agreeing to before they sign up or pay.',
  'From RIZones', [RZ, C, D],
  'same: ClubRunner links a Privacy Policy and Terms in its footer (' + CR['feat'] + ')',
  'same: DACdb links a Privacy Policy and Terms of Use in its footer (' + DA['home'] + ')',
  ev='Cookies and the Data Processing Agreement are ROW additions.')

GAPS = [
    dict(feature='Two-way Rotary.org sync with field-by-field compare', whoHasIt=[C],
         whatItDoes='Changes made in the product go to Rotary International and changes made at Rotary come back, with a screen to push or pull single fields.',
         benefit='The club never updates the same member in two systems.', source=CR['ri'], priority='High',
         why='Rotary data sync is the first thing a Rotary club asks a vendor. ROW reads from Rotary.org and has a compare screen (RI Data); writing back was not confirmed in this pass and should be checked before it is claimed. DACdb is described as integrated with My Rotary (' + DA['basics'] + ').'),
    dict(feature='Bank (ACH) payments', whoHasIt=[D],
         whatItDoes='Members pay dues and donations from a bank account as well as by card.',
         benefit='Lower fees on large dues payments in the United States.', source=DA['fin'], priority='Medium',
         why='No bank payment method was found in the ROW API code. Stripe can offer it, so this is mainly configuration once live keys exist.'),
    dict(feature='Budget and variance reporting in club accounts', whoHasIt=[D],
         whatItDoes='Double-entry books with a chart of accounts, income and expense statements and budget variance reports.',
         benefit='A treasurer can drop a separate accounting package.', source=DA['fin'], priority='Medium',
         why='ROW has a club ledger with vouchers and a QuickBooks export. Whether it reports budget against actual was not confirmed.'),
    dict(feature='District Grant Plan and Report for the Foundation, and grant bank reconciliation', whoHasIt=[C],
         whatItDoes='The grants module produces the district plan and report that The Rotary Foundation asks for, and reconciles grant spending with the bank.',
         benefit='District grant chairs file the Foundation paperwork from the same data.', source=CR['gr'],
         priority='Medium',
         why='ROW grants cover application, budget, sign-off, reports and documents. These two outputs were not found in the ROW inventory.'),
    dict(feature='Domain name registration and management', whoHasIt=[C, D],
         whatItDoes='The vendor registers and renews the club\'s domain and manages DNS and the certificate.',
         benefit='A club gets its own web address without technical work.', source=CR['price'], priority='Medium',
         why='A domain service for ROW club sites is an open owner decision. DACdb source: ' + DA['home']),
    dict(feature='More interface languages (Chinese, Croatian, Dutch, Romanian, Russian, Swedish)', whoHasIt=[C],
         whatItDoes='The product is offered in these languages in addition to the ones ROW has.',
         benefit='Opens districts in those countries.', source=CR['lang'], priority='Low',
         why='The owner fixed ROW at eight languages on 2026-11-12. Add a language only when a district asks.'),
    dict(feature='Standard membership reports: Rule of 85, gender distribution, years of service', whoHasIt=[C],
         whatItDoes='Ready-made reports for attendance exemption by age and service, gender mix and length of service.',
         benefit='Common board questions are answered with one click.', source=CR['rep'], priority='Low',
         why='ROW has age bands and a report builder. These named reports were not found as ready-made items.'),
    dict(feature='Virtual terminal and card reader for payments taken in person', whoHasIt=[C],
         whatItDoes='An admin keys in or swipes a card to take a payment on the spot.',
         benefit='Cash-free collection at a meeting.', source=CR['pay'], priority='Low',
         why='ROW takes payments through online pay pages only.'),
    dict(feature='Text messages (SMS) to members', whoHasIt=[D],
         whatItDoes='Personalised text messages sent from the member database.',
         benefit='Reaches members who do not open email.',
         source=DA['broch'] + ' (unverified: the page returned 404 when fetched; seen in a search result summary only)',
         priority='Low',
         why='ROW is in-app and email only by owner decision of 2026-10-19. Listed for completeness, not as a recommendation.'),
    dict(feature='Managed WordPress hosting', whoHasIt=[D],
         whatItDoes='The vendor hosts a full WordPress site for large clubs, linked to the member database by a plugin.',
         benefit='Large clubs keep a custom website and still show live data.', source=DA['wp'], priority='Low',
         why='ROW has its own club and district sites and a WordPress connector. Hosting WordPress is outside the product.'),
    dict(feature='Cross-club contact network in the app', whoHasIt=[D],
         whatItDoes='A member builds a contact list of Rotarians outside their own club (DACdb Digits).',
         benefit='Networking beyond the club.', source=DA['app'], priority='Low',
         why='ROW shows the club and district directory; a personal cross-district contact list was not found.'),
    dict(feature='Zone-level edition', whoHasIt=[C],
         whatItDoes='The product is also sold to Rotary zones.',
         benefit='Zone leaders see all their districts.', source=CR['pay'], priority='Low',
         why='ROW removed its zonal dashboard by owner decision of 2026-10-23.'),
]

DIFFS = [
    dict(feature='District governance in one flow: goals, citation scoring, monthly club reports and the governor\'s visit',
         claim='ROW gives a district its goal setting, award scoring, monthly club reporting and official club visit file in one system, so the governor sees every club against the same yardstick.',
         evidence='Modules goal-setting, district-set-goals, citation, club-monthly-report, egovernance, ocv-gov (row/admin/src/app/districts/[id]/citation, row/admin/src/app/clubs/[id]/ocv-gov).',
         competitorCheck='ClubRunner district page describes AG access, grants and a district website; goal tracking and awards are not described (' + CR['dist'] + '). DACdb product pages list finance, engagement, giving, websites and the app, and none of these (' + DA['prod'] + '). Absence on public pages is not proof they lack it.'),
    dict(feature='QR check-in for meetings in the standard app',
         claim='Members check in to a meeting by scanning a QR code with the ROW app.',
         evidence='Modules attendance and attendance-qr (row/admin/src/app/clubs/[id]/attendance; Super Admin attendance QR settings).',
         competitorCheck='ClubRunner attendance page does not mention QR and its price list has a paid Barcode Scanner Module with an optional 300 USD scanner (' + CR['att'] + ', ' + CR['price'] + '). DACdb app listing says updating make-ups from the phone needs an Engagement subscription (' + DA['store'] + ').'),
    dict(feature='Events with QR gate check-in, badges, exhibitors and coupons',
         claim='ROW runs an event from the registration form to the door: tickets, coupons, badges and QR check-in at the gate.',
         evidence='Module events: row/admin/src/app/events/[eventId]/gate, badges, coupons, exhibitors, registrations.',
         competitorCheck='ClubRunner Cloud Events lists forms, tickets, add-ons and discount codes; QR check-in, badges and exhibitors are not mentioned (' + CR['ev'] + '). DACdb lists RSVP and event registration only (' + DA['app'] + ').'),
    dict(feature='Payouts to the club\'s own account with the card fee shown before payment',
         claim='With ROW each club is paid into its own connected account, and the payer sees the price and the card fee before paying.',
         evidence='Modules payment-accounts, pay (row/ROW-CHANGES.md 2026-12-03 "Stripe payments" and "payer pays the card fee"). Tested in a Stripe sandbox; not live yet, so do not publish this until live keys are in.',
         competitorCheck='ClubRunner asks the club to bring its own merchant account and gateway and publishes no fees (' + CR['pay'] + '). DACdb says "minimal fees" without figures (' + DA['give'] + ').'),
    dict(feature='Eight languages on web and app, including German, Japanese and Korean',
         claim='ROW works in eight languages on the web and in the app: English, French, German, Italian, Japanese, Korean, Portuguese and Spanish.',
         evidence='Module translations (row/admin/src/app/settings/translations); row/ROW-CHANGES.md 2026-11-12.',
         competitorCheck='ClubRunner\'s language list has no German, Japanese or Korean and charges 15 USD a month per extra language (' + CR['lang'] + ', ' + CR['price'] + '). DACdb Mobile is listed in English only (' + DA['store'] + ').'),
    dict(feature='Privacy requests: export, erase preview and anonymise with approval',
         claim='ROW lets a club answer a member\'s data request itself: export the data, preview what an erasure removes, and anonymise a former member after approval.',
         evidence='Module privacy (row/admin/src/app/club-admin-dashboard/privacy, district-admin-dashboard/privacy).',
         competitorCheck='Unverified. No privacy tooling is described on ' + CR['feat'] + ' or ' + DA['prod'] + '; a search of the ClubRunner help centre returned nothing (' + CR_HELP + '). Do not claim competitors lack it.'),
    dict(feature='Escalation alerts and engagement spotlight cards',
         claim='ROW tells the Assistant Governor, and then the Governor, when a club falls behind, and drafts recognition cards when a member or club reaches a milestone.',
         evidence='Modules escalation, meeting-compliance, engagement (row/admin/src/app/district-admin-dashboard/escalation, club-admin-dashboard/engagement).',
         competitorCheck='Not described on ' + CR['dist'] + ' or ' + DA['eng'] + '. Unverified beyond those pages.'),
    dict(feature='Planning mode and year-end rollover with undo',
         claim='Incoming officers prepare next year inside ROW before 1 July, and the year-end rollover can be previewed and undone.',
         evidence='Modules planning, rollover (row/admin/src/app/planning, club-admin-dashboard/rollover).',
         competitorCheck='Not described on ' + CR['feat'] + ' or ' + DA['prod'] + '. Unverified beyond those pages.'),
    dict(feature='Self-service subscriptions',
         claim='A club or district can see its plan, buy and renew inside ROW.',
         evidence='Modules subscription, subscriptions (row/admin/src/app/club-admin-dashboard/subscription). ROW prices are not set yet.',
         competitorCheck='ClubRunner shows "Please call" for monthly prices plus a 199 USD setup fee (' + CR['price'] + '). DACdb prices on request by size (' + DA['fin'] + ').'),
]

# ---------------- coverage and text checks
mods = [m['name'] for m in inv['modules']]
seen = {}
for f in FEATURES:
    for m in f['modules']:
        seen.setdefault(m, []).append(f['id'])
missing = [m for m in mods if m not in seen]
twice = {m: v for m, v in seen.items() if len(v) > 1}
unknown = [m for m in seen if m not in mods]
blob = json.dumps(dict(features=FEATURES, gaps=GAPS, differentiators=DIFFS), ensure_ascii=False)
bad = [w for w in ('—', '–', 'WhatsApp') if w in blob]
nonascii = sorted({ch for ch in blob if ord(ch) > 127})
ids = [f['id'] for f in FEATURES]
ORIGINS = {'From RIZones', 'Matches ClubRunner', 'Matches DACdb', 'Matches both', 'ROW-native'}
STATUSES = {'live', 'hidden by default', 'module off on test', 'removed/legacy'}
print('features', len(FEATURES), '| gaps', len(GAPS), '| differentiators', len(DIFFS), '| modules in inventory', len(mods))
print('not covered:', missing or 'none')
print('covered twice:', twice or 'none')
print('unknown module keys:', unknown or 'none')
print('duplicate ids:', sorted({i for i in ids if ids.count(i) > 1}) or 'none')
print('bad origin/status:', [f['id'] for f in FEATURES if f['origin'] not in ORIGINS or f['status'] not in STATUSES] or 'none')
print('banned text:', bad or 'none', '| non-ascii chars:', nonascii or 'none')

NOTE = ('origin = where the feature came from. From RIZones = the same controller or page exists in reference/. '
        'Matches ClubRunner / DACdb / both = built for ROW and the competitor shows it on a public page. '
        'ROW-native = built for ROW with no confirmed competitor match. alsoIn = who else has something comparable. '
        'Competitor statements come only from the public URLs quoted, read on 2026-12-10; "unverified" means the '
        'page checked did not settle it. Status comes from the menu defaults in inventory.json, not from the test site.')
json.dump(dict(generated='2026-12-10', note=NOTE, features=FEATURES, gaps=GAPS, differentiators=DIFFS),
          open('qa/feature-catalog.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)


def cell(s):
    return str(s).replace('|', '/').replace('\n', ' ')


L = ['# ROW feature origin and benefit catalog', '',
     'Generated 2026-12-10 by `qa/tools/build_feature_catalog.py` from `qa/inventory.json` (211 module keys, each in exactly one feature).',
     '',
     '- **Origin**: From RIZones (same controller or page exists in `reference/`), Matches ClubRunner / DACdb / both (built for ROW, the competitor shows it on a public page), ROW-native (built for ROW, no competitor match confirmed).',
     '- **Competitor columns** use only public pages read on 2026-12-10. "unverified" means the page checked did not settle it. DACdb is sold by Member Minder Pro; dacdb.com redirects to memberminderpro.com.',
     '- **Status**: "hidden by default" means the menu entry or feature switch is off until a Super Admin turns it on. It comes from the menu defaults in the code, not from the test site.',
     '- ROW sends in-app and email messages only.', '',
     'Totals: %d features, %d gaps, %d differentiators.' % (len(FEATURES), len(GAPS), len(DIFFS)), '']
areas = []
for f in FEATURES:
    if f['area'] not in areas:
        areas.append(f['area'])
for a in areas:
    L += ['## ' + a, '',
          '| Feature | Roles | What it does | Benefit | Origin (also in) | vs ClubRunner | vs DACdb | Status | Module keys | Origin evidence |',
          '|---|---|---|---|---|---|---|---|---|---|']
    for f in FEATURES:
        if f['area'] != a:
            continue
        o = f['origin'] + (' (' + ', '.join(f['alsoIn']) + ')' if f['alsoIn'] else '')
        L.append('| ' + ' | '.join(cell(x) for x in (
            f['name'], ', '.join(f['roles']), f['whatItDoes'], f['benefit'], o, f['vsClubRunner'], f['vsDACdb'],
            f['status'], ', '.join(f['modules']), f['originEvidence'])) + ' |')
    L.append('')
L += ['## Gap list (competitors have it; ROW does not, or it is not confirmed)', '',
      '| Feature | Who has it | What it does | Benefit | Priority | Why | Source |', '|---|---|---|---|---|---|---|']
for g in GAPS:
    L.append('| ' + ' | '.join(cell(x) for x in (
        g['feature'], ', '.join(g['whoHasIt']), g['whatItDoes'], g['benefit'], g['priority'], g['why'],
        g['source'])) + ' |')
L += ['', '## Differentiators', '', '| Feature | Claim | Evidence in ROW | Competitor check |', '|---|---|---|---|']
for d in DIFFS:
    L.append('| ' + ' | '.join(cell(x) for x in (d['feature'], d['claim'], d['evidence'], d['competitorCheck'])) + ' |')
open('qa/feature-catalog.md', 'w', encoding='utf-8').write('\n'.join(L) + '\n')
