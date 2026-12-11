from common import *
print("delete stray project 488:", api("DELETE", "/api/clubs/31753/projects/47/488", "club_admin"))
print(sql("select pk_project_id, fk_module_id, title, isdeleted from rotary_projects where title like 'QA_TEST_ deep%' order by 1 desc limit 8"))
