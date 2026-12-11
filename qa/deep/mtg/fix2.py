from common import *
print(sql("select * from speaker_bureau_talks"), sql("select pk_rating_id, fk_talk_id, rating from speaker_bureau_ratings"))
for t in sqlrows("select t.pk_talk_id id from speaker_bureau_talks t left join speaker_bureau_entries e on e.pk_entry_id=t.fk_entry_id where t.fk_club_id=31753"):
    print("cancel talk", t, api("DELETE", f"/api/clubs/31753/speaker-bureau/bookings/{t['id']}", "club_admin"))
for x in sqlrows("select pk_speaker_id id from club_speakers where fk_club_id=31753 and name like 'QA_TEST_ deep%'"):
    print("del club speaker", x, api("DELETE", f"/api/clubs/31753/speakers/{x['id']}", "club_admin"))
print(sql("select (select count(*) from speaker_bureau_talks) talks, (select count(*) from speaker_bureau_ratings) ratings, (select count(*) from club_speakers where name like 'QA_TEST_ deep%') sp, (select count(*) from speaker_bureau_entries where name like 'QA_TEST_ deep%') ent"))
