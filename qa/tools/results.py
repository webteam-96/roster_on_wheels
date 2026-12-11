"""Append-only writers for the ONE shared results file (qa/results.csv) and qa/created-records.json. File-locked so parallel runs do not clash."""
import csv, json, os, time
from pathlib import Path
Q = Path(__file__).resolve().parents[1]
COLS = ["case_id", "module", "feature", "route", "role", "category", "steps", "test_data", "expected", "actual", "status", "severity", "api_calls", "screenshot", "notes"]


def _locked(fn):
    lock = Q / ".results.lock"
    for _ in range(600):
        try:
            fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            break
        except (FileExistsError, PermissionError):  # PermissionError: Windows, while another writer deletes the lock
            time.sleep(0.05)
    else:
        raise RuntimeError("results lock stuck")
    try:
        return fn()
    finally:
        os.close(fd)
        for _ in range(100):
            try:
                os.remove(lock)
                break
            except PermissionError:
                time.sleep(0.02)


def add(**row):
    """status PASS / FAIL / BLOCKED; a FAIL needs severity, a BLOCKED needs the reason in notes."""
    assert row["status"] in ("PASS", "FAIL", "BLOCKED"), row
    assert row["status"] != "FAIL" or row.get("severity") in ("Critical", "High", "Medium", "Low"), row
    assert row["status"] != "BLOCKED" or row.get("notes"), row
    def w():
        f = Q / "results.csv"
        new = not f.exists()
        with open(f, "a", newline="", encoding="utf-8") as h:
            wr = csv.DictWriter(h, fieldnames=COLS)
            if new:
                wr.writeheader()
            wr.writerow({c: str(row.get(c, "") or "").replace("\r", " ").replace("\n", " ")[:1500] for c in COLS})
    _locked(w)
    print(f"{row['status']:7} {row['case_id']} {row.get('actual', '')[:110]}", flush=True)


def created(kind, id, name, how, cleanup):
    """Every record a test creates: kind (table / entity), id, name (starts QA_TEST_), how it was made, how to remove it."""
    def w():
        f = Q / "created-records.json"
        data = json.loads(f.read_text(encoding="utf-8")) if f.exists() else []
        data.append({"kind": kind, "id": id, "name": name, "how": how, "cleanup": cleanup, "at": time.strftime("%Y-%m-%d %H:%M:%S")})
        f.write_text(json.dumps(data, indent=1), encoding="utf-8")
    _locked(w)


def remove(prefix):
    """Drop rows whose case_id starts with prefix (before a re-run). Uses the same lock as add(), so it is safe while other runs append."""
    def w():
        f = Q / "results.csv"
        csv.field_size_limit(10 ** 8)
        rows = [r for r in csv.DictReader(open(f, encoding="utf-8")) if not (r["case_id"] or "").startswith(prefix)]
        with open(f, "w", newline="", encoding="utf-8") as h:
            wr = csv.DictWriter(h, fieldnames=COLS); wr.writeheader(); wr.writerows(rows)
    _locked(w)


def rewrite(fn):
    """fn(rows) -> rows, under the same lock as add()."""
    def w():
        f = Q / "results.csv"
        csv.field_size_limit(10 ** 8)
        rows = fn([r for r in csv.DictReader(open(f, encoding="utf-8")) if r.get("status") in ("PASS", "FAIL", "BLOCKED")])
        with open(f, "w", newline="", encoding="utf-8") as h:
            wr = csv.DictWriter(h, fieldnames=COLS); wr.writeheader(); wr.writerows(rows)
    _locked(w)
