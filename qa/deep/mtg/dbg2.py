from common import *
import datetime as dt
print(sql("select pk_sub_group_id, fk_club_id, fk_district_id, GroupName from sub_groups where pk_sub_group_id in (1,2,3)"))
SG="/api/clubs/31753/sub-groups"; SA="/api/clubs/31753/surveys"
st,g=api("POST",SG,"club_admin",{"yearId":47,"groupName":"QA_TEST_ deep survey group dbg","memberIds":[2219]}); GID=g["id"]; print("group",st,GID)
now=dt.datetime.now(dt.timezone.utc)
body={"title":"QA_TEST_ deep survey dbg","description":"x","subGroupId":GID,"isAnonymous":False,"showResults":False,"opensAt":(now-dt.timedelta(days=1)).isoformat(),"closesAt":(now+dt.timedelta(days=5)).isoformat(),
 "questions":[{"text":"q1","type":"single","required":True,"options":["Red","Green","Blue"]},{"text":"q4","type":"text","required":False,"options":None}]}
st,a=api("POST",SA,"club_admin",body); print("create",st,a); ID=a["id"]
st,one=api("GET",f"{SA}/{ID}","club_admin"); print("get",st,json.dumps(one)[:700])
print("put same", api("PUT",f"{SA}/{ID}","club_admin",dict(body,title="QA_TEST_ deep survey dbg edited")))
qs=one.get("questions",[])
print("put with ids", api("PUT",f"{SA}/{ID}","club_admin",dict(body,title="QA_TEST_ deep survey dbg edited2",questions=[dict(q,text=q["text"]+" e") for q in qs])))
print("publish", str(api("POST",f"{SA}/{ID}/publish","club_admin"))[:300])
print("notif", [r for r in sqlrows("select * from survey_notifications order by 1 desc limit 5")])
print("mobile", str(api("GET",f"/api/mobile/surveys/{ID}","QA_MEM1"))[:600])
print("close", api("POST",f"{SA}/{ID}/close","club_admin")[0], "delete", api("DELETE",f"{SA}/{ID}","club_admin")[0], "group", api("DELETE",f"{SG}/{GID}","club_admin")[0])
