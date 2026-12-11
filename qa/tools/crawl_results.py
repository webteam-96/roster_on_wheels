"""qa/evidence/crawl/<role>.json -> rows in qa/results.csv: access / deep link, UI quality, responsive, performance per route x role.
usage: python qa/tools/crawl_results.py <role> [<role> ...]   (re-run safe: removes that role's earlier CRAWL rows first)"""
import csv, json, re, sys, zlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import results as R
from qaenv import ROOT
inv = json.loads((ROOT / "qa/inventory.json").read_text(encoding="utf-8"))
PAGES = {p["route"]: p for p in inv["pages"]}
ALLOWED = {"super_admin": {"super_admin", "district_admin", "club_admin", "ag", "member", "signed_in", "public"},
           "district_admin": {"district_admin", "club_admin", "member", "signed_in", "public"},
           "club_admin": {"club_admin", "member", "signed_in", "public"},
           "ag": {"ag", "member", "signed_in", "public"}, "anon": {"public"}}
NOISE = re.compile(r"favicon|Failed to load resource: the server responded with a status of 40[134]|ResizeObserver|Download the React DevTools", re.I)


def main(run):
    role = "club_admin" if run == "club_tcv" else run
    pre = "CRAWL-" + ("TC" if run == "club_tcv" else role[:2].upper()) + "-"
    via = "Thane City View club dashboard opened as Super Admin through Global Search > Open. " if run == "club_tcv" else ""
    add = lambda **k: R.add(**{**k, "steps": via + k.get("steps", "")})
    f = ROOT / "qa/results.csv"
    if f.exists():
        csv.field_size_limit(10 ** 8)
        allr = list(csv.DictReader(open(f, encoding="utf-8")))
        rows = [r for r in allr if not (r["case_id"] or "").startswith(pre)]
        if len(rows) != len(allr):  # only rewrite on a re-run: other writers may be appending
            with open(f, "w", newline="", encoding="utf-8") as h:
                w = csv.DictWriter(h, fieldnames=R.COLS); w.writeheader(); w.writerows(rows)
    data = json.loads((ROOT / f"qa/evidence/crawl/{run}.json").read_text(encoding="utf-8"))
    for rec in data:
        route = rec["route"]; page = PAGES.get(route, {"module": "unknown", "area": "signed_in"})
        if route in ("/admin/about-us", "/admin/contact-us", "/admin/tutorial"):  # static public policy pages (PolicyPageLayout), no data calls
            page = dict(page, area="public")
        cid = f"{pre}{zlib.crc32(route.encode()) % 1000000:06d}"
        base = dict(module=page["module"], route=route, role=role, screenshot=rec.get("shot", ""))
        if not rec.get("url"):
            add(case_id=cid + "-A", feature="Open page by URL", category="navigation", steps=f"Open {route} as {role}", expected="Page opens", actual="not opened", status="BLOCKED", notes=rec["blocked"], **base)
            continue
        url, final = rec["url"], rec.get("final", "")
        opened = final.split("?")[0].rstrip("/") == url.rstrip("/")
        denied_text = bool(re.search(r"page not found|access denied|no access|not authorized|forbidden", rec.get("screen", "") or "", re.I))
        api = rec.get("api", [])
        calls = "; ".join(sorted({f"{a['m']} {a['p']} {a['s']}" for a in api if a["s"] >= 400})[:6]) or f"{len(api)} API calls, none failed"
        should = page["area"] in ALLOWED[role]
        got_data = [a for a in api if a["s"] == 200 and a["m"] == "GET" and not re.search(r"/api/(auth|brand|i18n|public|countries|dashboard/resolve-landing|menu-switches|modules|rotary-years|members/me|Auth|features|login-announcements|credit-management/notifications|subscriptions|tenants|planning/state)", a["p"], re.I)]
        if "(site)" in page.get("file", "") and not opened:
            # row/admin/src/app/(site)/layout.tsx: brand flag site.public is off on ROW, so the old public pages send everyone to sign-in
            add(case_id=cid + "-A", feature="Public site page (switched off)", category="navigation", steps=f"Open {url} as {role}", test_data=url, expected="Redirect away (sign-in or own dashboard) while the site.public flag is off",
                  actual=f"final URL {final}", status="PASS", api_calls=calls, notes="page exists in code but is switched off by the site.public flag; content not reviewed live", **base)
            continue
        moved = (not opened) and not denied_text and "/login" not in final and role != "anon"
        if should and moved:
            add(case_id=cid + "-A", feature="Open page by URL (redirect)", category="navigation", steps=f"Signed in as {role}; open {url}", test_data=url, expected="Opens, or forwards to the page that replaced it",
                actual=f"forwards to {final}; title '{rec.get('title','')}'", status="PASS", api_calls=calls, notes="this address is a forwarder (old or short address); the page it lands on has its own rows", **base)
            continue
        if should:
            ok = opened and not denied_text
            add(case_id=cid + "-A", feature="Open page by URL (deep link)", category="navigation", steps=f"Signed in as {role}" if role != "anon" else "Signed out", test_data=url,
                  expected=f"Page opens ({page['area']} area)", actual=f"final URL {final}; title '{rec.get('title','')}'" + (f"; screen says '{rec['screen']}'" if rec.get("screen") else ""),
                  status="PASS" if ok else "FAIL", severity="" if ok else "Medium", api_calls=calls, notes="" if ok else "a page this role should reach did not open (redirected or not-found screen); may be a module switch or missing data for this account", **base)
        else:
            blocked = (not opened) or denied_text
            leak = opened and not denied_text
            add(case_id=cid + "-A", feature="Protected page refuses this role", category="navigation", steps=(f"Signed in as {role}" if role != "anon" else "Signed out") + f"; open {url} directly", test_data=url,
                  expected=f"Refused: redirect to sign-in / own dashboard, or a no-access screen ({page['area']} page)", actual=f"final URL {final}" + (f"; screen says '{rec['screen']}'" if rec.get("screen") else "") + (f"; page rendered with {len(got_data)} data calls answering 200" if leak else ""),
                  status="PASS" if blocked else "FAIL", severity="" if blocked else ("High" if got_data else "Medium"), api_calls=calls,
                  notes="" if blocked else "page shell rendered for a role outside its area; data calls that answered 200: " + ", ".join(sorted({a["p"] for a in got_data})[:5]), **base)
        if not opened:
            continue
        s5 = [a for a in api if a["s"] >= 500]; s4 = [a for a in api if 400 <= a["s"] < 500 and a["s"] != 401 or (a["s"] == 401 and role != "anon")]
        cons = [c for c in rec.get("console", []) if not NOISE.search(c)]
        probs = []
        if s5: probs.append(f"{len(s5)} server errors: " + ", ".join(sorted({a['p'] + ' ' + str(a['s']) for a in s5})[:3]))
        if s4 and should: probs.append(f"{len(s4)} refused/failed API calls: " + ", ".join(sorted({a['p'] + ' ' + str(a['s']) for a in s4})[:3]))
        if rec.get("pageerror"): probs.append("page errors: " + " | ".join(rec["pageerror"])[:200])
        if cons: probs.append(f"{len(cons)} console errors: " + cons[0][:160])
        if rec.get("live", {}).get("imgsBroken"): probs.append("broken images: " + ", ".join(rec["live"]["imgsBroken"][:2]))
        if rec.get("screen") and should: probs.append(f"error text on screen: {rec['screen']}")
        sev = "High" if s5 or rec.get("pageerror") else "Medium" if (s4 and should) else "Low"
        add(case_id=cid + "-U", feature="Page loads clean", category="UI quality", steps=f"Open {url} as {role}; watch console, network, images", expected="No console errors, no failed API calls, no broken images, no error screen",
              actual="; ".join(probs) or "clean", status="FAIL" if probs else "PASS", severity=sev if probs else "", api_calls=calls, **base)
        ov = rec.get("mobileOverflowPx")
        if ov is not None:
            add(case_id=cid + "-M", feature="Mobile width 390px", category="responsive", steps=f"Open {url} as {role}; set the window to 390 x 844", expected="Nothing overflows sideways",
                  actual=f"page is {ov}px wider than the screen" if ov > 4 else "fits", status="FAIL" if ov > 4 else "PASS", severity="Medium" if ov > 4 else "", api_calls="",
                  **{**base, "screenshot": rec.get("shot", "").replace(".jpg", "-m.jpg")})
        slow = rec["ms"] > 8000
        add(case_id=cid + "-P", feature="Page load time", category="performance", steps=f"Open {url} as {role} (cold, desktop)", expected="Loaded and quiet within 8 s",
              actual=f"{rec['ms']} ms, {len(api)} API calls" + ("; network never went quiet in 15 s" if rec.get("slow") else ""), status="FAIL" if slow else "PASS", severity="Low" if slow else "", api_calls=f"{len(api)} calls", **base)


if __name__ == "__main__":
    for r in sys.argv[1:]:
        main(r)
