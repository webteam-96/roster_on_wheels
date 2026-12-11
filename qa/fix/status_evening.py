"""Evening results of 11 Dec laid over qa/fix/status.json (run after build_status.py, before build_bugs.py)."""
import json
from pathlib import Path
p = Path(__file__).resolve().parent / "status.json"
d = json.loads(p.read_text(encoding="utf-8"))
SLOW = "Measured on a local copy: 8 to 14 small data calls, no repeats, slowest 39 ms. The page is slow only on the test server."
O = {
    "BUG-318": ("fixed", "The counts screen no longer builds the whole emailed report: 3568 ms to about 200 ms, same answer."),
    "BUG-290": ("fixed", "The page loaded everything twice and re-asked for sync status on every redraw: 84 data calls to 47."),
    "BUG-352": ("fixed", "District dashboard tabs loaded twice on a fresh open: 42 data calls to 27."),
    "BUG-158": ("fixed", "The district site address now reads the same saved setting as club sites."),
    "BUG-089": ("not a bug", "The test script unticked 'Include non-synced clubs', which is ticked when the page opens. The page is correct."),
    "BUG-111": ("not a bug", "This address redirects everyone to Global Search (3 Dec), so no role can open it. The width was measured on an error page."),
    **{b: ("server or data", SLOW) for b in ("BUG-270", "BUG-288", "BUG-314", "BUG-325", "BUG-335", "BUG-355", "BUG-356", "BUG-357", "BUG-358")},
}
for k, (s, n) in O.items():
    assert k in d, k
    d[k] = {"state": s, "note": n, "source": "perf.md" if k != "BUG-158" else "missing-files.md"}
p.write_text(json.dumps(d, indent=1, ensure_ascii=False), encoding="utf-8")
import collections; print(collections.Counter(v["state"] for v in d.values()))
