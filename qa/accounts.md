## Test accounts and their scope (recorded after first sign-in, 10 Dec 2026)

Passwords are only in `qa/.env` (gitignored). District 5656 has id 1; the Rotary year in use has id 47.

| Key | Role | Scope | Notes |
|---|---|---|---|
| SA | Super Admin | global (member 1) | also a member of Rotary Club of Thane City View (club 1, district 5656) |
| DA | District Admin | districts 5656 (id 1) and 5657 (id 483) (member 2058) | also club admin of club 1 and a member of clubs 31753, 1, 31764, 31765 |
| CA | Club Admin | ROW Test Club (id 31753, district 5656) (member 2059) | also a plain member of club 1 |
| AG (given) | AG | ROW Test AG (member 2210): clubs 1, 31753, 31764, 31765 in 5656 | The password in the brief is rejected ("Invalid credentials"). Not changed, per the brief. AG tests use QA_AG1. |
| QA_AG1 | AG | QA_TEST_ AG One (member 2218): district 5656, QA_TEST_ Club C (31768) | created for this audit |
| QA_DA2 | District Admin (second tenant) | QA_TEST_ District Admin Two (2215): district QA_TEST_9901 (id 484) | created for this audit |
| QA_CA2 | Club Admin (second tenant) | QA_TEST_ Club Admin Two (2216): QA_TEST_ Club A (31766, district 484) | created for this audit |
| QA_AG2 | AG (second tenant) | QA_TEST_ AG Two (2217): district 484, QA_TEST_ Club A | created for this audit |
| QA_MEM1 | Member | QA_TEST_ Member One (2219): ROW Test Club (31753) | members cannot sign in to the web admin (401 "You do not have permission to access the admin panel"); they sign in through the app API `/api/mobile/auth/login` |
| QA_MEM2 | Member (second tenant) | QA_TEST_ Member Two (2220): QA_TEST_ Club B (31767, district 484) | same |
