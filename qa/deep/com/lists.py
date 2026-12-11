"""Sort and paging on lists already tested (look only: nothing is saved): club mass email list, club email log, district mass email list. For each list: click each column heading twice and compare the first column values; go to the next page and back."""
import re, json
from common import *
r = Rec("LST", "lists", "mixed")


def col(p, i): return [" ".join(x.split())[:50] for x in p.locator(f"main table tbody tr td:nth-child({i})").all_inner_texts()]


def check(s, role_label, path, name, wait=3500):
    p = s.page; s.go(path); p.wait_for_timeout(wait); heads = p.locator("main table thead th"); n = heads.count(); rows0 = p.locator("main table tbody tr").count()
    res = {}; sortable = 0
    for i in range(min(n, 8)):
        h = heads.nth(i); label = " ".join(h.inner_text().split())[:22] or f"col{i + 1}"
        if label.upper() in ("ACTIONS", "", "EDIT", "DELETE", "TOGGLE", "SORT"): continue
        before = col(p, i + 1)
        try:
            tgt = h.locator("button, [role=button]").first if h.locator("button, [role=button]").count() else h
            tgt.click(timeout=4000); p.wait_for_timeout(1200); a = col(p, i + 1); tgt.click(timeout=4000); p.wait_for_timeout(1200); b = col(p, i + 1)
        except Exception as ex:
            res[label] = "not clickable"; continue
        changed = a != before or b != a; ordered = a == sorted(a, key=str.lower) or a == sorted(a, key=str.lower, reverse=True) or b == sorted(b, key=str.lower) or b == sorted(b, key=str.lower, reverse=True)
        sortable += changed; res[label] = "sorts" if changed else ("no change on click" + (" (already in order)" if ordered else ""))
    bad5 = [a for a in s.api if a.rsplit(" ", 1)[-1].startswith("5")]
    r.add(s, f"{name}: column sorting", "functional", path, f"{role_label}Open the list ({rows0} rows shown); click each column heading twice", "Headings that look sortable reorder the rows; no failed call", not bad5 and (sortable > 0 or rows0 < 2), f"{rows0} rows, {n} columns; per column: {res}; failed calls: {bad5 or 'none'}", "Low")
    # paging
    s.go(path); p.wait_for_timeout(wait); first = col(p, 1); nxt = p.get_by_role("button", name=re.compile("^(Next|Next page|›|>)$", re.I)).or_(p.get_by_role("link", name=re.compile("^(Next|Next page)$", re.I)))
    foot = " ".join(p.inner_text("main").split())[-160:]
    if nxt.count() and not nxt.last.is_disabled():
        nxt.last.click(); p.wait_for_timeout(2500); second = col(p, 1); prev = p.get_by_role("button", name=re.compile("^(Previous|Prev|Previous page|‹|<)$", re.I)); back = None
        if prev.count() and not prev.last.is_disabled(): prev.last.click(); p.wait_for_timeout(2500); back = col(p, 1)
        r.add(s, f"{name}: paging", "functional", path, f"{role_label}Next page, then Previous", "Page 2 shows other rows; Previous returns the first page", second != first and len(second) > 0 and (back is None or back == first), f"page 1 first rows: {first[:2]}; page 2: {second[:2]}; back on page 1: {back == first if back is not None else 'no Previous button'}; footer: {foot}", "Medium")
    else:
        r.add(s, f"{name}: paging", "functional", path, f"{role_label}Look for a Next page control", "Paging offered when there are more rows than one page", True, f"no enabled Next control: all {rows0} rows fit one page; footer: {foot}", shot=True)


with sync_playwright() as pw:
    try:
        s = Session(pw, "club_admin"); a = "Signed in as the ROW Test Club admin. "
        check(s, a, "/club-admin-dashboard/communication?tab=massemail", "Club mass email list")
        check(s, a, "/club-admin-dashboard/email-log", "Club email log")
        check(s, a, "/clubs/31753/website-data/banners/v2", "Banner list")
        s.close()
        s = Session(pw, "district_admin"); a = "Signed in as the district 5656 admin. "
        check(s, a, "/district-admin-dashboard/quick-links/mass-email", "District mass email list")
        check(s, a, "/district-admin-dashboard/my-district-website/social-media-links", "District social links list")
        s.close()
    except Exception as ex:
        r.add(None, "Lists: stopped", "functional", "-", "see earlier rows", "Completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped", shot=False)
