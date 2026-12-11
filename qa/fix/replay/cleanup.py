"""Removes what the replay scripts left on the local copy, by the ids they recorded (made_*.json), never by name pattern
(other runs also use QA_TEST_ names). The API's own deletes are soft; this removes those rows for good where the database allows it.
member_master_profile / club_members refuse hard deletes (trigger), so the two throwaway members stay as deleted rows.
Logs (audit_log, email_log, member_change_log) are left as they are."""
import lib, json, os
from lib import sql
m = {}
for f in sorted(lib.HERE.glob("made_*.json")): m[f.stem] = json.load(open(f))
p1, p1c, p2a, p2b, p2c, p3a, p3c, p3d = (m.get(k, {}) for k in ("made_p1", "made_p1c", "made_p2a", "made_p2b", "made_p2c", "made_p3a", "made_p3c", "made_p3d"))
links = [x for x in p1.get("links", []) if x] + [p3c.get("district_link")]
L = ",".join(str(x) for x in links if x)
subs = ",".join(str(x) for x in (p2b.get("sub_group"), p2b.get("sub_group_dup"), p2c.get("sub_group")) if x)
mem = ",".join(str(x) for x in (p3a.get("member1"), p3a.get("member2")) if x)
steps = [
    f"delete from weblinks where pk_weblink_id in (select fk_weblink_id from event_payment_links where pk_id in ({L}))",
    f"delete from event_payment_vendor_splits where fk_payment_link_id in ({L})", f"delete from event_payment_registrations where fk_payment_link_id in ({L})",
    f"delete from event_payment_designations where fk_payment_link_id in ({L})", f"delete from event_payment_members where fk_payment_link_id in ({L})", f"delete from event_payment_links where pk_id in ({L})",
    f"delete from cashfree_kyc where pk_kyc_id={p1.get('kyc', 0)} and vendor_id='QA_TEST_VENDOR'",
    f"delete from club_dues_vendors where fk_club_dues_id={p1c.get('club_dues', 0)}", f"delete from club_dues_clubs where fk_club_dues_id={p1c.get('club_dues', 0)}", f"delete from club_dues where pk_club_dues_id={p1c.get('club_dues', 0)}",
]
d = p2a.get("membership_dues", 0)
steps += [f"delete from weblinks where pk_weblink_id in (select fk_weblink_id from membership_dues where pk_membership_dues_id={d})" if "fk_weblink_id" in sql("show columns from membership_dues") else
          f"delete from weblinks where fk_club_id=31753 and Title='QA_TEST_ membership dues' and created_date >= '2026-12-11 08:12:00'",
          f"delete from membership_dues_member_vendors where fk_membership_dues_id={d}", f"delete from membership_dues_member_fees where fk_membership_dues_id={d}", f"delete from membership_dues_vendors where fk_membership_dues_id={d}",
          f"delete from membership_dues where pk_membership_dues_id={d}"]
steps += [f"delete from sub_group_members where fk_sub_group_id in ({subs})", f"delete from sub_groups where pk_sub_group_id in ({subs})" if "pk_sub_group_id" in sql("show columns from sub_groups") else f"delete from sub_groups where id in ({subs})",
          f"delete from district_committee_group where id in ({p2b.get('district_group', 0)},{p2b.get('district_group_dup') or 0})",
          f"delete from board_of_directors where {sql('show columns from board_of_directors').split(chr(9))[0]} in ({p2b.get('director') or 0},{p2b.get('director_member') or 0},{p2b.get('director_member_dup') or 0})",
          f"delete from club_website_advertisement where pk_club_website_advertisement_id in ({p2b.get('advert') or 0},{p2b.get('district_advert') or 0})",
          f"delete from area_of_focus_master where {sql('show columns from area_of_focus_master').split(chr(9))[0]} in ({p3d.get('aof') or 0})",
          f"delete from module_categories where {sql('show columns from module_categories').split(chr(9))[0]} in ({p3d.get('cat') or 0})",
          f"delete from trf_contributions where {sql('show columns from trf_contributions').split(chr(9))[0]} in ({p3d.get('trf') or 0})",
          f"delete from meeting_duties where {sql('show columns from meeting_duties').split(chr(9))[0]} in ({p3c.get('duty') or 0},{p3c.get('duty_recent') or 0})",
          f"delete from privacy_requests where fk_member_id in ({mem})", f"delete from privacy_erasures where fk_member_id in ({mem})",
          f"delete from member_credentials where fk_member_master_profile_id in ({mem})", f"delete from member_roles where fk_member_master_profile_id in ({mem})",
          f"update club_members set isdeleted=1, IsActive=0 where fk_member_master_profile_id in ({mem})", f"update member_master_profile set isdeleted=1 where pk_member_master_profile_id in ({mem})"]
for s in steps:
    r = sql(s + "; select row_count()")
    print(("ERR " if "ERROR" in r else "ok  ") + r.replace("\n", " ")[:90].ljust(14), "|", s[:130])
up = lib.HERE.parents[2] / "row" / "api" / "wwwroot" / "uploads" / "advertisement"
for k in ("ad_image", "ad_doc"):
    f = up / str(p2b.get(k))
    if p2b.get(k) and f.is_file(): os.remove(f); print("removed uploaded test file", f.name)
