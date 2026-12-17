// The plain-language guide of /document: what each part of ROW is, why it is there and how to use it, written for a
// reader who knows neither Rotary nor software. Menu paths are not written here: `pages` holds routes, and guide.ts
// reads the names from the real menus. guide.test.ts fails when a menu page has no topic.
// **Bold** in a step is the name on the screen.

export type Role = "super" | "district" | "ag" | "club" | "member";

export type GuideTopic = {
  id: string;
  title: string;
  /** One or two sentences: what it is. */
  what: string;
  /** The problem it solves. */
  why: string;
  /** A short everyday case. */
  example?: string;
  /** Who does what, in order. */
  how: { who: Role; steps: string[] }[];
  /** What happens, box by box, when a picture says it faster. */
  flow?: string[];
  know?: string[];
  /** Menu pages this topic explains. */
  pages?: Partial<Record<Exclude<Role, "member">, string[]>>;
  related?: string[];
  /** Other words people search for. */
  also?: string;
  /** The same subject in the technical Flows section: "file.md#anchor". */
  tech?: string;
};

export type GuideGroup = { id: string; title: string; about: string; topics: GuideTopic[] };

const C = "/club-admin-dashboard";
const D = "/district-admin-dashboard";

export const GUIDE: GuideGroup[] = [
  {
    id: "basics", title: "First steps", about: "Getting in, finding your way and knowing who sees what.",
    topics: [
      {
        id: "sign-in", title: "Signing in and passwords",
        what: "Everyone has one account: an email address and a password. Admins use it on the web, members use it in the app.",
        why: "ROW holds people's phone numbers, addresses and payments. The account decides who may see them.",
        how: [
          { who: "club", steps: ["Open the sign-in page and enter your email and password.", "If the password was sent to you by email, ROW asks you to choose your own.", "You land on the dashboard that fits your role."] },
          { who: "member", steps: ["Install the app and sign in with the same email the club has for you.", "Forgot the password? Press **Forgot Password?** and open the link in the email."] },
        ],
        know: ["You can add a second step, a code from an authenticator app, on the Account security page. Keep the recovery codes somewhere safe.", "The reset page always shows the same message, even for an unknown email. This stops strangers from testing who has an account.", "A member without an admin role cannot open the web admin. That is normal."],
        related: ["who-sees-what", "member-app"], also: "login log in password reset two step code otp locked out", tech: "auth-account.md#login",
      },
      {
        id: "who-sees-what", title: "Who sees what",
        what: "Each person has a role. The role decides which pages they see and whose records they can open.",
        why: "A club's records belong to the club. Nobody should read or change another club's data by accident.",
        how: [
          { who: "district", steps: ["Open the Directory and find the person.", "Open **More actions** on their row.", "Make them an admin, or remove the role.", "Choose the Rotary years they may work on."] },
          { who: "super", steps: ["Set how many admins a club may have.", "Switch the year rule on or off for the platform, one district or one club.", "Add another Super Admin. ROW asks for a code sent by email before it does."] },
        ],
        know: ["A club admin sees only their own club.", "A district admin sees their own district and its clubs.", "An Assistant Governor sees only the clubs given to them.", "One person can hold several roles, such as club admin and Assistant Governor."],
        pages: { super: ["/settings/club-admin-limit", "/settings/year-wise-admin-rights", "/settings/super-admin-role-config"] },
        related: ["directory", "assistant-governors", "switches"], also: "roles permissions rights access admin", tech: "privacy-security.md#year-wise-admin-rights",
      },
      {
        id: "dashboards", title: "The dashboard",
        what: "The first page after you sign in. It shows members, projects, giving and reports as numbers and charts.",
        why: "A leader should see in one minute what is going well and what needs attention.",
        how: [
          { who: "club", steps: ["Open **Overview**.", "Choose the Rotary year at the top.", "Open a card to go to the page behind the number."] },
          { who: "district", steps: ["Open **Overview** to see the whole district.", "Use the club list to find the clubs that are behind.", "Open a club to see its own figures."] },
        ],
        know: ["A number looks wrong? Check the Rotary year first. Most figures belong to one year."],
        pages: { club: [`${C}/dashboard/overview`], district: [`${D}/overview`] },
        related: ["monthly-report", "assistant-governors"], also: "home overview charts", tech: "egovernance-dashboards.md#dashboard",
      },
      {
        id: "member-app", title: "The member app",
        what: "The phone app for members. They find each other, see the calendar, read announcements and answer surveys there.",
        why: "Members rarely sit at a computer for club matters. The app brings the club to the phone they carry.",
        flow: ["An admin adds something on the web", "ROW sends a notice", "The member opens it in the app"],
        how: [
          { who: "member", steps: ["Sign in and allow notifications.", "Open the directory to call or email another member.", "Open the calendar to see what is coming up.", "Open your profile to correct your details."] },
          { who: "super", steps: ["A member cannot sign in? Enter their email in **Sign-in Check**. It tells you the reason.", "Planned work on the server? Turn on **Maintenance** so people see a message and not an error.", "A serious fix in a new version? Mark it as required in **App version**.", "News for everybody? Write a **Login announcement**."] },
        ],
        know: ["The app and the web show the same records. Nothing has to be entered twice.", "If a page is switched off for the club, it is also missing in the app.", "Members do not pay inside the app at present. They pay from the link in the email."],
        pages: { super: ["/settings/app-maintenance", "/settings/mobile-login-check", "/settings/push-logs", "/settings/mobile-version", "/settings/login-announcement"] },
        related: ["sign-in", "announcements", "directory"], also: "mobile phone push notification android iphone version",
      },
    ],
  },
  {
    id: "people", title: "People", about: "Members, officers, committees and everyone else the club knows.",
    topics: [
      {
        id: "directory", title: "Member directory",
        what: "The list of everyone in the club or district, with contact details, photo and role.",
        why: "There is one list. When a phone number changes, it changes for the club, the district and the app at the same time.",
        example: "A new member joins on Monday. The secretary adds them once. That evening they can sign in to the app and the district already counts them.",
        how: [{ who: "club", steps: ["Open **Directory** and press **Add member**.", "Search for the person first. They may already be in ROW from another club.", "Fill in the details and save. ROW sends a welcome email.", "To change something later, open the member and edit."] }],
        know: ["Never add the same person twice. Two records split their history.", "When somebody leaves, end the membership. Do not delete the person. The club keeps its history."],
        pages: { club: [`${C}/membership`], district: [`${D}/membership`], super: ["/settings/global-member-search"] },
        related: ["profile-updates", "member-lists", "rotary-org"], also: "members add member roster edit remove transfer spouse family", tech: "members.md#membership",
      },
      {
        id: "member-lists", title: "Member lists, tags and insights",
        what: "Tags are labels you put on members. A smart list is a saved question, such as members who joined in the last two years. Member Insights shows who uses ROW and who has never signed in.",
        why: "You often need the same group of people again. A saved list finds them without searching again.",
        example: "Tag eight members as Golf. Next time, one email goes to those eight people.",
        how: [{ who: "club", steps: ["Open **Member Lists** and add a tag.", "Put the tag on the members.", "Or build a smart list with filters, look at the result and save it.", "Send an email to the list from the same page."] }],
        know: ["A smart list updates itself. A new member who fits appears in it.", "Districts make fixed groups in Quick Links, under **Sub Groups**."],
        pages: { club: [`${C}/member-lists`, `${C}/member-insights`] },
        related: ["directory", "mass-email"], also: "groups segments filter sub groups custom fields login activity age", tech: "members.md#member-lists",
      },
      {
        id: "contacts", title: "Contacts",
        what: "An address book for people who are not members: guests, speakers, donors, friends of the club and possible new members.",
        why: "These people matter to the club, but they are not members and must not be counted as members.",
        how: [{ who: "club", steps: ["Open **Contacts** and add a person, or import a spreadsheet.", "Choose the type, such as friend or guest.", "Put people in groups if you write to them often.", "Press **Find duplicates** now and then to join double entries."] }],
        know: ["Friends of the club are contacts with the type Friend."],
        pages: { club: [`${C}/contacts`], district: [`${D}/contacts`] },
        related: ["mass-email", "directory"], also: "friends guests prospects donors address book", tech: "members.md#contacts",
      },
      {
        id: "profile-updates", title: "Asking members to check their details",
        what: "ROW emails each member a personal link. They check their own details and save. No password is needed.",
        why: "The member knows their own details best, and the secretary does not have to call everybody.",
        flow: ["The club sends the link", "The member corrects the details", "The directory is up to date"],
        how: [{ who: "club", steps: ["Open **Profile Updates**.", "Choose members, or choose everybody with missing details.", "Send the request.", "Look at the status to see who has answered."] }],
        know: ["The link belongs to one person. It should not be forwarded.", "The main mobile number and the sign-in email cannot be changed through the link."],
        pages: { club: [`${C}/profile-updates`] }, related: ["directory"], also: "missing details incomplete profile correct data", tech: "members.md#profile-updates",
      },
      {
        id: "officers", title: "Board of directors and past presidents",
        what: "The people who lead the club in each Rotary year, in order, and the list of those who led it before.",
        why: "Officers change every 1 July. ROW keeps each year separate, so the history stays correct.",
        how: [{ who: "club", steps: ["Open **Board of Directors** and choose the Rotary year.", "Add each officer: the member and the post.", "Put them in the right order.", "Keep **Past Presidents** complete with year, name and photo."] }],
        know: ["An officer's post does not make them an admin. Give the admin role in the Directory."],
        pages: { club: [`${C}/board-of-directors`, `${C}/past-presidents`], super: ["/settings/club-leadership", "/settings/district-governor", "/settings/international-president"] },
        related: ["who-sees-what", "year-end"], also: "president secretary treasurer governor bod leadership", tech: "members.md#board-of-directors",
      },
      {
        id: "committees", title: "Committees",
        what: "Groups of members with a task, such as membership or public image. Each has its members, private files and its own email.",
        why: "The committee's work stays together, and the next chair can find it.",
        how: [
          { who: "club", steps: ["Open **Committees** and choose one.", "Add the members and their roles.", "Upload the papers the committee needs.", "Write to all its members from the same page."] },
          { who: "district", steps: ["Open **District Committee** and choose the year.", "Create a group, and sub-groups if needed.", "Add the members to each group."] },
        ],
        know: ["Committee files are private to the committee and the admins. Papers for everybody belong in Documents."],
        pages: { club: [`${C}/committees`], district: [`${D}/district-committee`] },
        related: ["announcements", "officers"], also: "district team groups sub-groups files", tech: "members.md#committees",
      },
      {
        id: "assistant-governors", title: "Assistant Governors",
        what: "An Assistant Governor, or AG, helps a small group of clubs for the district. In ROW the AG gets a dashboard with only those clubs.",
        why: "A governor cannot follow every club closely. Each AG watches a few and spots trouble early.",
        flow: ["The district gives an AG some clubs", "The AG sees only those clubs", "The AG helps the club that is behind"],
        how: [
          { who: "district", steps: ["Open **Assistant Governors** and choose the year.", "Press **Add AG** and find the member.", "Tick the clubs they look after and save. ROW tells them by email."] },
          { who: "ag", steps: ["Open **My Clubs** to see your clubs.", "Open a club to see members, projects, giving and reports.", "Download a report under **Reports** before a visit."] },
        ],
        know: ["The AG's pages are for reading. The club enters its own data."],
        pages: { district: [`${D}/ag`], ag: ["/ag-dashboard/clubs"] },
        related: ["monthly-report", "targets", "reports"], also: "ag area governor my clubs", tech: "members.md#ag",
      },
      {
        id: "clubs-districts", title: "Zones, districts and clubs",
        what: "The structure everything else hangs on. A zone holds districts, a district holds clubs, a club holds members.",
        why: "ROW needs to know where each club belongs. Only then can a district see its own clubs and nothing else.",
        how: [
          { who: "super", steps: ["Create the zone if it is new, then the district, then its clubs.", "Enter the Rotary club number exactly. The link with Rotary.org depends on it.", "Use **Global Search** to jump to any club or district."] },
          { who: "district", steps: ["Open **Clubs** to see every club in the district.", "Open a club to see its members and reports."] },
        ],
        know: ["Check twice before you delete. Members, projects and payments belong to the club."],
        pages: { district: [`${D}/clubs`], super: ["/clubs", "/districts", "/admin", "/settings/global-search"] },
        related: ["who-sees-what", "tenants", "rotary-org"], also: "zone structure add club add district", tech: "platform-setup.md#clubs",
      },
      {
        id: "rotary-org", title: "Comparing with Rotary.org",
        what: "Rotary International keeps its own list of clubs and members. ROW puts the two lists side by side and shows what is different.",
        why: "If the lists differ, the club may be billed for the wrong number of members, or a new member may be missing.",
        how: [
          { who: "club", steps: ["Open **RI Data**.", "Read the differences.", "Choose the people to bring into ROW and confirm."] },
          { who: "super", steps: ["Open **Club Sync** or **Member Sync** and choose the district or club.", "Compare, then accept the changes you agree with.", "Use **Duplicates** when one person appears twice."] },
        ],
        know: ["Look before you accept. The newer information can be on either side.", "RI means Rotary International."],
        pages: { club: [`${C}/ri-data`], super: ["/settings/rotary-org", "/settings/rotary-org/clubs", "/settings/rotary-org/members", "/settings/rotary-org/duplicates", "/settings/project-sync"] },
        related: ["directory", "goals"], also: "ri data sync rotary international import duplicates showcase", tech: "platform-setup.md#rotary-org",
      },
      {
        id: "privacy", title: "Privacy requests",
        what: "A person can ask for a copy of their data or ask the club to erase it. This page handles both.",
        why: "Many countries give people this right by law. The club must be able to answer, and to show that it did.",
        how: [
          { who: "club", steps: ["Open **Privacy** and find the person.", "For a copy, create the export.", "For an erasure, end the membership first. A club can erase only people who have left.", "Read the preview. It shows what will be removed. Then confirm."] },
          { who: "district", steps: ["Open **Privacy Requests** and find the person.", "Look at the preview and ask for the erasure.", "A second district admin reads it and approves."] },
        ],
        know: ["An erasure cannot be undone. When a club admin does it, it happens at once, so read the preview twice.", "Payment records can stay without the person's name, because accounts must still add up."],
        pages: { club: [`${C}/privacy`], district: [`${D}/privacy`] },
        related: ["directory"], also: "gdpr erase delete my data export former members", tech: "privacy-security.md#privacy",
      },
    ],
  },
  {
    id: "meetings", title: "Meetings and events", about: "Regular meetings, the calendar and large events with registration.",
    topics: [
      {
        id: "calendar", title: "Calendar events",
        what: "An entry in the club or district calendar: a title, date, place and who it is for. Members see it in the app.",
        why: "Members need one place that tells them what is on, and a reminder before it starts.",
        flow: ["You add the event", "ROW tells the members", "ROW reminds them before the day"],
        how: [{ who: "club", steps: ["Open **Communication** and choose the events tab.", "Add the event with date, time and place.", "Choose who should see it.", "Add a reminder and save."] }],
        know: ["Use this for a meeting or a get-together. Use the Events page when people must register or need a badge.", "A weekly meeting can repeat every week, so you enter it once."],
        related: ["events", "attendance", "announcements"], also: "upcoming events meeting reminder rsvp repeat recurring", tech: "meetings-attendance.md#upcoming-events",
      },
      {
        id: "events", title: "Events with registration",
        what: "Everything for a larger event: its own web page, a registration form, badges with a QR code and check-in at the door.",
        why: "With paper lists you find out at the door who is coming. Here you know the number every day.",
        example: "A district conference: people register on the event page, get a badge by email and show its QR code at the entrance.",
        flow: ["The organiser builds the event", "Guests register on its web page", "Each guest gets a badge", "The badge is scanned at the door"],
        how: [{ who: "district", steps: ["Open **Events** and press **New event**.", "Fill in the name, date, place, contact and logo.", "Build the registration form: choose the questions people answer.", "Build the landing page: picture, speakers, programme and packages.", "Ask to go live. A Super Admin approves it.", "Copy the event page link and share it."] }],
        know: ["The setup list on the event shows what is still missing.", "The form has its own page. Visitors reach it with the Register button.", "Online payment for registrations is not open yet. A form with a price stops before payment."],
        pages: { club: [`${C}/events`], district: [`${D}/events`], super: ["/events/manage"] },
        related: ["calendar", "online-payments"], also: "qr badge ticket landing page conference registration scanner gate check-in", tech: "events.md#events",
      },
      {
        id: "attendance", title: "Attendance",
        what: "A record of who came to each meeting. ROW works out the percentage for the club and for each member.",
        why: "Falling attendance is often the first sign that a member may leave. You can call them in time.",
        flow: ["The member opens the QR code in the app", "The club admin scans it", "The member is marked present"],
        how: [
          { who: "club", steps: ["Open **Attendance** and add the meeting.", "Tick who was present, or scan the members' QR codes with the app.", "Add guests and visiting Rotarians.", "Record leave and make-ups."] },
          { who: "district", steps: ["Open **Meeting Compliance** and set how many meetings a club must hold in a month.", "Read which clubs met the rule."] },
        ],
        know: ["A make-up is a visit to another club's meeting that counts in place of a missed one.", "The QR code keeps changing, so a photo of it does not work.", "A meeting counts for the district only once its attendance is marked."],
        pages: { club: [`${C}/attendance`], district: [`${D}/meeting-compliance`], super: ["/settings/attendance-qr"] },
        related: ["calendar", "speakers", "engagement"], also: "present absent qr makeup leave percentage meeting register", tech: "meetings-attendance.md#attendance",
      },
      {
        id: "speakers", title: "Speakers and meeting duties",
        what: "A plan of who speaks at which meeting and which member has a job that day. The Speaker Bureau is the district's shared list of good speakers.",
        why: "Nobody is surprised on the day. Clubs with no speaker can find one that another club liked.",
        how: [
          { who: "club", steps: ["Open **Speakers & Duties** and add the speaker, date and topic.", "Give members their duties. ROW reminds each one two days before.", "Offer a good speaker to the Speaker Bureau.", "After a booked talk, rate the speaker."] },
          { who: "district", steps: ["Open **Speaker Bureau**.", "Approve the speakers the clubs suggest."] },
        ],
        know: ["A speaker can be shown on the club website. Their phone and email are never shown there."],
        pages: { club: [`${C}/speakers`, `${C}/speaker-bureau`], district: [`${D}/speaker-bureau`] },
        related: ["attendance", "websites"], also: "programme topic duty bureau rating guest speaker", tech: "meetings-attendance.md#speakers",
      },
    ],
  },
  {
    id: "service", title: "Projects and giving", about: "What the club does for others, and the money given for it.",
    topics: [
      {
        id: "projects", title: "Service projects",
        what: "A record of each thing the club did: what, when, where, photos, how many people it helped and what it cost.",
        why: "Work that is not recorded does not count for the monthly report or the awards, and nobody else hears about it.",
        example: "Twelve members plant 200 trees. Entered once, it appears in the monthly report, on the club website and in the district's totals.",
        flow: ["The club enters the project", "It counts in the monthly report", "The district and AG see it"],
        how: [{ who: "club", steps: ["Open **Service Projects & Public Image** and choose the type of service.", "Add the project with date and description.", "Add photos and pick the main one.", "Fill in people helped, cost and hours, then save."] }],
        know: ["Rotary sorts projects into types called avenues of service: club, community, vocational, international and youth.", "Enter the project soon after the day, while you still have the numbers.", "Districts see projects under **Projects / Events**."],
        pages: { club: [`${C}/service-projects-and-public-image`], district: [`${D}/foundation`] },
        related: ["monthly-report", "awards", "websites"], also: "avenue community service vocational international youth photos public image", tech: "projects.md#service-projects-and-public-image",
      },
      {
        id: "volunteers", title: "Volunteer sign-up sheets",
        what: "A list of jobs and times for one activity. People choose a free place themselves.",
        why: "The organiser sees the gaps without phoning everybody.",
        how: [{ who: "club", steps: ["Open **Volunteers** and create a sheet.", "Add a slot for each job and time.", "Copy the link and share it.", "After the day, save the hours each person gave."] }],
        know: ["People who are not members can sign up too. They only need the link.", "ROW can send a reminder before and a thank-you after."],
        pages: { club: [`${C}/volunteers`] }, related: ["projects"], also: "slots shifts helpers sign up sheet", tech: "projects.md#volunteers",
      },
      {
        id: "youth", title: "Youth programs",
        what: "Records for young people in Rotary programs, such as RYLA, and the checks for the adults who work with them.",
        why: "Children must be safe. The club must be able to show who was checked and when.",
        how: [{ who: "club", steps: ["Open **Youth Programs** and name a youth officer.", "Add the participants.", "Record the clearance of each adult volunteer, with the date it ends."] }],
        know: ["A clearance is the proof that an adult passed the safety check. It runs out, so look at the dates."],
        pages: { club: [`${C}/youth-programs`], district: [`${D}/youth-programs`] }, related: ["projects"], also: "ryla interact rotaract protection clearance safeguarding", tech: "projects.md#youth-programs",
      },
      {
        id: "foundation", title: "The Rotary Foundation",
        what: "The Rotary Foundation is Rotary's own charity. This part records what members give to it and the recognition they receive.",
        why: "The club sets a goal for the year and can see how far it has come. Donors get the thanks they earned.",
        how: [{ who: "club", steps: ["Open **The Rotary Foundation** and enter the club's goal for the year.", "Add each contribution: member, fund, amount and date.", "Open **Foundation Designations** to record a recognition."] }],
        know: ["A Paul Harris Fellow is a person in whose name 1,000 US dollars was given to the Foundation.", "TRF is short for The Rotary Foundation.", "Entering a gift in ROW records it. The money itself goes to the Foundation in the usual way."],
        pages: { club: [`${C}/foundation`, `${C}/foundation-designations`], district: [`${D}/foundation-designations`] },
        related: ["donations", "grants", "goals"], also: "trf paul harris fellow phf major donor contribution annual fund polio", tech: "foundation-giving.md#foundation",
      },
      {
        id: "donations", title: "Donation campaigns",
        what: "A public page where anyone can give money for one cause of the club or district.",
        why: "You share one link or QR code. Every gift is listed and every donor gets a receipt.",
        flow: ["You create the campaign", "You share the link or QR code", "A donor gives by card", "ROW emails the receipt"],
        how: [{ who: "club", steps: ["Open **Donations** and press **New campaign**.", "Write what the money is for and set a target.", "Prepare the receipt letter.", "Switch the campaign on and share the link."] }],
        know: ["The club must connect its payment account first.", "This is for the club's own causes. Gifts to The Rotary Foundation are recorded in its own page."],
        pages: { club: [`${C}/donations`], district: [`${D}/donations`] },
        related: ["online-payments", "foundation"], also: "fundraiser charity receipt letter donor", tech: "foundation-giving.md#donations",
      },
      {
        id: "grants", title: "District grants",
        what: "Money the district gives to a club for a project. ROW holds the application, the decision and the final report.",
        why: "The district can show where each grant went. The club knows what is still expected.",
        flow: ["The club applies", "The district decides", "The club runs the project", "The club reports back"],
        how: [
          { who: "district", steps: ["Open **Grants**, open a grant cycle and set the rules.", "Read each application. Approve it or send it back with a comment.", "Record the payment."] },
          { who: "club", steps: ["Open **Grants** and start an application.", "Add the budget, the people and the files, then submit.", "File the interim report and, at the end, the final report."] },
        ],
        know: ["A cycle is the period in which clubs can apply.", "Both sides get an email when something changes."],
        pages: { club: [`${C}/grants`], district: [`${D}/grants`] }, related: ["projects", "foundation"], also: "application budget interim final report funding", tech: "foundation-giving.md#grants",
      },
    ],
  },
  {
    id: "goals-reports", title: "Goals, reports and awards", about: "What the club planned, what it did and how the district sees it.",
    topics: [
      {
        id: "goals", title: "Goals",
        what: "Numbers a club or district wants to reach in the Rotary year, such as new members or money given, with the progress next to them.",
        why: "A goal that nobody looks at is forgotten by September. ROW shows it beside the real figure all year.",
        how: [
          { who: "club", steps: ["Open **Goal Setting** and choose the year.", "Enter a number for each kind of goal and save.", "Split it by month or quarter if that helps."] },
          { who: "district", steps: ["Enter the district's own goals.", "Use **District Set Goals** for goals with questions and points for every club.", "Lock a category when changes should stop."] },
        ],
        know: [
          "Goal Setting holds goals entered in ROW.",
          "RCC Goals shows goals that were entered at Rotary.org, in Rotary Club Central.",
          "District Set Goals are goals the district gives its clubs.",
          "**Goal Setting | Data Import** lets a Super Admin load figures from a spreadsheet.",
        ],
        pages: { club: [`${C}/goal-setting`, `${C}/rcc-goals`, `${C}/rcc`, `${C}/district-set-goals`], district: [`${D}/goal-setting`, `${D}/rcc-goals`, `${D}/rcc`, `${D}/goal-setting-rotary`, `${D}/district-set-goals`], super: ["/settings/goal-imports"] },
        related: ["targets", "awards"], also: "rcc rotary club central plan target lock import", tech: "goals.md#goal-setting",
      },
      {
        id: "targets", title: "Targets",
        what: "A number the district and the club agree on together, such as five new members by June.",
        why: "A target handed down is easy to ignore. One the club accepted is its own.",
        flow: ["The district proposes a number", "The club takes it or enters its own", "Everyone follows the progress"],
        how: [
          { who: "district", steps: ["Open **Targets** and press **Propose** for the clubs.", "Follow all clubs on one page."] },
          { who: "club", steps: ["Open **Targets** and read the proposal.", "Accept it, or enter the number you think is right."] },
          { who: "ag", steps: ["Open **Targets** to see how your clubs are doing."] },
        ],
        know: ["Goals are what one side sets. A target is agreed by both."],
        pages: { club: [`${C}/targets`], district: [`${D}/targets`], ag: ["/ag-dashboard/targets"] },
        related: ["goals", "alerts"], also: "membership growth propose agree", tech: "goals.md#targets",
      },
      {
        id: "monthly-report", title: "Monthly club report (E-Governance)",
        what: "Once a month the club tells the district what happened: members, meetings, projects and giving. Most of it is already filled in.",
        why: "The district learns which clubs are active and which need help, without collecting files by email.",
        flow: ["The club works as usual in ROW", "ROW fills most of the report", "The club checks and submits it", "The district and AG read it"],
        how: [
          { who: "club", steps: ["Open **E-Governance** and choose the month.", "Go through the sections. Add a meeting, project or gift that is missing.", "Look at the preview.", "Submit it to the district."] },
          { who: "district", steps: ["Open **E-Governance** and choose the month.", "See which clubs have reported.", "Open a report, or download them all."] },
        ],
        know: ["The report is only as good as the records. If projects and meetings are entered during the month, it takes a few minutes.", "The page also holds the papers for the governor's official club visit, called OCV."],
        pages: { club: [`${C}/e-governance`], district: [`${D}/egovernance`] },
        related: ["projects", "attendance", "awards", "alerts"], also: "cmr ocv egovernance official club visit submit", tech: "egovernance-dashboards.md#club-monthly-report",
      },
      {
        id: "awards", title: "Awards and citation points",
        what: "Clubs earn points for what they do. The district decides what earns points, and ROW counts them.",
        why: "Every club can see its score and what is still missing, so the result surprises nobody.",
        how: [
          { who: "district", steps: ["Open **E-Governance** and set the categories and questions.", "Decide the points for each answer.", "Read the totals per club."] },
          { who: "club", steps: ["Open the citation part of **E-Governance**.", "Refresh the automatic points.", "Claim the points ROW cannot know by itself, and save."] },
        ],
        know: ["Automatic points come from records in ROW. A project that is not entered earns nothing.", "A citation is an award for a club that met the year's goals."],
        related: ["monthly-report", "goals", "projects"], also: "citation score points ranking presidential", tech: "goals.md#citation",
      },
      {
        id: "alerts", title: "Escalation alerts",
        what: "Rules that tell the right person when a club falls behind, for example when its monthly report is late.",
        why: "Nobody has to check a list every day. ROW does the watching.",
        flow: ["A report is late", "The club president gets an alert", "Still late: the AG gets one", "Still late: the governor gets one"],
        how: [{ who: "district", steps: ["Open **Escalation Alerts**.", "Choose what to watch: late reports or missed meetings.", "Set how many days to wait before the AG is told, and how many more before the governor is told.", "Save the rules."] }],
        know: ["Start with long waiting times. Too many alerts are soon ignored."],
        pages: { district: [`${D}/escalation`] }, related: ["monthly-report", "assistant-governors", "targets"], also: "late reminder warning rule notify", tech: "goals.md#escalation",
      },
      {
        id: "reports", title: "Reports and the Report Builder",
        what: "Ready-made reports download as Excel or Word. With the Report Builder you make your own table.",
        why: "Boards and districts ask for lists in many shapes. You get them without waiting for anybody to build one.",
        how: [
          { who: "club", steps: ["Open **E-Governance** and choose the reports tab.", "Choose a report and the year, and download it.", "Need something else? Open the **Report Builder**, choose the data and the columns, add filters and run it.", "Save the report. ROW can email it to the officers."] },
          { who: "super", steps: ["Open **Reports** to run a report for one district or all of them.", "**Daily statistics** and the **Performance Report** go out by email."] },
        ],
        know: ["A report shows only what you may see in ROW. Sending the file to others is your decision."],
        pages: { ag: ["/ag-dashboard/reports"], super: ["/settings/reports", "/settings/daily-stats-report", "/settings/district-performance-report"] },
        related: ["monthly-report", "member-lists"], also: "excel word export download list custom", tech: "egovernance-dashboards.md#custom-reports",
      },
    ],
  },
  {
    id: "communication", title: "Writing to members", about: "Which message to use, and how to send it.",
    topics: [
      {
        id: "announcements", title: "Announcements, newsletters and documents",
        what: "An announcement is a short notice. A newsletter is the club's publication. A document is a file members can open later, such as the bylaws.",
        why: "Everybody gets the same news at the same time, and older papers can be found again.",
        how: [{ who: "club", steps: ["Open **Communication** and choose the tab.", "Write the text or upload the file.", "Choose who it is for and when it appears.", "Choose whether to send an email as well, then save."] }],
        know: ["Use an announcement when it is short and needed now. Use a newsletter when people will read it at leisure. Use a document when they will look it up later.", "ROW sends notices in the app and by email. It sends no SMS and no WhatsApp.", "Districts also keep useful links for members in **Quick Links**."],
        pages: { club: [`${C}/communication`], district: [`${D}/communication`, `${D}/quick-links`] },
        related: ["mass-email", "surveys", "calendar"], also: "notice news bulletin file upload web links push", tech: "communication.md#announcements",
      },
      {
        id: "mass-email", title: "Email to many people",
        what: "One email to all members, a group or a saved list. Afterwards you see who received it and who opened it.",
        why: "With a normal mailbox, large mailings often land in spam and you never know who read them.",
        flow: ["You write the email", "ROW sends it to each person", "You see who opened it"],
        how: [{ who: "club", steps: ["Open **Communication** and choose mass email.", "Write it, or start from a template.", "Choose who receives it.", "Send it, or save it as a draft.", "Open the sent email later to see the result and try the failed ones again."] }],
        know: ["Each person who receives the email uses one email credit.", "Everybody can unsubscribe with the link at the bottom. ROW then leaves them out, so do not add them again without asking.", "Under **Email Settings** the club sets the sender name and can use its own web address."],
        pages: { club: [`${C}/comms-settings`], district: [`${D}/comms-settings`], super: ["/settings/club-email-credits", "/settings/district-email-credits"] },
        related: ["announcements", "wallet", "member-lists"], also: "broadcast bulk template signature credits spam domain unsubscribe", tech: "communication.md#mass-emails",
      },
      {
        id: "surveys", title: "Surveys and polls",
        what: "Questions you send to members. They answer in the app and ROW adds up the answers.",
        why: "You learn what the members think, including those who never speak up in a meeting.",
        how: [{ who: "club", steps: ["Open **Surveys** and create one.", "Add the questions and put them in order.", "Choose who is asked and publish it. Members get a notice on the phone.", "Read the results, or download them."] }],
        know: ["Five short questions get more answers than twenty.", "The notice goes out once, when the survey opens."],
        pages: { club: [`${C}/surveys`], district: [`${D}/surveys`] }, related: ["announcements"], also: "vote poll question feedback results", tech: "communication.md#surveys",
      },
      {
        id: "engagement", title: "Birthdays, milestones and points",
        what: "ROW notices birthdays, anniversaries and years of service. It prepares cards to celebrate them, and can give points for taking part.",
        why: "People stay where they feel seen. Small thanks, sent on time, keep members.",
        how: [{ who: "club", steps: ["Open **Engagement** and look at the cards that are waiting.", "Approve a card, or download the picture.", "Open **Anniversaries** for a list of coming dates.", "Open **Participation Points** to set what earns points and see the ranking."] }],
        know: ["Birthday greetings go out by themselves once they are switched on."],
        pages: { club: [`${C}/engagement`, `${C}/anniversaries`, `${C}/participation-points`], district: [`${D}/engagement`] },
        related: ["attendance", "foundation"], also: "greetings birthday anniversary spotlight leaderboard recognition", tech: "engagement.md#engagement",
      },
      {
        id: "network", title: "Member map, businesses and jobs",
        what: "Three ways for members to find each other: a map, a list of their businesses and a board for jobs.",
        why: "Members like to do business with people they know and trust.",
        how: [
          { who: "member", steps: ["Choose in the app whether to show your pin on the map.", "Add your business, or post a job."] },
          { who: "club", steps: ["Open **Business Directory** and approve the new entries."] },
          { who: "district", steps: ["Open **Job Board** and remove posts that do not belong there."] },
        ],
        know: ["Nobody appears on the map unless they chose to."],
        pages: { club: [`${C}/member-map`, `${C}/business-directory`], district: [`${D}/member-map`, `${D}/business-directory`, `${D}/job-board`] },
        related: ["directory"], also: "location pin work vacancy company classification", tech: "engagement.md#business-directory",
      },
      {
        id: "chat", title: "Chat moderation",
        what: "Members can chat in the app. When somebody reports a message, it appears here.",
        why: "Chat stays friendly without anyone reading private messages.",
        how: [{ who: "club", steps: ["Open **Chat Moderation** and open the report.", "Read the message in its context.", "Hide it if it breaks the rules. Mute the sender if needed.", "Close the report."] }],
        know: ["Only reported messages are meant to be looked at here."],
        pages: { club: [`${C}/chat-moderation`], district: [`${D}/chat-moderation`] }, related: ["member-app"], also: "report message mute block abuse", tech: "engagement.md#chat-moderation",
      },
    ],
  },
  {
    id: "money", title: "Money", about: "Dues, payments, accounts and what the club pays for ROW.",
    topics: [
      {
        id: "club-dues", title: "Club dues: members pay the club",
        what: "The yearly fee each member pays. ROW keeps the list of who has paid and who has not.",
        why: "The treasurer does not have to chase people from memory, and no payment is forgotten.",
        flow: ["The club sets the amount", "Each member gets a reminder", "The member pays", "ROW marks it paid"],
        how: [{ who: "club", steps: ["Open **Club Dues** and create the dues for the year: title, period and amount.", "Give the fee to the members. Change it for one person if needed.", "Send reminders to those who have not paid.", "Somebody paid in cash or by bank? Enter it as an offline payment with the proof.", "Approve it and send the receipt."] }],
        know: ["Offline means the money did not come through ROW. Somebody has to confirm that it arrived.", "Club dues go from member to club. District dues go from club to district."],
        pages: { club: [`${C}/membership-dues`], super: ["/settings/membership-dues"] },
        related: ["district-dues", "online-payments", "accounts"], also: "membership fee treasurer reminder offline cash receipt unpaid", tech: "dues-payments.md#membership-dues",
      },
      {
        id: "district-dues", title: "District dues: clubs pay the district",
        what: "The amount each club pays to the district, usually a rate for each member.",
        why: "The district sees which clubs have paid, and each club sees how its bill was worked out.",
        example: "The rate is 500 for each member. A club with 40 members owes 20,000.",
        how: [
          { who: "district", steps: ["Open **District Dues** and set the rate and the period.", "Update the member counts of the clubs.", "Email the clubs.", "Check offline payments, and approve or reject them."] },
          { who: "club", steps: ["Open **District Dues** and check the number of members.", "Pay online, or enter the bank payment with its proof.", "Somebody else pays? Press **Copy 3-hour pay link** and send it to them."] },
        ],
        know: ["Put the member list in order before the counts are taken. The bill follows the list."],
        pages: { club: [`${C}/club-dues`], district: [`${D}/club-dues`], super: ["/settings/club-dues"] },
        related: ["club-dues", "online-payments"], also: "per capita rate bill club payment", tech: "dues-payments.md#club-dues",
      },
      {
        id: "online-payments", title: "Online payments",
        what: "People pay by card and the money goes to the club's or district's own account. A company called Stripe handles the card.",
        why: "ROW never sees or keeps a card number, and the money does not wait in somebody else's account.",
        flow: ["The payer opens the pay page", "Stripe takes the card", "The money goes to the club's account", "ROW marks it paid"],
        how: [
          { who: "club", steps: ["Open **Payments** and connect the club's account. Stripe asks for the club's bank details and proof of identity.", "Wait until the account is confirmed.", "Choose whether the club collects online or offline."] },
          { who: "super", steps: ["Look at **Payments to check** now and then. It lists payments that could not be matched."] },
        ],
        know: ["The payer sees the price and the card fee before paying.", "Online payment works only after the platform's live Stripe keys are in place. Until then, use offline payments."],
        pages: { club: [`${C}/payment-accounts`], district: [`${D}/payment-accounts`], super: ["/settings/payment-issues", "/settings/event-masters"] },
        related: ["club-dues", "district-dues", "donations"], also: "stripe card bank payout fee connect refund", tech: "dues-payments.md#payment-accounts",
      },
      {
        id: "accounts", title: "Club accounts",
        what: "Simple bookkeeping: what came in, what went out, the budget and a check against the bank statement.",
        why: "The club can show its members where the money went, and the next treasurer can continue.",
        how: [{ who: "club", steps: ["Open **Accounts** and set up the accounts you need, such as bank, dues and charity.", "Enter each payment in or out.", "Import the bank statement and match it with your entries.", "Compare with the budget."] }],
        know: ["Do not delete a wrong entry. Reverse it, so everybody can see what was corrected."],
        pages: { club: [`${C}/accounts`] }, related: ["club-dues"], also: "bookkeeping ledger journal budget bank reconcile treasurer voucher invoice", tech: "dues-payments.md#accounts",
      },
      {
        id: "wallet", title: "Wallet and email credits",
        what: "The wallet holds the email credits a club or district has bought. An email to 50 people uses 50 credits.",
        why: "Sending large mailings costs money. With credits, each club pays for what it sends.",
        how: [
          { who: "club", steps: ["Open **Wallet** and look at the balance.", "Choose an amount and pay. The credits are added after payment."] },
          { who: "super", steps: ["Set the prices on the **Wallet** page in Settings.", "A club paid by bank? Add its credits under **Email credits**."] },
        ],
        know: ["Credits can have an end date.", "Not enough credits? The mailing is not sent."],
        pages: { club: [`${C}/wallet`], district: [`${D}/wallet`], super: ["/settings/wallet"] }, related: ["mass-email"], also: "top up balance buy credits", tech: "dues-payments.md#wallet",
      },
      {
        id: "subscription", title: "Subscription to ROW",
        what: "What a club or district pays to use ROW for a year.",
        why: "ROW can do more or less for a club depending on its plan. This page shows the plan and its last day.",
        how: [
          { who: "club", steps: ["Open **Subscription** to see the plan and the end date.", "Press the button to buy or renew, and pay.", "The new end date appears after the payment."] },
          { who: "super", steps: ["Set the price under **Club subscription** or **District subscription**.", "A club paid outside ROW? Choose it there and activate it."] },
        ],
        know: ["Reminders go out 30, 7 and 1 days before the end.", "If you renew early, the new year starts after the old one. No days are lost."],
        pages: { club: [`${C}/subscription`], district: [`${D}/subscription`], super: ["/settings/club-subscription", "/settings/district-subscription"] },
        related: ["tenants", "switches"], also: "plan price renew buy expired trial", tech: "subscriptions.md#subscription",
      },
    ],
  },
  {
    id: "websites", title: "Websites", about: "The public face of the club and the district.",
    topics: [
      {
        id: "websites", title: "Club and district websites",
        what: "A public website for the club or the district. You write some pages. Events, leaders and projects come from ROW.",
        why: "Most club websites are out of date because somebody must enter everything twice. Here the records you already keep fill the site.",
        flow: ["You add a project in ROW", "The website shows it", "Visitors see an active club"],
        how: [
          { who: "club", steps: ["Open **My Club Website**. New here? Choose a plan, an address and a design.", "Open the content and fill in the about text, pictures and contact details.", "Look at the public site and correct what you do not like."] },
          { who: "district", steps: ["Open **My District Website**.", "Edit the banners, pages and contact details.", "Choose one of the designs."] },
          { who: "super", steps: ["Open **Club Websites** or **District Websites** to add a site, start a trial or switch one on.", "Keep the list of designs under **Club themes** and **District themes**."] },
        ],
        know: ["Use your own photos. Check that the people in them agree.", "Everything on the site is public. Do not put private phone numbers there."],
        pages: { club: [`${C}/my-club-website`], district: [`${D}/my-district-website`], super: ["/settings/club-websites", "/settings/themes", "/settings/district-websites", "/settings/district-themes"] },
        related: ["projects", "speakers"], also: "site theme design banner domain address gallery public page", tech: "websites.md#my-club-website",
      },
    ],
  },
  {
    id: "year", title: "The Rotary year", about: "The handover on 1 July.",
    topics: [
      {
        id: "year-end", title: "Year end and the new team",
        what: "The Rotary year runs from 1 July to 30 June. At the end, new officers take over and ROW carries over what should stay.",
        why: "Without this step the new team would start with empty committees and have to build everything again.",
        flow: ["The new team plans before July", "On 1 July the year changes", "Committees are carried over", "The new officers start"],
        how: [{ who: "club", steps: ["Enter next year's officers in **Board of Directors**.", "Open **Year-end Rollover** and read the list of changes.", "Untick what should not be carried over.", "Confirm."] }],
        know: ["Nothing happens before you confirm.", "A mistake? You can undo the last rollover, unless somebody has edited those records since.", "Old years are never deleted. Choose the year at the top of a page to look back."],
        pages: { club: [`${C}/rollover`], district: [`${D}/rollover`], super: ["/settings/rotary-years"] },
        related: ["officers", "who-sees-what", "committees"], also: "rollover july handover new year planning incoming president elect", tech: "platform-setup.md#rollover",
      },
    ],
  },
  {
    id: "platform", title: "Running ROW (Super Admin)", about: "Switches, setup and finding out what went wrong.",
    topics: [
      {
        id: "switches", title: "Why a page is missing: modules, features and menus",
        what: "ROW has many parts and a club does not need them all. Three kinds of switches decide what people see.",
        why: "A short menu is easier to use. New parts can be opened when a club is ready for them.",
        flow: ["Feature: is this part open at all?", "Module: does this club have it?", "Menu: is its entry shown?", "The admin sees the page"],
        how: [{ who: "super", steps: ["Somebody says a page is missing? Open **Features** and check that the part is on.", "Open **Modules** and check that the club or district has it.", "Open **Menus** and check that the entry is shown.", "Ask them to reload the page."] }],
        know: ["Hiding a menu entry does not lock the page. It still opens from its link. To close a part, switch off the feature or the module.", "The app follows the same switches.", "Switching a part off deletes nothing. The records are there when you switch it on again."],
        pages: { super: ["/admin/modules", "/settings/features", "/settings/menus", "/settings/module-master"] },
        related: ["tenants", "who-sees-what"], also: "hidden missing page not showing enable disable turn on menu toggle", tech: "platform-setup.md#features",
      },
      {
        id: "tenants", title: "Customers and their plans: tenants and editions",
        what: "A tenant is a district that uses ROW as a customer. An edition is a package of modules.",
        why: "When a district changes its plan, you choose another edition and do not flip fifty switches.",
        how: [{ who: "super", steps: ["Open **Editions** and tick what each package contains.", "Open **Tenants** and choose the district.", "Start a trial, give it an edition or turn the trial into a paid plan."] }],
        know: ["A smaller edition hides modules. It does not delete their records."],
        pages: { super: ["/settings/tenants", "/settings/editions", "/settings/booth-signups"] }, related: ["subscription", "switches"], also: "trial package customer plan paid district", tech: "platform-setup.md#tenants",
      },
      {
        id: "setup-lists", title: "Setup lists",
        what: "The choices people see in drop-down lists: posts, project types, funding sources and currencies.",
        why: "If every club typed its own words, the numbers could never be added up.",
        how: [{ who: "super", steps: ["Open the list under **Setup**.", "Add or correct an entry.", "Put it in the order people should see."] }],
        know: ["Correcting an entry changes it everywhere it was used. Deleting one can leave old records without a name."],
        pages: { super: ["/settings/ri-codes", "/settings/project-categorization", "/settings/designations", "/settings/funding", "/settings/currency"] },
        related: ["officers", "projects"], also: "master data dropdown designation currency area of focus codes", tech: "platform-setup.md#designations",
      },
      {
        id: "logs", title: "Finding out what happened: logs",
        what: "ROW writes down who signed in, who changed what, which emails were sent and which automatic jobs ran.",
        why: "When somebody asks who changed a record or where an email went, you can look it up.",
        how: [{ who: "super", steps: ["Who changed something? Open **Audit Log** and filter by date or person.", "Who could not sign in? Open **Login Logs**.", "An email did not arrive? Open **Email Log** and search for the address.", "A nightly job did not run? Open **Background Jobs**."] }],
        know: ["If the email log says delivered, ask the person to look in spam.", "The logs hold personal details. Share only what is needed."],
        pages: { super: ["/settings/audit-log", "/settings/background-jobs", "/admin/login-logs", "/settings/email-log"] },
        related: ["member-app", "mass-email"], also: "problem error trace who changed support history email not received", tech: "privacy-security.md#audit-log",
      },
      {
        id: "words-languages", title: "Help articles and languages",
        what: "ROW speaks eight languages. You can correct a translation, and write help articles that people read on the website and in the app.",
        why: "Machines translate quickly but do not know Rotary words. A person should correct the important ones.",
        how: [{ who: "super", steps: ["A word is wrong? Open **Translations**, search for it and correct it.", "The same question comes again and again? Open **Help centre** and write an article.", "Publish it. Drafts are not visible to anyone else."] }],
        know: ["This guide is for Super Admins. Help centre articles are public."],
        pages: { super: ["/settings/help-centre", "/settings/translations"] }, related: ["setup-lists"], also: "french german italian japanese korean portuguese spanish faq", tech: "platform-setup.md#translations",
      },
    ],
  },
];

/** Rotary and ROW words, in plain language. */
export const WORDS: [string, string][] = [
  ["AG", "Assistant Governor. A member who helps a few clubs for the district."],
  ["Avenue of service", "One of the types Rotary sorts its work into: club, community, vocational, international and youth."],
  ["Citation", "An award for a club that met its goals for the year."],
  ["CMR", "Club Monthly Report. What the club tells the district each month."],
  ["Club", "A group of Rotary members who meet regularly. The basic unit of Rotary."],
  ["Credit", "The right to send one email to one person in a mass mailing."],
  ["Designation", "A post or a recognition, such as Treasurer or Paul Harris Fellow."],
  ["District", "A group of clubs in one area, led by a governor."],
  ["Edition", "A package of ROW modules given to a district."],
  ["Governor", "The person who leads a district for one Rotary year."],
  ["Make-up", "A visit to another meeting that counts in place of one you missed."],
  ["Module", "One part of ROW, such as dues or projects. It can be on or off for a club."],
  ["OCV", "Official Club Visit. The governor's yearly visit to a club."],
  ["Offline payment", "Money that did not come through ROW, such as cash or a bank transfer. Somebody confirms it."],
  ["Paul Harris Fellow", "A recognition for a gift of 1,000 US dollars to The Rotary Foundation. Named after Rotary's founder."],
  ["Push notification", "A message that appears on the phone even when the app is closed."],
  ["QR code", "A square pattern a phone camera can read."],
  ["RCC", "Rotary Club Central. The place on Rotary.org where clubs enter their goals. In other Rotary texts RCC can also mean Rotary Community Corps."],
  ["RI", "Rotary International. The worldwide organisation."],
  ["Rollover", "Carrying committees and posts into the new Rotary year."],
  ["Rotary year", "1 July to 30 June."],
  ["RYLA", "Rotary Youth Leadership Awards. A leadership program for young people."],
  ["Stripe", "The company that handles card payments for ROW."],
  ["Super Admin", "The person who runs ROW for everybody."],
  ["Tenant", "A district that uses ROW as a customer."],
  ["TRF", "The Rotary Foundation. Rotary's own charity."],
  ["Zone", "A group of districts."],
];
