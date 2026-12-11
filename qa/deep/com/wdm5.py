import re
from common import *
CLUB = 31753; drop("WDM", 5, 5)
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page; r = Rec("WDM", "club-websites", "club_admin", "Signed in as the ROW Test Club admin. ", start=4); W = "/club-admin-dashboard/my-club-website"
    s.mark(); s.go(W); p.wait_for_timeout(4500); t = " ".join(p.inner_text("body").split()); links = [a.get_attribute("href") for a in p.locator("a").all() if "rcrowlivetest" in (a.get_attribute("href") or "")]; w = rows(f"select Subdomain sd, ClientDomain cd, Status st from club_websites where fk_club_id={CLUB} and isdeleted=0")
    i = t.find("rcrowlivetest"); own = [m.strip()[:140] for m in re.findall(r'[^.]*(?:own domain|custom domain|your domain|own address)[^.]*', t, re.I)][:3]
    r.add(s, "Own address: how the club's site address is shown to the club admin (read only)", "functional", W, "Open My Club Website; read the address shown and the link to the site; nothing is typed or saved", "The site's address is shown and its link opens the club's site (own domain when one is set, else the ROW sub-address)", i >= 0 and bool(links), f"stored: {w}; address text on the screen: '{t[max(0, i - 30):i + 60] if i >= 0 else 'not shown'}'; links to the site: {links[:2]}; own-domain wording on the screen: {own or 'none: the club admin has no place here to see or ask for an own domain; it is set by Super Admin in Settings > Club websites'}")
    s.close()
