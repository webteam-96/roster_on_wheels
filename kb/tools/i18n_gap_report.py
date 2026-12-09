"""Lists UI text that has no glossary translation yet (web admin + app), for the next glossary batch.

    python -I kb/tools/i18n_gap_report.py <out_dir> [since=2026-11-17]

Web: JSX text and label/title/placeholder/toast literals in admin files changed since <since> (git log), not in
ui-labels-*.json. App: strings tool/gen_ui_strings.py would list today (run here into <out_dir>, the app's own
ui_strings.g.dart is not touched), minus the glossary, minus code fragments and run-time sentence pieces (lower-case or
punctuation start). Writes web_gap.json ({text: [files]}), web_gap_short.json (one to four words) and app_gap.json.
Heuristic: it finds candidates, a person decides; names and data in JSX show up too.
"""
import json, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(sys.argv[1])
SINCE = sys.argv[2] if len(sys.argv) > 2 else '2026-11-17'
sys.path.insert(0, str(ROOT / 'row/database/translations'))
from review import load  # noqa: E402

OUT.mkdir(parents=True, exist_ok=True)
gl = set(load())
BS = chr(92)

files = subprocess.run(['git', '-C', str(ROOT), 'log', f'--since={SINCE}', '--name-only', '--format=', '--', 'row/admin/src'],
                       capture_output=True, text=True).stdout.split()
files = sorted({f for f in files if f.endswith(('.tsx', '.ts')) and '.test.' not in f and (ROOT / f).exists()})
JSX = re.compile(r'>\s*([A-Z][^<>{}\n]*?[a-z.?!:)][^<>{}\n]*?)\s*<')
LIT = re.compile(r'''(?:label|title|placeholder|description|hint|message|text|aria-label|heading|subtitle|empty|error|success|toast\.\w+|setError|setMsg|setMessage|notify|confirm|alert)\s*[:=(]\s*\{?\s*["'`]([A-Z][^"'`\n{}$]{1,200})["'`]''')
web = {}
for f in files:
    s = (ROOT / f).read_text(encoding='utf-8', errors='ignore')
    for m in JSX.findall(s) + LIT.findall(s):
        t = re.sub(r'\s+', ' ', m.strip()).replace('&apos;', "'").replace('&quot;', '"').replace('&amp;', '&')
        if len(t) < 2 or not re.search(r'[a-z]{2}', t) or t in gl or re.search(r'[=;]|=>|&&|\|\||^\w+\.\w+', t):
            continue
        web.setdefault(t, set()).add(f.split('/src/')[-1])
web = {k: sorted(v) for k, v in sorted(web.items())}
short = [k for k in web if len(k.split()) <= 4 and not re.search(r'\d{3}|@|/|\.\w{2,4}$|^[A-Z_]+$', k)]

gen = (ROOT / 'row/mobile/tool/gen_ui_strings.py').read_text(encoding='utf-8')
out_dart = OUT / 'ui_strings_now.g.dart'
gen = re.sub(r'^ROOT = .*$', lambda _: f"ROOT = __import__('pathlib').Path({(ROOT / 'row/mobile').as_posix()!r})", gen, flags=re.M)
gen = re.sub(r'^OUT = .*$', lambda _: f"OUT = __import__('pathlib').Path({out_dart.as_posix()!r})", gen, flags=re.M)
exec(compile(gen, 'gen_ui_strings.py', 'exec'), {'__name__': '__main__'})
PAT = re.compile(r"^  '((?:[^'" + BS * 2 + r"]|" + BS * 2 + r".)*)',$", re.M)
un = lambda s: s.replace(BS + "'", "'").replace(BS + 'n', '\n').replace(BS + '$', '$').replace(BS * 2, BS)
code = re.compile(r"[(){};=\[\]<>|&]|\$|^\s|\s$|^[a-z_]+[A-Z]\w*$|^[a-z0-9_.\-/]+$|^\W+$|https?:|\.dart|^#|^[a-z,.]")
app = sorted(u for u in map(un, PAT.findall(out_dart.read_text(encoding='utf-8')))
             if u not in gl and re.search(r'[A-Za-z]{2}', u) and not code.search(u))

for name, data in (('web_gap.json', web), ('web_gap_short.json', short), ('app_gap.json', app)):
    (OUT / name).write_text(json.dumps(data, ensure_ascii=False, indent=0), encoding='utf-8')
print(f'web: {len(files)} files, {len(web)} candidates ({len(short)} of one to four words); app: {len(app)} candidates')
