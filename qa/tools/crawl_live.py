"""Live crawl of every admin route in qa/inventory.json as one role, desktop 1440 + mobile 390.

usage: python qa/tools/crawl_live.py <role> [only=/a,/b] [limit=N]
       role: super_admin | district_admin | club_admin | ag | anon   (login from qa/.env; `ag` uses QAAG_* when set)

Per route it records: final URL, load ms, every /api call (method, path, status), console errors, page errors, error
text on screen, visible buttons / links / inputs (the live action inventory), mobile overflow, and two screenshots.
Read-only: it opens pages and reads them, it never clicks a button.
Output: qa/evidence/crawl/<role>.json, screenshots qa/evidence/crawl/<role>/<slug>.jpg and <slug>-m.jpg,
network log qa/evidence/network/crawl-<role>.jsonl
"""
import json, re, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).parent))
from qaenv import BASE, ROOT, ENV, creds

role = sys.argv[1]
opts = dict(a.split("=", 1) for a in sys.argv[2:])
ADMIN = BASE + "/admin"
OUT = ROOT / "qa" / "evidence" / "crawl"
SHOTS = OUT / role
SHOTS.mkdir(parents=True, exist_ok=True)
NET = open(ROOT / "qa" / "evidence" / "network" / f"crawl-{role}.jsonl", "a" if "resume" in opts else "w", encoding="utf-8")
ERROR_TEXT = re.compile(r"something went wrong|application error|unhandled runtime error|page not found|not available|access denied|no access|not authorized|forbidden", re.I)
inv = json.loads((ROOT / "qa" / "inventory.json").read_text(encoding="utf-8"))

# ids the role owns (from qa/.env after first login; see qa/inventory.md "Test accounts")
CLUB = opts.get("club", "1")  # 1 = Thane City View (owner, 10 Dec); 31753 = ROW Test Club
IDS = dict(clubs=CLUB, districts="1", zones="1", members="2059")


def slug(u):
    return re.sub(r"\W+", "_", u).strip("_")[:150] or "root"


def fill(route, found):
    """/clubs/[id]/x -> /clubs/31753/x; other [params] from links seen while crawling (longest known match)."""
    segs = route.strip("/").split("/")
    out = []
    for i, s in enumerate(segs):
        if s.startswith("["):
            key = segs[i - 1] if i else ""
            if s in ("[id]", "[clubId]", "[districtId]") and (key in IDS or s != "[id]"):
                out.append(IDS.get(key) or IDS["clubs" if s == "[clubId]" else "districts"])
                continue
            rx = re.compile("^/" + "".join(re.escape(x) + "/" for x in out) + "([^/?#]+)(?:[/?#]|$)")
            hit = next((m.group(1) for h in sorted(found) for m in [rx.match(h)] if m and m.group(1) not in ("add", "new", "edit", "v2")), None)
            if not hit:
                return None
            out.append(hit)
        else:
            out.append(s)
    return "/" + "/".join(out)


def main():
    routes = [p["route"] for p in inv["pages"]]
    if role == "club_tcv":
        routes = [p["route"] for p in inv["pages"] if p["area"] == "club_admin"]
    if "only" in opts:
        routes = opts["only"].split(",")
    static = [r for r in routes if "[" not in r or fill(r, set())]
    dynamic = [r for r in routes if r not in static]
    results, found = [], set()
    if "resume" in opts and (OUT / f"{role}.json").exists():
        # keep finished pages, except club pages opened for a different club
        old = json.loads((OUT / f"{role}.json").read_text(encoding="utf-8"))
        results = [r for r in old if r.get("url") and not re.search(r"/clubs/(?!%s(/|$))" % CLUB, r["url"])]
        for r in results:
            for h in (r.get("live") or {}).get("links", []):
                if h and h.startswith("/admin/"):
                    found.add(h[len("/admin"):].split("?")[0].split("#")[0])
        done = {r["route"] for r in results}
        static = [r for r in static if r not in done]; dynamic = [r for r in dynamic if r not in done]
        print("resume:", len(results), "kept,", len(static) + len(dynamic), "to do", flush=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, ignore_https_errors=True)
        page = ctx.new_page()
        if role != "anon":
            # club_tcv = Thane City View's club dashboard, entered the owner's way: Super Admin > Global Search > Open
            email, password = (ENV["QA_AG1_EMAIL"], ENV["QA_AG1_PASSWORD"]) if role == "ag" else creds("super_admin" if role == "club_tcv" else role)
            page.goto(ADMIN + "/login", wait_until="networkidle", timeout=120000)
            page.fill('input[type="email"]', email)
            page.fill('input[type="password"]', password)
            page.click('button[type="submit"]')
            page.wait_for_url(lambda u: "/login" not in u, timeout=45000)
            page.wait_for_load_state("networkidle", timeout=30000)
            print("signed in ->", page.url.replace(BASE, ""), flush=True)
            if role == "club_tcv":
                from ui import open_club
                open_club(page)
                print("opened club ->", page.url.replace(BASE, ""), flush=True)

        def visit(route, url):
            rec = {"route": route, "url": url, "role": role, "api": [], "console": [], "pageerror": [], "assets": []}

            def on_resp(r):
                u = r.url
                if "/api/" in u and u.startswith(BASE):
                    path = u[len(BASE):]
                    rec["api"].append({"m": r.request.method, "p": path.split("?")[0], "s": r.status})
                    NET.write(json.dumps({"route": route, "role": role, "method": r.request.method, "url": path, "status": r.status}) + "\n")
                elif r.status >= 400:
                    rec["assets"].append(f"{r.status} {u[:200]}")
            on_console = lambda m: m.type == "error" and rec["console"].append(m.text[:300])
            on_error = lambda e: rec["pageerror"].append(str(e)[:300])
            page.on("response", on_resp); page.on("console", on_console); page.on("pageerror", on_error)
            t = time.time()
            try:
                page.goto(ADMIN + url, wait_until="domcontentloaded", timeout=60000)
                try:
                    page.wait_for_load_state("networkidle", timeout=15000)
                except Exception:
                    rec["slow"] = True
            except Exception as e:
                rec["pageerror"].append("navigation: " + str(e)[:200])
            rec["ms"] = int((time.time() - t) * 1000)
            try:
                rec["final"] = page.url.replace(ADMIN, "") or "/"
                body = page.inner_text("body")[:20000]
                m = ERROR_TEXT.search(body)
                rec["screen"] = m.group(0) if m else ""
                rec["title"] = (page.locator("h1, h2").first.inner_text(timeout=1000) if page.locator("h1, h2").count() else "")[:80]
                rec["live"] = page.evaluate("""() => {
                  const vis = e => !!(e.offsetWidth || e.offsetHeight);
                  const txt = e => (e.innerText || e.getAttribute('aria-label') || e.title || e.value || '').trim().replace(/\\s+/g,' ').slice(0,50);
                  const main = document.querySelector('main') || document.body;
                  return {
                    buttons: [...main.querySelectorAll('button,[role=button],input[type=submit]')].filter(vis).map(txt).filter(Boolean),
                    links: [...document.querySelectorAll('a[href]')].filter(vis).map(a => a.getAttribute('href')),
                    inputs: [...main.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(vis).map(e => (e.type||e.tagName.toLowerCase())+':'+(e.name||e.id||e.placeholder||e.getAttribute('aria-label')||'')),
                    tabs: [...main.querySelectorAll('[role=tab]')].filter(vis).map(txt),
                    tables: main.querySelectorAll('table').length,
                    skeletons: document.querySelectorAll('[class*=skeleton i],[class*=animate-pulse]').length,
                    imgsBroken: [...document.images].filter(i => i.complete && !i.naturalWidth && vis(i)).map(i => i.src.slice(0,160)),
                  }}""")
                for h in rec["live"]["links"]:
                    if h and h.startswith("/admin/"):
                        found.add(h[len("/admin"):].split("?")[0].split("#")[0])
                page.screenshot(path=str(SHOTS / (slug(url) + ".jpg")), type="jpeg", quality=45)
                page.set_viewport_size({"width": 390, "height": 844})
                page.wait_for_timeout(350)
                rec["mobileOverflowPx"] = page.evaluate("Math.max(0, document.documentElement.scrollWidth - window.innerWidth)")
                page.screenshot(path=str(SHOTS / (slug(url) + "-m.jpg")), type="jpeg", quality=45)
                page.set_viewport_size({"width": 1440, "height": 900})
            except Exception as e:
                rec["pageerror"].append("inspect: " + str(e)[:200])
            page.remove_listener("response", on_resp); page.remove_listener("console", on_console); page.remove_listener("pageerror", on_error)
            rec["shot"] = f"qa/evidence/crawl/{role}/{slug(url)}.jpg"
            bad = [a for a in rec["api"] if a["s"] >= 400]
            print(("FAIL " if (bad or rec["pageerror"] or rec["screen"]) else "ok   ") + url + (" -> " + rec.get("final", "") if rec.get("final") != url else ""), flush=True)
            results.append(rec)
            if len(results) % 25 == 0:
                (OUT / f"{role}.json").write_text(json.dumps(results), encoding="utf-8")
            # signed out by the app mid-crawl (session expiry / 401): stop rather than record 500 false denials
            if role != "anon" and rec.get("final", "").startswith("/login") and not url.startswith("/login") and len(results) > 3 and all(r.get("final", "").startswith("/login") for r in results[-3:]):
                raise SystemExit("signed out mid-crawl at " + url)

        todo = [(r, fill(r, set())) for r in static][: int(opts.get("limit", 10 ** 6))]
        for r, u in todo:
            visit(r, u)
        if "limit" not in opts:
            for r in dynamic:
                u = fill(r, found)
                if u:
                    visit(r, u)
                else:
                    results.append({"route": r, "role": role, "url": None, "blocked": "no record of this kind is linked from any page this role can open, so there is no id to open the page with"})
        browser.close()
    (OUT / f"{role}.json").write_text(json.dumps(results), encoding="utf-8")
    print(f"{role}: {len(results)} routes -> qa/evidence/crawl/{role}.json")


if __name__ == "__main__":
    main()
