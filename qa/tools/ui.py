"""Shared Playwright helpers for the UI tests: sign in as a role, record API calls, take evidence screenshots."""
import json, re, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).parent))
from qaenv import BASE, ROOT, ENV, creds
ADMIN = BASE + "/admin"
EVID = ROOT / "qa" / "evidence"


class Session:
    """One signed-in browser tab. s.api holds the /api calls since the last s.mark()."""
    def __init__(self, pw, role, email=None, password=None, mobile=False):
        self.role = role
        self.browser = pw.chromium.launch()
        self.ctx = self.browser.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900})
        self.page = self.ctx.new_page()
        self.api, self.console = [], []
        self.page.on("response", self._resp)
        self.page.on("console", lambda m: m.type == "error" and self.console.append(m.text[:200]))
        self.page.on("dialog", lambda d: d.accept())
        if role != "anon":
            e, p = (email, password) if email else creds(role)
            self.page.goto(ADMIN + "/login", wait_until="networkidle", timeout=120000)
            self.page.fill('input[type="email"]', e)
            self.page.fill('input[type="password"]', p)
            self.page.click('button[type="submit"]')
            self.page.wait_for_url(lambda u: "/login" not in u, timeout=45000)
            self.settle()

    def _resp(self, r):
        if "/api/" in r.url and r.url.startswith(BASE):
            self.api.append(f"{r.request.method} {r.url[len(BASE):].split('?')[0]} {r.status}")

    def mark(self):
        self.api.clear(); self.console.clear()

    def calls(self, writes_only=True):
        c = [a for a in self.api if not writes_only or not a.startswith("GET")]
        return "; ".join(c[-6:])

    def settle(self, ms=15000):
        try:
            self.page.wait_for_load_state("networkidle", timeout=ms)
        except Exception:
            pass

    def go(self, path):
        self.page.goto(ADMIN + path, wait_until="domcontentloaded", timeout=60000)
        self.settle()

    def shot(self, module, case_id):
        d = EVID / module
        d.mkdir(parents=True, exist_ok=True)
        self.page.screenshot(path=str(d / f"{case_id}.png"))
        return f"qa/evidence/{module}/{case_id}.png"

    def text(self):
        return self.page.inner_text("body")

    def form_dump(self):
        """Labels, inputs and buttons on screen, to learn a form before scripting it."""
        return self.page.evaluate("""() => {
          const vis = e => !!(e.offsetWidth || e.offsetHeight);
          const lab = e => { const id = e.id && document.querySelector(`label[for="${e.id}"]`); const w = e.closest('label'); const prev = e.closest('div')?.querySelector('label');
                             return ((id||w||prev)?.innerText || '').trim().slice(0,40); };
          return { inputs: [...document.querySelectorAll('main input:not([type=hidden]), main select, main textarea, main [role=combobox]')].filter(vis).map(e => ({tag: e.tagName.toLowerCase(), type: e.type, name: e.name, id: e.id, ph: e.placeholder, label: lab(e), req: e.required, max: e.maxLength > 0 ? e.maxLength : undefined, opts: e.tagName==='SELECT' ? [...e.options].slice(0,6).map(o=>o.text) : undefined})),
                   buttons: [...document.querySelectorAll('main button, main a[href]')].filter(vis).map(e => (e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,40)).filter(Boolean) }; }""")

    def close(self):
        self.browser.close()


def open_club(page, name="Thane City View"):
    """Super Admin > Global Search > search the club > Open: lands on that club's dashboard (owner's way in, 10 Dec)."""
    page.goto(ADMIN + "/settings/global-search", wait_until="domcontentloaded", timeout=60000)
    box = page.locator('input[type=search], input[placeholder*="earch" i]').first
    box.fill(name)
    btn = page.get_by_role("button", name=re.compile("Open .*" + re.escape(name))).first
    btn.wait_for(timeout=30000)
    btn.click()
    page.wait_for_url(lambda u: "/club-admin-dashboard" in u, timeout=45000)
    try:
        page.wait_for_load_state("networkidle", timeout=20000)
    except Exception:
        pass
