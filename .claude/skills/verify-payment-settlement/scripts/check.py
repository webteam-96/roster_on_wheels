#!/usr/bin/env python3
"""check.py            model check + has the covered code changed? Exit 0 only when everything is as recorded.
check.py --paths      also print the shortest failing path of every finding
check.py --accept     record the current code as the code the model describes (only after the review in SKILL.md)"""
import hashlib, json, re, subprocess, sys
from pathlib import Path
from model import Code, explore

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parents[4]
RECORD = Path(__file__).with_name("coverage.json")
API = "row/api/"

# ---- the code as it is today ---------------------------------------------------------------------------------------
ONE = Code(parts=1, atomic=True, session_guard=True, row_guard=True, settle_first=True)
FLOWS = {
    "wallet": ONE,                                        # IsCredited = 1 and the credits: RowDb.AtomicallyAsync
    "club_dues": ONE._replace(parts=2),                   # IsPaid = 1 and covering the members: RowDb.AtomicallyAsync
    "subscription": ONE,                                  # one transaction
    "website / membership_dues / event_link / donation": ONE,   # the marking UPDATE is the delivery
}
# The code before the fix of 2026-12-15. It must still break here, or the check has lost its teeth.
OLD_WALLET = FLOWS["wallet"]._replace(atomic=False, settle_first=False)

FAULTS = {  # name: (what may go wrong, bounds)
    "no faults": ("repeated and overlapping events only", dict(at_once=2)),
    "error": ("a database statement failing, one event at a time", dict(errors=2)),
    "drop": ("the connection dropping right after a commit, one event at a time", dict(drops=2)),
    "crash": ("the API process dies, one event at a time", dict(crashes=2)),
    "overlap": ("a database error while a second copy of the event is handled", dict(errors=1, at_once=2)),
    "all together": ("all of the above at once", dict(errors=2, drops=1, crashes=1, reopen_errors=1, at_once=2)),
}
ALL = dict(errors=2, drops=1, crashes=1, reopen_errors=1, at_once=2)

# (flow, fault) pairs where an order is known to be paid and never delivered. Empty since the fix of 2026-12-15.
# Never add one to make the check pass: a new failure is a new bug until a replay says otherwise.
KNOWN_LOST = set()

# ---- code the model describes --------------------------------------------------------------------------------------
COVERED = [
    ("Controllers/StripeWebhookController.cs", "Receive"), ("Controllers/StripeWebhookController.cs", "PaidAsync"),
    ("Controllers/StripeWebhookController.cs", "CloseAsync"),
    ("Services/Payments/PaymentCheckoutService.cs", "ConfirmPaidAsync"), ("Services/Payments/PaymentCheckoutService.cs", "SettleAsync"),
    ("Services/Payments/PaymentCheckoutService.cs", "TryCloseAsync"), ("Services/Payments/PaymentCheckoutService.cs", "MarkPaidAsync"),
    ("Services/WalletService.cs", "SettleOnlineAsync"), ("Services/WalletService.cs", "CreditOnceAsync"), ("Services/WalletService.cs", "CreditOnceInTransactionAsync"), ("Services/WalletService.cs", "AddPurchasedCreditsAsync"),
    ("Services/ClubDuesService.cs", "SettleOnlineAsync"), ("Services/ClubDuesService.cs", "CoverUnpaidMembersAsync"),
    ("Services/SubscriptionBillingService.cs", "SettleOnlineAsync"), ("Services/SubscriptionBillingService.cs", "ActivateAsync"),
    ("Services/WebsiteBillingService.cs", "SettleOnlineAsync"), ("Services/WebsiteBillingService.cs", "MarkPaidAsync"),
    ("Services/MembershipDuesService.cs", "MarkOnlineDuesPaymentPaidAsync"),
    ("Services/EventPaymentLinkService.cs", "SettleOnlineAsync"), ("Services/DonationService.cs", "SettleOnlineAsync"),
    ("Services/RowDb.cs", "AtomicallyAsync<T>"),
]


def method(path, name):
    """Source of a C# method without comments and spacing, so only real changes count. None when it is gone."""
    src = (ROOT / API / path).read_text(encoding="utf-8-sig")
    m = re.search(r"^[ \t]*(?:public|private|internal|protected)[^\n;={]*\b" + re.escape(name) + r"\(", src, re.M)
    if not m: return None
    depth, i = 1, m.end()                       # to the end of the parameter list
    while depth: depth += {"(": 1, ")": -1}.get(src[i], 0); i += 1
    if re.match(r"\s*=>", src[i:]): end = src.index(";", i) + 1
    else:
        end = src.index("{", i) + 1; depth = 1
        while depth: depth += {"{": 1, "}": -1}.get(src[end], 0); end += 1   # SQL and messages here use balanced braces
    body = re.sub(r"(?m)(?<![:\"'])//.*$", "", src[m.start():end])
    return re.sub(r"\s+", " ", body).strip()


def hashes():
    out = {}
    for path, name in COVERED:
        body = method(path, name)
        out[f"{path}::{name}"] = hashlib.sha256(body.encode()).hexdigest()[:16] if body else "MISSING"
    return out


def main():
    now, bad = hashes(), 0
    if "--accept" in sys.argv:
        if "MISSING" in now.values(): raise SystemExit("a covered method is gone; update COVERED first: " + str([k for k, v in now.items() if v == "MISSING"]))
        head = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        dirty = subprocess.run(["git", "status", "--porcelain", "--", *sorted({API + p for p, _ in COVERED})], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        if dirty: raise SystemExit("commit the covered files first, the record names a commit:\n" + dirty)
        RECORD.write_text(json.dumps({"sync_commit": head, "methods": now}, indent=1) + "\n", encoding="utf-8")
        print("recorded at", head); return
    rec = json.loads(RECORD.read_text(encoding="utf-8"))
    changed = [k for k in now if rec["methods"].get(k) != now[k]]
    print(f"CODE   {len(now)} covered methods, model last confirmed at {rec['sync_commit']}")
    for k in changed: print("  CHANGED ", k)
    if changed: bad += 1; print("  The model may no longer describe the code: do 'When covered code changed' in SKILL.md.")

    def line(ok, label, note): print(f"  {'as expected' if ok else 'UNEXPECTED '} {label:<62} {note}")

    print("TODAY  the code as it is")
    for flow, code in FLOWS.items():
        for fault, (what, bounds) in FAULTS.items():
            n, broken = explore(code, **bounds)
            want = {"never lost"} if (flow, fault) in KNOWN_LOST else set()
            ok = set(broken) == want; bad += not ok
            line(ok, f"{flow}: {fault}", ("holds" if not broken else "KNOWN FINDING " if ok else "BREAKS ") + (", ".join(broken)) + f"  ({n} states)")
            if broken and (not ok or "--paths" in sys.argv):
                for p, path in broken.items():
                    print(f"      {p} breaks with {what}:")
                    for i, step in enumerate(path, 1): print(f"        {i}. {step}")
    print("GUARDS each one removed on purpose must break a property, or the check proves nothing")
    for label, code, want in [
        ("claim without AND IsCredited = 0", FLOWS["wallet"]._replace(row_guard=False), "never twice"),
        ("claim and credits not in one transaction", FLOWS["wallet"]._replace(atomic=False), "never lost"),
        ("session marked paid before the order is delivered", FLOWS["wallet"]._replace(settle_first=False), "never lost"),
        ("the code before 15 Dec 2026", OLD_WALLET, "never lost"),
    ]:
        n, broken = explore(code, **ALL); ok = want in broken; bad += not ok
        line(ok, label, f"breaks '{want}'" if ok else f"did NOT break '{want}'")
    print("RESULT", "as recorded: holds, except the known findings" if not bad else f"{bad} difference(s), see above")
    raise SystemExit(1 if bad else 0)


if __name__ == "__main__": main()
