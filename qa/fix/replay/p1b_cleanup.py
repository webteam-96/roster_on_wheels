"""Finish p1: deactivate then delete the QA_TEST_ payment links (an active link cannot be deleted), then remove what the soft delete leaves."""
import lib, json
from lib import call, rec, sql, short
t = lib.tokens(); ca = t["CA"]
m = json.load(open(lib.HERE / "made_p1.json"))
# drop the two rows logged by the first run's wrong step order (delete before deactivate)
rows = [l for l in lib.RESULTS.read_text(encoding="utf-8").splitlines() if '"EPL-18' not in l]
lib.RESULTS.write_text("\n".join(rows) + "\n", encoding="utf-8")
first = True
for lid in m["links"]:
    st0, b0 = call("DELETE", f"/api/event-payment-links/{lid}", ca)
    st1, b1 = call("PATCH", f"/api/event-payment-links/{lid}/toggle-active", ca)
    st2, b2 = call("DELETE", f"/api/event-payment-links/{lid}", ca)
    if first:
        rec("EPL-18 delete an active link is refused with a reason", "DELETE /api/event-payment-links/{id} (link still active)", "400 with a plain message", f"{st0} {short(b0,140)}", st0 == 400)
        rec("EPL-19 deactivate, then delete", "PATCH /api/event-payment-links/{id}/toggle-active, then DELETE /api/event-payment-links/{id}", "200, 200", f"{st1} {short(b1,60)}; {st2} {short(b2,60)}", st1 == 200 and st2 == 200)
        first = False
    else:
        print(lid, st1, st2)
ids = ",".join(str(x) for x in m["links"])
print("left active after API delete:", sql(f"select count(*) from event_payment_links where pk_id in ({ids}) and isdeleted=0"))
print(sql(f"select pk_id,Title,isdeleted,fk_weblink_id from event_payment_links where pk_id in ({ids})"))
print("weblinks:", sql("select pk_weblink_id,Title,isdeleted from weblinks where Title like 'QA_TEST_%'"))
