"""Phase 1 inventory, built from the code (no guessing). Writes qa/inventory.json + qa/inventory.md.

usage: python -I qa/tools/build_inventory.py        (run from the repo root)

Sources: row/api/Controllers (endpoints, auth attributes, in-code guards), row/api/Program.cs (jobs),
row/workers, row/admin/src/app (pages, forms, actions, API calls), nav.ts files (menus), row/database/schema.sql.
The live crawl (qa/tools/crawl_live.py) adds `live` to each route afterwards.
"""
import json, os, re, sys
from collections import defaultdict, Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
API = ROOT / "row" / "api"
ADMIN = ROOT / "row" / "admin" / "src"
APP = ADMIN / "app"
OUT = ROOT / "qa"

# ---------------------------------------------------------------- API endpoints
CLASS = re.compile(r"\bclass\s+(\w+?)(?:Controller)?\s*(?::|\(|$|\{)")
ATTR_ROUTE = re.compile(r'\[Route\("([^"]*)"\)\]')
ATTR_VERB = re.compile(r'\[Http(Get|Post|Put|Delete|Patch)(?:\("([^"]*)"[^)]*\))?\]')
METHOD = re.compile(r"^\s*public\s+(?:async\s+)?(?:virtual\s+)?[\w<>\[\],\s\.?()]+?\s+(\w+)\s*\(")
GUARD = re.compile(r"\b((?:Is|Can|Require|Ensure|Has|Assert|Check)[A-Z]\w*)\s*\(")
GUARD2 = re.compile(r"(?:_guard|_access|_scope|UserPermissionHelper|_permissions?)\.(\w+)\s*\(")
SCOPEWORD = re.compile(r"\b(clubId|districtId|zoneId|memberId|tenantId)\b", re.I)


def join(prefix, tmpl):
    if tmpl.startswith("~/") or tmpl.startswith("/"):
        return tmpl.lstrip("~").lstrip("/")
    return "/".join(x for x in (prefix.strip("/"), tmpl.strip("/")) if x)


def endpoints():
    out = []
    for f in sorted((API / "Controllers").rglob("*.cs")) + sorted((API / "Privacy").rglob("*Controller.cs")):
        lines = f.read_text(encoding="utf-8-sig", errors="replace").splitlines()
        ctrl, prefixes, cls_auth, cls_anon, cls_rate = None, [""], False, False, None
        pend = {"routes": [], "verbs": [], "auth": None, "anon": False, "rate": None, "attrs": []}

        def reset():
            pend.update(routes=[], verbs=[], auth=None, anon=False, rate=None, attrs=[])

        i = 0
        while i < len(lines):
            line = lines[i]
            s = line.strip()
            if s.startswith("["):
                pend["routes"] += ATTR_ROUTE.findall(s)
                pend["verbs"] += [(v.upper(), t) for v, t in ATTR_VERB.findall(s)]
                m = re.search(r"\[Authorize(?:\(([^)]*)\))?\]", s)
                if m:
                    pend["auth"] = m.group(1) or "any"
                if "[AllowAnonymous]" in s:
                    pend["anon"] = True
                m = re.search(r'\[EnableRateLimiting\("([^"]+)"\)\]', s)
                if m:
                    pend["rate"] = m.group(1)
                pend["attrs"].append(s)
            m = CLASS.search(line) if re.search(r"\bclass\b", line) and "Controller" in line else None
            if m and not s.startswith("//"):
                ctrl = m.group(1)
                prefixes = [p.replace("[controller]", ctrl) for p in pend["routes"]] or [""]
                cls_auth, cls_anon, cls_rate = pend["auth"], pend["anon"], pend["rate"]
                reset()
                i += 1
                continue
            mm = METHOD.match(line)
            if ctrl and mm and not s.startswith("["):
                if pend["verbs"]:
                    # method body: from here to the matching close brace
                    depth, body, j, started = 0, [], i, False
                    while j < len(lines):
                        body.append(lines[j])
                        depth += lines[j].count("{") - lines[j].count("}")
                        if "{" in lines[j]:
                            started = True
                        if started and depth <= 0:
                            break
                        if not started and lines[j].rstrip().endswith(";"):
                            break  # expression-bodied
                        j += 1
                    text = "\n".join(body)
                    sig = text.split("{", 1)[0]
                    guards = sorted(set(GUARD.findall(text)) | {"guard." + g for g in GUARD2.findall(text)})
                    dto = re.findall(r"\[FromBody\]\s*([\w<>\.\[\]?]+)", sig)
                    form = "[FromForm]" in sig or "IFormFile" in text
                    auth = "anonymous" if (pend["anon"] or (not pend["auth"] and not cls_auth)) and not (pend["auth"]) else (pend["auth"] or cls_auth)
                    if cls_anon and not pend["auth"]:
                        auth = "anonymous"
                    for verb, tmpl in pend["verbs"]:
                        tmpls = [tmpl] if tmpl or not pend["routes"] else pend["routes"]
                        for t in tmpls:
                            for p in prefixes:
                                path = "/" + join(p, t)
                                out.append({
                                    "id": f"{verb} {path}",
                                    "verb": verb, "path": path, "controller": ctrl, "action": mm.group(1),
                                    "file": str(f.relative_to(ROOT)).replace("\\", "/"), "line": i + 1,
                                    "auth": auth, "rateLimit": pend["rate"] or cls_rate,
                                    "guards": guards, "requestDto": dto[0] if dto else None, "upload": form,
                                    "idParams": re.findall(r"\{(\w+)", path),
                                    "scopeArgs": sorted(set(x for x in SCOPEWORD.findall(sig))),
                                    "returnsFile": bool(re.search(r"\bFile\(|FileContentResult|FileStreamResult|PhysicalFile", text)),
                                })
                reset()
            i += 1
    seen, uniq = set(), []
    for e in out:
        if e["id"] not in seen:
            seen.add(e["id"])
            uniq.append(e)
    return uniq


SA = re.compile(r"SuperAdmin|Platform|IsSa\b|Developer", re.I)


def expected(e):
    """Expected ALLOW / DENY / SCOPED per role, derived from the code (attributes + guard helper names + route)."""
    p, g = e["path"].lower(), " ".join(e["guards"])
    if e["auth"] == "anonymous":
        return dict(anon="ALLOW", member="ALLOW", club_admin="ALLOW", ag="ALLOW", district_admin="ALLOW", super_admin="ALLOW", basis="AllowAnonymous / no [Authorize]")
    sa_only = bool(re.search(r"IsSuperAdmin\b|RequireSuperAdmin|EnsureSuperAdmin|IsPlatformAdmin", g)) and not re.search(r"OrAdmin|OrDistrict|OrClub|Can[A-Z]", g)
    scoped = bool(e["idParams"] or e["scopeArgs"])
    val = "SCOPED" if scoped else "ALLOW"
    r = dict(anon="DENY", member=val, club_admin=val, ag=val, district_admin=val, super_admin="ALLOW")
    basis = "[Authorize]" + (" + guards: " + ", ".join(e["guards"]) if e["guards"] else "")
    if sa_only:
        r.update(member="DENY", club_admin="DENY", ag="DENY", district_admin="DENY")
        basis += " (Super Admin only)"
    elif re.search(r"/ag[-/]", p):
        r.update(member="DENY", club_admin="DENY", district_admin="DENY", ag="SCOPED")
    elif re.search(r"CanManageDistrict|IsDistrictAdmin|RequireDistrict", g) and not re.search(r"Club", g):
        r.update(member="DENY", club_admin="DENY", ag="DENY", district_admin="SCOPED")
    elif e["verb"] != "GET" and re.search(r"Admin|CanManage|CanEdit|CanWrite", g):
        r.update(member="DENY")
    r["basis"] = basis
    return r


# ---------------------------------------------------------------- admin: api.ts functions -> endpoints
CALL = re.compile(r"\b(?:api|publicApi|apiClient|axios|client|http)\.(get|post|put|delete|patch)\s*(?:<[^()]{0,120}?>)?\(\s*([`\"'])(.+?)\2", re.S)
FN = re.compile(r"^export\s+(?:async\s+)?(?:function\s+(\w+)|const\s+(\w+)\s*=)", re.M)


def norm_path(p):
    p = re.sub(r"\$\{[^}]*\}", "{}", p).split("?")[0]
    p = re.sub(r"\{[^}]*\}", "{}", p)
    return p.rstrip("/").lower()


class EpIndex:
    """Exact match first; else a client path whose ${...} parts stand for any one segment (scope = clubs / districts)."""
    def __init__(self, eps):
        self.exact = {(e["verb"], norm_path(e["path"])): e["id"] for e in eps}
        self.by_verb = {}
        for e in eps:
            self.by_verb.setdefault((e["verb"], norm_path(e["path"]).count("/")), []).append((norm_path(e["path"]).split("/"), e["id"]))

    def get(self, key):
        verb, path = key
        if key in self.exact:
            return self.exact[key]
        segs = re.sub(r"{}[^/]*|[^/]*{}", "{}", path).split("/")
        for esegs, eid in self.by_verb.get((verb, path.count("/")), []):
            if all(a == b or a == "{}" or (b == "{}" and False) for a, b in zip(segs, esegs)):
                return eid
        return None


def api_functions():
    fns = {}
    for f in (ADMIN / "services").glob("*.ts"):
        t = f.read_text(encoding="utf-8", errors="replace")
        marks = [(m.start(), m.group(1) or m.group(2)) for m in FN.finditer(t)]
        # helpers that only build a path: const donationBase = (s, id) => `/api/...`
        helpers = {}
        for hm in re.finditer(r"^(?:export\s+)?(?:const|function)\s+(\w+)\s*=?\s*\([^)]*\)[^\n]*\n?[^\n]*", t, re.M):
            lit = re.findall(r"[`\"'](/api/[^`\"']*)[`\"']", hm.group(0))
            if lit and not re.search(r"\bapi\.", hm.group(0)):
                helpers[hm.group(1)] = lit
        for k, (pos, name) in enumerate(marks):
            end = marks[k + 1][0] if k + 1 < len(marks) else len(t)
            body = t[pos:end]
            calls = [(v.upper(), p) for v, _, p in CALL.findall(body) if p.startswith("/")]
            for v, h, rest in re.findall(r"\bapi\.(get|post|put|delete|patch)\s*(?:<[^()]{0,120}?>)?\(\s*`?\$?\{?(\w+)\([^)]*\)\}?([^`,)]*)", body):
                for hp in helpers.get(h, []):
                    calls.append((v.upper(), hp + rest))
            if calls:
                fns[name] = calls
    return fns


# ---------------------------------------------------------------- admin: pages
IMPORT = re.compile(r"import\s+(?:type\s+)?([\s\S]*?)\s+from\s+[\"']([^\"']+)[\"']")
DYN = re.compile(r"(?:dynamic|lazy)\(\s*\(\)\s*=>\s*import\([\"']([^\"']+)[\"']\)")


def resolve(spec, frm):
    base = ADMIN / spec[2:] if spec.startswith("@/") else (frm.parent / spec if spec.startswith(".") else None)
    if base is None:
        return None
    for c in (base, base.with_suffix(".tsx"), base.with_suffix(".ts"), base / "index.tsx", base / "index.ts"):
        if c.is_file():
            return c
    for ext in (".tsx", ".ts"):
        c = Path(str(base) + ext)
        if c.is_file():
            return c
    return None


_cache = {}


def parse(f):
    if f in _cache:
        return _cache[f]
    t = f.read_text(encoding="utf-8", errors="replace")
    deps, names = [], set()
    for clause, spec in IMPORT.findall(t):
        if spec.startswith("@/services"):
            names |= set(re.findall(r"\b(\w+)\b", clause.split("}")[0].split("{")[-1])) if "{" in clause else set()
        r = resolve(spec, f)
        if r and "services" not in r.parts:
            deps.append(r)
    for spec in DYN.findall(t):
        r = resolve(spec, f)
        if r:
            deps.append(r)
    _cache[f] = (t, deps, names)
    return _cache[f]


def text_of(tag_inner):
    s = tag_inner.split("}>")[-1]
    s = re.sub(r"<[^>]+>", " ", s)
    s = re.sub(r"\{t\(\s*[\"'`]([^\"'`]+)[\"'`][^}]*\}", r"\1", s)
    s = re.sub(r"\{[^}]*\}", " ", s)
    return re.sub(r"\s+", " ", s).strip()[:60]


def ui_items(t):
    actions, fields = [], []
    for m in re.finditer(r"<(button|Button|IconButton|PrimaryButton|SecondaryButton|ActionButton)\b([^>]*?)(/>|>([\s\S]{0,400}?)</\1>)", t):
        attrs, inner = m.group(2), m.group(4) or ""
        label = text_of(inner) or (re.search(r'(?:aria-label|title|label)=\{?["\']([^"\']+)', attrs) or [None, ""])[1]
        if not label:
            h = re.search(r"onClick=\{(?:\(\)\s*=>\s*)?(\w+)", attrs)
            label = h.group(1) if h else "(icon button)"
        actions.append({"kind": "submit" if 'type="submit"' in attrs else "button", "label": label})
    for m in re.finditer(r"<(Link|a)\b([^>]*?)>([\s\S]{0,200}?)</\1>", t):
        href = re.search(r'href=\{?[`"\']([^`"\']+)', m.group(2))
        actions.append({"kind": "link", "label": text_of(m.group(3)) or "(link)", "href": href.group(1) if href else None})
    for kind, pat in (("tab", r"<(?:Tab|TabsTrigger|PillTab)\b[^>]*>([\s\S]{0,120}?)</"), ("menu-item", r"<(?:DropdownMenuItem|MenuItem)\b[^>]*>([\s\S]{0,160}?)</")):
        for m in re.finditer(pat, t):
            actions.append({"kind": kind, "label": text_of(m.group(1)) or f"({kind})"})
    for m in re.finditer(r"<(Switch|Toggle|Checkbox)\b([^>]*)", t):
        lab = re.search(r'(?:aria-label|label|name|id)=\{?["\']([^"\']+)', m.group(2))
        actions.append({"kind": "toggle", "label": lab.group(1) if lab else "(toggle)"})
    for m in re.finditer(r"<(input|Input|textarea|Textarea|select|Select|DatePicker|DateInput|PhoneInput|FileInput|RichTextEditor|Combobox|TimezoneSelect|CountrySelect)\b([^>]*?)/?>", t):
        a = m.group(2)
        g = lambda k: (re.search(k + r'=\{?["\']([^"\']+)', a) or [None, None])[1]
        typ = g("type") or {"textarea": "textarea", "select": "select"}.get(m.group(1).lower(), m.group(1).lower())
        if typ in ("hidden",):
            continue
        if typ in ("checkbox", "radio"):
            actions.append({"kind": "toggle", "label": g("name") or g("aria-label") or g("id") or f"({typ})"})
            continue
        vm = re.search(r"value=\{([\w\.\?\[\]]+)\}", a)
        name = g("name") or g("id") or g("aria-label") or g("placeholder") or (vm.group(1).split(".")[-1] if vm else None) or "(unnamed)"
        fields.append({"name": name, "type": typ, "required": bool(re.search(r"\brequired\b", a)),
                       "maxLength": (re.search(r"maxLength=\{?[\"']?(\d+)", a) or [None, None])[1],
                       "min": (re.search(r"\bmin=\{?[\"']?([\w\-\.]+)", a) or [None, None])[1],
                       "max": (re.search(r"\bmax=\{?[\"']?([\w\-\.]+)", a) or [None, None])[1],
                       "accept": g("accept"), "pattern": g("pattern")})
    return actions, fields


AREA = [("/admin", "super_admin"), ("/settings", "super_admin"), ("/district-admin-dashboard", "district_admin"), ("/districts", "district_admin"),
        ("/zones", "super_admin"), ("/ag-dashboard", "ag"), ("/ag-reports", "ag"), ("/club-admin-dashboard", "club_admin"),
        ("/clubs", "club_admin"), ("/members", "club_admin"), ("/account", "member")]
PUBLIC = ("/login", "/forgot-password", "/reset-password", "/register", "/invite", "/privacy-policy", "/terms-and-conditions", "/cookies",
          "/data-processing-agreement", "/refunds-and-cancellations", "/unsubscribe", "/pay", "/public", "/e", "/sso", "/exec-signin", "/badge", "/report", "/doc")


def pages(fns, ep_index):
    all_pages = sorted(APP.rglob("page.tsx"))
    # shared chrome = files reached by more than 25% of pages; listed once, not repeated on every page
    reach = {}
    for p in all_pages:
        seen, stack = set(), [(p, 0)]
        while stack:
            f, d = stack.pop()
            if f in seen or d > 5:
                continue
            seen.add(f)
            for dep in parse(f)[1]:
                stack.append((dep, d + 1))
        # layouts on the way up are chrome, not page content
        reach[p] = seen
    cnt = Counter(f for s in reach.values() for f in s)
    shared = {f for f, n in cnt.items() if n > len(all_pages) * 0.25}
    out = []
    for p in all_pages:
        segs = [s for s in p.parent.relative_to(APP).parts if not (s.startswith("(") and s.endswith(")"))]
        route = "/" + "/".join(segs)
        files = sorted(f for f in reach[p] if f not in shared)
        text = "\n".join(parse(f)[0] for f in files)
        names = set().union(*[parse(f)[2] for f in files]) if files else set()
        calls = []
        for n in sorted(names):
            for verb, path in fns.get(n, []):
                calls.append({"fn": n, "verb": verb, "path": path, "endpoint": ep_index.get((verb, norm_path(path)))})
        for v, _, path in CALL.findall(text):
            if path.startswith("/"):
                calls.append({"fn": "(inline)", "verb": v.upper(), "path": path, "endpoint": ep_index.get((v.upper(), norm_path(path)))})
        actions, fields = ui_items(text)
        area = next((r for pre, r in AREA if route == pre or route.startswith(pre + "/")), None)
        public = "(site)" in p.parts or route == "/" or any(route == x or route.startswith(x + "/") for x in PUBLIC)
        out.append({
            "id": route, "route": route, "file": str(p.relative_to(ROOT)).replace("\\", "/"),
            "params": [s for s in segs if s.startswith("[")], "area": "public" if public else (area or "signed_in"),
            "module": module_of(route), "componentFiles": len(files),
            "actions": actions, "fields": fields,
            "forms": len(re.findall(r"<form\b|onSubmit=|handleSubmit\(", text)),
            "tables": len(re.findall(r"<table\b|<Table\b|<DataTable\b|<DataGrid\b", text)),
            "hasSearch": bool(re.search(r"search", text, re.I)), "hasPagination": bool(re.search(r"pageSize|Pagination|page\s*[+-]\s*1", text)),
            "hasSort": bool(re.search(r"sortBy|sortKey|onSort|sortDir", text)),
            "exports": sorted(set(x.lower() for x in re.findall(r"\b(csv|xlsx|excel|pdf|print)\b", text, re.I)))[:5] if re.search(r"export|download|print", text, re.I) else [],
            "modals": len(re.findall(r"<(?:Dialog|Modal|Drawer|Sheet|ConfirmDialog)\b", text)),
            "uploads": len(re.findall(r'type="file"|<FileInput|FormData\(', text)),
            "roleChecks": sorted(set(re.findall(r"\b(isSuperAdmin|isDistrictAdmin|isClubAdmin|isAg|isAdmin|hasRole|canEdit|canManage\w*|isMemberOnly)\b", text))),
            "apiCalls": dedupe(calls),
        })
    return out, sorted(str(f.relative_to(ROOT)).replace("\\", "/") for f in shared)


def dedupe(calls):
    seen, out = set(), []
    for c in calls:
        k = (c["verb"], c["path"])
        if k not in seen:
            seen.add(k)
            out.append(c)
    return out


def module_of(route):
    s = [x for x in route.split("/") if x and not x.startswith("[")]
    if not s:
        return "home"
    if s[0] in ("club-admin-dashboard", "district-admin-dashboard", "ag-dashboard", "clubs", "districts", "admin", "settings", "zones", "members", "account", "public"):
        return (s[1] if len(s) > 1 else s[0])
    return s[0]


def navs():
    out = {}
    for role, f in (("club_admin", APP / "club-admin-dashboard/nav.ts"), ("district_admin", APP / "district-admin-dashboard/nav.ts"), ("ag", APP / "ag-dashboard/nav.ts")):
        t = f.read_text(encoding="utf-8")
        base = dict(re.findall(r'const (\w+) = "([^"]+)"', t))
        items = []
        for o in t.splitlines():
            if o.strip().startswith("//"):
                continue
            to = re.search(r"to:\s*[`\"']([^`\"']+)", o)
            lab = re.search(r'label:\s*"([^"]+)"', o)
            if not (to and lab):
                continue
            href = re.sub(r"\$\{(\w+)\}", lambda k: base.get(k.group(1), "{" + k.group(1) + "}"), to.group(1))
            items.append({"label": lab.group(1), "to": href, "section": (re.search(r'section:\s*"([^"]+)"', o) or [None, None])[1],
                          "moduleKey": (re.search(r'moduleKey:\s*"([^"]+)"', o) or [None, None])[1],
                          "defaultOff": "defaultOff: true" in o, "feature": (re.search(r'feature:\s*"([^"]+)"', o) or [None, None])[1]})
        out[role] = items
    s = (APP / "settings/page.tsx").read_text(encoding="utf-8")
    out["super_admin"] = [{"label": a, "to": b, "section": None, "moduleKey": None, "defaultOff": False, "feature": None}
                          for a, b in re.findall(r'title:\s*"([^"]+)"[\s\S]{0,700}?href:\s*"([^"]+)"', s)]
    return out


def jobs():
    t = (API / "Program.cs").read_text(encoding="utf-8-sig")
    out = [{"name": n.split(".")[-1], "kind": "api background service", "source": "row/api/Program.cs"} for n in sorted(set(re.findall(r"AddHostedService<([\w\.]+)>", t) + re.findall(r"GetRequiredService<(\w+BackgroundService)>", t)))]
    for d in sorted((ROOT / "row" / "workers").iterdir()):
        if d.is_dir():
            out.append({"name": d.name, "kind": "worker program", "source": f"row/workers/{d.name}"})
    return out


def tables():
    t = (ROOT / "row/database/schema.sql").read_text(encoding="utf-8", errors="replace")
    out = []
    for m in re.finditer(r"CREATE TABLE(?: IF NOT EXISTS)? `?(\w+)`? \(([\s\S]*?)\n\)", t):
        body = m.group(2)
        cols = re.findall(r"^\s*`(\w+)`", body, re.M)
        out.append({"name": m.group(1), "columns": len(cols), "indexes": len(re.findall(r"^\s*(?:UNIQUE )?KEY ", body, re.M)),
                    "tenantKeys": [c for c in cols if re.search(r"club_?id|district_?id|zone_?id|tenant", c, re.I)],
                    "softDelete": [c for c in cols if re.search(r"isdeleted|is_deleted|deleted_at|isactive|is_active", c, re.I)],
                    "foreignKeys": len(re.findall(r"FOREIGN KEY", body))})
    return out


def flags():
    out = set()
    for f in list((API / "Services").rglob("*.cs")) + [API / "Program.cs"]:
        t = f.read_text(encoding="utf-8-sig", errors="replace")
        out |= set(re.findall(r'GetValue(?:<bool>)?\(\s*"([\w:]+)"', t))
        out |= set(re.findall(r'Configuration\["([\w:]+)"\]', t))
    return sorted(out)


def main():
    eps = endpoints()
    for e in eps:
        e["expected"] = expected(e)
        e["kind"] = "webhook" if "webhook" in e["path"].lower() else ("upload" if e["upload"] else ("export" if e["returnsFile"] else "api"))
    ep_index = EpIndex(eps)
    fns = api_functions()
    pg, shared = pages(fns, ep_index)
    called = {c["endpoint"] for p in pg for c in p["apiCalls"] if c["endpoint"]}
    for e in eps:
        e["calledByAdmin"] = e["id"] in called
    inv = {
        "generatedFrom": "code", "roles": ["anon", "member", "club_admin", "ag", "district_admin", "super_admin"],
        "endpoints": eps, "pages": pg, "sharedComponents": shared, "nav": navs(), "jobs": jobs(),
        "webhooks": [e["id"] for e in eps if e["kind"] == "webhook"],
        "tables": tables(), "configFlags": flags(), "apiClientFunctions": len(fns),
    }
    mods = defaultdict(lambda: {"pages": 0, "actions": 0, "fields": 0, "endpoints": set()})
    for p in pg:
        m = mods[p["module"]]
        m["pages"] += 1; m["actions"] += len(p["actions"]); m["fields"] += len(p["fields"])
        m["endpoints"] |= {c["endpoint"] for c in p["apiCalls"] if c["endpoint"]}
    inv["modules"] = [{"name": k, "pages": v["pages"], "actions": v["actions"], "fields": v["fields"], "endpoints": len(v["endpoints"])} for k, v in sorted(mods.items())]
    inv["counts"] = {
        "routes": len(pg), "actions": sum(len(p["actions"]) for p in pg), "forms": sum(p["forms"] for p in pg),
        "fields": sum(len(p["fields"]) for p in pg), "tables": sum(p["tables"] for p in pg),
        "endpoints": len(eps), "controllers": len({e["controller"] for e in eps}), "roles": 6,
        "jobs": len(inv["jobs"]), "webhooks": len(inv["webhooks"]), "uploadEndpoints": sum(e["upload"] for e in eps),
        "exportEndpoints": sum(e["returnsFile"] for e in eps), "dbTables": len(inv["tables"]),
        "navItems": {k: len(v) for k, v in inv["nav"].items()}, "modules": len(inv["modules"]),
        "anonymousEndpoints": sum(e["auth"] == "anonymous" for e in eps), "endpointsNotCalledByAdmin": sum(not e["calledByAdmin"] for e in eps),
    }
    (OUT / "inventory.json").write_text(json.dumps(inv, indent=1), encoding="utf-8")
    print(json.dumps(inv["counts"], indent=1))


if __name__ == "__main__":
    main()
