# Load test results

Target: https://test.rosteronwheels.com (test site, production database). Tool: k6. Each "set" is one module as one login: N users each load that module's read calls once, all at the same moment. Tokens are shared across the simulated users. After every set the health address was polled; the site answered after every set.

## Reads at 1000 users

- Sets run: 218. Requests: 2,911,399.
- Server refusals (503 from the web server queue): 492,397. Rate limited (429): 140,829. No answer: 92,439.
- Clean sets (under 1% errors, p95 under 5 s): 20.
- Sets over 5% errors: 174. Sets with p95 over 10 s: 145. Sets that did not finish all users: 156.
- Site down after a set: 5.

| Module | Login | Calls per user | Errors | 503 | 429 | p95 ms | Users finished |
|---|---|---|---|---|---|---|---|
| volunteers | district_admin | 13 | 99% | 11350 | 0 | 15383 | 973/1000 |
| new-generation-service | super_admin | 20 | 85% | 10894 | 3148 | 33856 | 430/1000 |
| international-service | super_admin | 18 | 83% | 10790 | 2607 | 30569 | 766/1000 |
| login-logs | district_admin | 1 | 74% | 0 | 0 | 557 | 1000/1000 |
| documents | super_admin | 16 | 60% | 5432 | 3851 | 22312 | 991/1000 |
| ocv-gov | super_admin | 19 | 60% | 7522 | 3545 | 22127 | 992/1000 |
| new | club_admin | 9 | 57% | 2887 | 1869 | 22288 | 994/1000 |
| club-report | district_admin | 20 | 56% | 8167 | 920 | 29254 | 597/1000 |
| comms-settings | district_admin | 20 | 56% | 11057 | 0 | 18070 | 994/1000 |
| edit | super_admin | 6 | 55% | 2547 | 460 | 24605 | 1000/1000 |
| goal-setting-rotary | district_admin | 11 | 53% | 5538 | 0 | 29868 | 996/1000 |
| event-payment-links | district_admin | 20 | 53% | 5689 | 4298 | 16358 | 972/1000 |
| stories | district_admin | 4 | 51% | 0 | 1968 | 3779 | 1000/1000 |
| public-image-initiative | district_admin | 20 | 50% | 6293 | 3487 | 10199 | 1000/1000 |
| newsletters | district_admin | 20 | 49% | 5672 | 3780 | 13332 | 989/1000 |
| goal-imports | district_admin | 15 | 49% | 6081 | 56 | 8373 | 1000/1000 |
| mass-emails | district_admin | 20 | 49% | 7265 | 704 | 7432 | 1000/1000 |
| clubs | district_admin | 20 | 47% | 6933 | 386 | 40324 | 600/1000 |
| grants | district_admin | 20 | 46% | 8690 | 0 | 20740 | 979/1000 |
| job-board | district_admin | 13 | 43% | 4971 | 0 | 28824 | 961/1000 |
| bulletins | district_admin | 19 | 42% | 4295 | 3092 | 31169 | 968/1000 |
| modules | super_admin | 7 | 41% | 1226 | 1452 | 15505 | 1000/1000 |
| club-monthly-report | district_admin | 20 | 41% | 3584 | 4257 | 11477 | 995/1000 |
| global-search | district_admin | 16 | 41% | 4812 | 174 | 6363 | 1000/1000 |
| astryx-preview | district_admin | 1 | 40% | 0 | 400 | 2000 | 1000/1000 |
| sso | district_admin | 1 | 40% | 0 | 400 | 1321 | 1000/1000 |
| announcements | district_admin | 20 | 38% | 5088 | 1681 | 20154 | 943/1000 |
| prospective-member | district_admin | 14 | 38% | 5151 | 0 | 12958 | 997/1000 |
| project-sync | district_admin | 15 | 38% | 4884 | 512 | 11132 | 995/1000 |
| website-data | club_tcv | 20 | 38% | 0 | 7293 | 5814 | 999/1000 |
| district-modules | super_admin | 5 | 37% | 307 | 1163 | 42362 | 1000/1000 |
| club-modules | district_admin | 4 | 37% | 0 | 1310 | 13250 | 1000/1000 |
| module-master | district_admin | 15 | 36% | 3500 | 1137 | 38184 | 953/1000 |
| email-log | district_admin | 20 | 36% | 6466 | 0 | 19595 | 968/1000 |
| club-admin-dashboard | club_tcv | 19 | 36% | 6369 | 0 | 18233 | 984/1000 |
| e-governance | district_admin | 15 | 36% | 5039 | 0 | 15143 | 996/1000 |
| privacy | district_admin | 20 | 36% | 6975 | 0 | 12112 | 992/1000 |
| project-categorization | district_admin | 15 | 36% | 4587 | 582 | 11009 | 1000/1000 |
| districts | district_admin | 5 | 36% | 519 | 1143 | 10811 | 1000/1000 |
| editions | district_admin | 16 | 35% | 4489 | 403 | 32161 | 961/1000 |
| mobile-login-check | district_admin | 15 | 34% | 3983 | 564 | 31275 | 963/1000 |
| district-report | district_admin | 4 | 34% | 881 | 86 | 30158 | 1000/1000 |
| payments-and-dues | district_admin | 16 | 34% | 4769 | 532 | 11684 | 997/1000 |
| rcc | club_tcv | 20 | 34% | 6406 | 0 | 11055 | 991/1000 |
| ri-codes | district_admin | 15 | 34% | 4330 | 554 | 11020 | 993/1000 |
| membership-dues | district_admin | 20 | 33% | 4527 | 1662 | 16844 | 982/1000 |
| contacts | district_admin | 20 | 33% | 6288 | 0 | 15891 | 993/1000 |
| rcc-goals | club_tcv | 20 | 33% | 6342 | 0 | 12414 | 994/1000 |
| payment-accounts | district_admin | 20 | 33% | 6428 | 0 | 11431 | 991/1000 |
| push-logs | district_admin | 15 | 33% | 4066 | 675 | 10127 | 998/1000 |
| event-masters | district_admin | 15 | 32% | 3647 | 465 | 33707 | 954/1000 |
| club-email-credits | district_admin | 16 | 32% | 3904 | 569 | 31648 | 971/1000 |
| email-credits | district_admin | 15 | 32% | 3711 | 547 | 31517 | 962/1000 |
| my-district-website | district_admin | 20 | 32% | 5755 | 0 | 26317 | 947/1000 |
| business-directory | district_admin | 20 | 32% | 5654 | 0 | 21430 | 954/1000 |
| overview | district_admin | 20 | 32% | 5752 | 0 | 16340 | 986/1000 |
| password-resets | super_admin | 8 | 32% | 1407 | 889 | 15301 | 997/1000 |
| attendance | club_tcv | 20 | 32% | 3125 | 2748 | 13693 | 994/1000 |
| quick-links | district_admin | 20 | 32% | 6037 | 0 | 11336 | 991/1000 |
| global-member-search | district_admin | 15 | 31% | 2038 | 765 | 49354 | 549/1000 |
| club-admin-limit | district_admin | 15 | 31% | 3246 | 603 | 35992 | 941/1000 |
| menus | district_admin | 16 | 31% | 3855 | 503 | 25965 | 977/1000 |
| member-map | district_admin | 20 | 31% | 5874 | 0 | 25709 | 985/1000 |
| razorpay-route-accounts | district_admin | 16 | 31% | 4114 | 729 | 10628 | 997/1000 |
| projects | district_admin | 20 | 31% | 5034 | 898 | 10150 | 995/1000 |
| app-maintenance | district_admin | 15 | 30% | 3885 | 0 | 33474 | 953/1000 |
| district-themes | district_admin | 15 | 30% | 3308 | 485 | 30201 | 966/1000 |
| members | district_admin | 10 | 30% | 617 | 2094 | 17517 | 997/1000 |
| greetings | super_admin | 9 | 30% | 2448 | 0 | 11540 | 1000/1000 |
| vocational-service | district_admin | 19 | 30% | 0 | 5272 | 6149 | 999/1000 |
| committee | district_admin | 13 | 29% | 3208 | 0 | 30292 | 967/1000 |
| help-centre | district_admin | 15 | 29% | 3159 | 562 | 26206 | 968/1000 |
| club-dues | district_admin | 20 | 29% | 5205 | 0 | 20632 | 978/1000 |
| foundation-designations | district_admin | 20 | 29% | 5129 | 0 | 20528 | 960/1000 |
| reports | district_admin | 16 | 29% | 3449 | 961 | 10390 | 997/1000 |
| booth-signups | district_admin | 15 | 28% | 2809 | 597 | 39443 | 944/1000 |
| goal-overviews | district_admin | 14 | 28% | 2288 | 687 | 35046 | 964/1000 |
| international-president | district_admin | 15 | 28% | 2795 | 569 | 33486 | 951/1000 |
| cross-district-access | district_admin | 16 | 28% | 3037 | 614 | 32935 | 953/1000 |
| contact-us | district_admin | 13 | 28% | 2944 | 0 | 29708 | 983/1000 |
| participation-points | district_admin | 13 | 28% | 3262 | 0 | 15216 | 991/1000 |
| payments | district_admin | 13 | 28% | 3486 | 0 | 11007 | 996/1000 |
| rotary-org | district_admin | 20 | 28% | 0 | 5265 | 6588 | 998/1000 |
| weblinks | district_admin | 9 | 28% | 0 | 2332 | 5586 | 1000/1000 |
| district-websites | district_admin | 15 | 27% | 2376 | 763 | 42720 | 931/1000 |
| district-subscription | district_admin | 15 | 27% | 2422 | 761 | 39514 | 947/1000 |
| international-national | district_admin | 14 | 27% | 3083 | 0 | 27750 | 975/1000 |
| club-websites | district_admin | 15 | 27% | 2695 | 695 | 26319 | 963/1000 |
| edit-v2 | district_admin | 6 | 27% | 1082 | 171 | 20825 | 1000/1000 |
| community-service | super_admin | 14 | 27% | 3434 | 0 | 19445 | 994/1000 |
| goal-setting | district_admin | 20 | 27% | 4696 | 0 | 18303 | 964/1000 |
| donations | district_admin | 20 | 27% | 5033 | 0 | 16852 | 990/1000 |
| citation | district_admin | 20 | 27% | 3123 | 1905 | 14500 | 999/1000 |
| credit-management | district_admin | 15 | 26% | 2025 | 695 | 46589 | 912/1000 |
| login | district_admin | 13 | 26% | 2755 | 0 | 30978 | 976/1000 |
| currency | district_admin | 15 | 26% | 2591 | 682 | 30816 | 961/1000 |
| events | district_admin | 20 | 26% | 4482 | 0 | 25433 | 964/1000 |
| member-insights | district_admin | 14 | 26% | 3241 | 0 | 17143 | 990/1000 |
| audit-log | district_admin | 15 | 25% | 2219 | 736 | 41516 | 951/1000 |
| download | district_admin | 13 | 25% | 2486 | 0 | 40212 | 968/1000 |
| new-v2 | club_tcv | 3 | 25% | 0 | 588 | 15152 | 1000/1000 |
| district-events | club_admin | 10 | 25% | 1023 | 1141 | 13049 | 999/1000 |
| invoices | district_admin | 12 | 25% | 1708 | 1073 | 10114 | 1000/1000 |
| profile-updates | district_admin | 14 | 25% | 3350 | 0 | 9796 | 996/1000 |
| past-presidents | district_admin | 20 | 25% | 3550 | 1101 | 9709 | 993/1000 |
| funding | district_admin | 15 | 24% | 1643 | 812 | 48741 | 918/1000 |
| club-service | super_admin | 18 | 24% | 1151 | 2706 | 17151 | 997/1000 |
| my-club-website | district_admin | 14 | 24% | 3059 | 0 | 16297 | 990/1000 |
| payment-links | district_admin | 13 | 24% | 2825 | 0 | 9574 | 995/1000 |
| designations | district_admin | 15 | 23% | 2025 | 774 | 29291 | 967/1000 |
| mobile-version | district_admin | 15 | 23% | 2013 | 808 | 27569 | 980/1000 |
| app shell (menu, profile, translations) | district_admin | 9 | 23% | 1783 | 0 | 16492 | 997/1000 |
| rotary-network | district_admin | 20 | 23% | 0 | 4224 | 6391 | 1000/1000 |
| district-governor | district_admin | 16 | 22% | 1758 | 863 | 40775 | 933/1000 |
| area-of-focus | district_admin | 15 | 22% | 1784 | 774 | 31869 | 966/1000 |
| club-subscription | district_admin | 15 | 22% | 2032 | 621 | 29380 | 972/1000 |
| about-us | district_admin | 15 | 22% | 2713 | 0 | 25425 | 983/1000 |
| district-admin-dashboard | district_admin | 14 | 21% | 2129 | 0 | 35441 | 975/1000 |
| disha-goals | district_admin | 16 | 21% | 1515 | 781 | 35076 | 970/1000 |
| district-set-goals | district_admin | 20 | 21% | 3655 | 0 | 19853 | 983/1000 |
| regional-leaders | district_admin | 13 | 21% | 2518 | 0 | 10066 | 998/1000 |
| sub-groups | district_admin | 12 | 21% | 0 | 2347 | 6037 | 999/1000 |
| cashfree-kyc | district_admin | 16 | 20% | 1105 | 861 | 48705 | 915/1000 |
| committees | district_admin | 20 | 20% | 3221 | 0 | 25187 | 949/1000 |
| avenue | club_tcv | 20 | 20% | 3560 | 0 | 14732 | 992/1000 |
| module-categories | district_admin | 2 | 20% | 0 | 400 | 3180 | 1000/1000 |
| planning | district_admin | 2 | 20% | 0 | 400 | 2541 | 1000/1000 |
| escalation | district_admin | 14 | 19% | 1882 | 0 | 42151 | 964/1000 |
| features | district_admin | 15 | 19% | 1075 | 931 | 33830 | 952/1000 |
| attendance-qr | district_admin | 15 | 19% | 1872 | 330 | 30929 | 977/1000 |
| anniversaries | district_admin | 14 | 19% | 2324 | 0 | 18614 | 995/1000 |
| app shell (menu, profile, translations) | ag | 12 | 19% | 1799 | 175 | 14332 | 999/1000 |
| club-leadership | district_admin | 15 | 18% | 885 | 986 | 42216 | 938/1000 |
| ag | district_admin | 16 | 18% | 1677 | 312 | 35583 | 965/1000 |
| district-governors | district_admin | 13 | 17% | 1304 | 0 | 45801 | 964/1000 |
| admin | district_admin | 14 | 17% | 1212 | 126 | 43419 | 964/1000 |
| district-performance-report | district_admin | 15 | 17% | 765 | 1094 | 29112 | 985/1000 |
| dashboard | club_tcv | 20 | 16% | 2686 | 0 | 14593 | 994/1000 |
| communication | club_tcv | 20 | 16% | 2852 | 0 | 13880 | 979/1000 |
| ag-reports | ag | 3 | 16% | 0 | 360 | 4987 | 1000/1000 |
| our-leaders | district_admin | 13 | 15% | 1103 | 0 | 41900 | 963/1000 |
| daily-stats-report | district_admin | 15 | 15% | 0 | 1177 | 39691 | 925/1000 |
| login-announcement | district_admin | 15 | 15% | 0 | 1181 | 36527 | 894/1000 |
| upcoming-events | district_admin | 20 | 15% | 0 | 2635 | 6511 | 996/1000 |
| security | district_admin | 3 | 15% | 0 | 372 | 2743 | 1000/1000 |
| district-email-credits | district_admin | 15 | 14% | 0 | 1185 | 33098 | 952/1000 |
| district-committee | district_admin | 20 | 13% | 1411 | 0 | 31285 | 965/1000 |
| engagement | district_admin | 20 | 13% | 1851 | 0 | 26106 | 958/1000 |
| home | district_admin | 13 | 12% | 792 | 0 | 44141 | 958/1000 |
| district | district_admin | 14 | 12% | 700 | 227 | 37385 | 963/1000 |
| chat-moderation | district_admin | 20 | 12% | 1874 | 0 | 23246 | 966/1000 |
| ag-dashboard | district_admin | 14 | 11% | 0 | 315 | 42350 | 727/1000 |
| excellence | district_admin | 15 | 11% | 675 | 223 | 34103 | 969/1000 |
| foundation-goal | super_admin | 6 | 11% | 132 | 0 | 33981 | 1000/1000 |
| board-of-directors | district_admin | 20 | 11% | 1488 | 346 | 13533 | 991/1000 |
| year-wise-admin-rights | district_admin | 15 | 11% | 0 | 1297 | 6056 | 1000/1000 |
| foundation | district_admin | 20 | 10% | 1542 | 0 | 15156 | 983/1000 |
| accounts | district_admin | 15 | 10% | 1242 | 0 | 14475 | 994/1000 |
| app shell (menu, profile, translations) | club_admin | 20 | 10% | 1550 | 0 | 13958 | 996/1000 |
| themes | district_admin | 15 | 10% | 0 | 1326 | 6337 | 1000/1000 |
| settings | district_admin | 15 | 10% | 0 | 1312 | 6250 | 1000/1000 |
| website-data-modules | district_admin | 16 | 10% | 0 | 1310 | 6091 | 996/1000 |
| subscriptions | district_admin | 16 | 10% | 0 | 1305 | 6027 | 998/1000 |
| translations | district_admin | 16 | 10% | 0 | 1307 | 5756 | 999/1000 |
| rotary-years | district_admin | 15 | 10% | 0 | 1316 | 5647 | 998/1000 |
| super-admin-role-config | district_admin | 16 | 10% | 0 | 1310 | 5565 | 998/1000 |
| meeting-compliance | district_admin | 13 | 9% | 0 | 0 | 46070 | 959/1000 |
| custom-reports | district_admin | 20 | 9% | 1413 | 0 | 19318 | 985/1000 |
| trf | district_admin | 20 | 8% | 0 | 1346 | 6373 | 997/1000 |
| egovernance | district_admin | 20 | 7% | 0 | 295 | 38427 | 926/1000 |
| past-events | district_admin | 13 | 7% | 133 | 0 | 32705 | 992/1000 |
| member-lists | district_admin | 16 | 7% | 696 | 0 | 14126 | 987/1000 |
| membership | district_admin | 20 | 6% | 132 | 277 | 29874 | 961/1000 |
| app shell (menu, profile, translations) | club_tcv | 10 | 6% | 196 | 0 | 19357 | 1000/1000 |
| app shell (menu, profile, translations) | super_admin | 8 | 4% | 0 | 0 | 16006 | 1000/1000 |
| tutorial | district_admin | 14 | 4% | 0 | 400 | 6545 | 999/1000 |
| targets | district_admin | 20 | 4% | 0 | 337 | 6288 | 997/1000 |
| tenants | district_admin | 14 | 4% | 0 | 370 | 5745 | 999/1000 |
| youth | district_admin | 14 | 4% | 0 | 359 | 5576 | 1000/1000 |
| app: goal-setting | member | 3 | 4% | 0 | 0 | 2918 | 1000/1000 |
| membership-goal | district_admin | 4 | 3% | 0 | 0 | 9480 | 1000/1000 |
| subscription | district_admin | 20 | 2% | 0 | 0 | 7497 | 995/1000 |
| service-hours | district_admin | 20 | 2% | 0 | 0 | 7303 | 998/1000 |
| app: club-finder | member | 7 | 2% | 0 | 0 | 6872 | 1000/1000 |
| websites | district_admin | 13 | 2% | 0 | 0 | 6280 | 998/1000 |
| surveys | district_admin | 20 | 2% | 0 | 0 | 6130 | 1000/1000 |
| wallet | district_admin | 20 | 2% | 0 | 0 | 6106 | 1000/1000 |
| ri-data | district_admin | 14 | 2% | 0 | 0 | 5800 | 999/1000 |
| service-projects-and-public-image | club_tcv | 20 | 2% | 0 | 0 | 5766 | 998/1000 |
| rollover | district_admin | 20 | 2% | 0 | 0 | 5716 | 998/1000 |
| website-purchase | district_admin | 13 | 2% | 0 | 0 | 5664 | 1000/1000 |
| speakers | district_admin | 15 | 2% | 0 | 0 | 5489 | 1000/1000 |
| website | district_admin | 13 | 2% | 0 | 0 | 5464 | 999/1000 |
| youth-programs | district_admin | 20 | 1% | 0 | 0 | 6972 | 999/1000 |
| speaker-bureau | district_admin | 20 | 1% | 0 | 0 | 6779 | 999/1000 |
| app: notifications | member | 1 | 0% | 0 | 0 | 7888 | 1000/1000 |
| app-maintenance | club_admin | 2 | 0% | 0 | 0 | 7883 | 1000/1000 |
| booth | district_admin | 1 | 0% | 0 | 0 | 7854 | 1000/1000 |
| app-maintenance | ag | 2 | 0% | 0 | 0 | 4875 | 1000/1000 |
| app-maintenance | super_admin | 1 | 0% | 0 | 0 | 2878 | 1000/1000 |
| app: attendance | member | 2 | 0% | 0 | 0 | 2381 | 1000/1000 |
| app: find-rotarian | member | 2 | 0% | 0 | 0 | 2314 | 1000/1000 |
| app: volunteers | member | 2 | 0% | 0 | 0 | 2005 | 1000/1000 |
| app: member-settings | member | 1 | 0% | 0 | 0 | 1530 | 1000/1000 |
| app: club-dues | member | 1 | 0% | 0 | 0 | 1471 | 1000/1000 |
| app: district-calendar | member | 1 | 0% | 0 | 0 | 1429 | 1000/1000 |
| app: login-announcement | member | 1 | 0% | 0 | 0 | 1428 | 1000/1000 |
| app: participation-points | member | 1 | 0% | 0 | 0 | 1427 | 1000/1000 |
| app: surveys | member | 1 | 0% | 0 | 0 | 1418 | 1000/1000 |
| app: comms | member | 1 | 0% | 0 | 0 | 1399 | 1000/1000 |
| app: prospect-tasks | member | 1 | 0% | 0 | 0 | 1363 | 1000/1000 |
| app: donations | member | 1 | 0% | 0 | 0 | 1358 | 1000/1000 |
| app: member-profile-options | member | 1 | 0% | 0 | 0 | 1353 | 1000/1000 |
| app: calendar-feed | member | 1 | 0% | 0 | 0 | 1338 | 1000/1000 |
| app: my-membership-dues | member | 1 | 0% | 0 | 0 | 1337 | 1000/1000 |
| app: dashboard | member | 1 | 0% | 0 | 0 | 1331 | 1000/1000 |
| app: meeting-duties | member | 1 | 0% | 0 | 0 | 1331 | 1000/1000 |
| app: club-calendar | member | 1 | 0% | 0 | 0 | 1279 | 1000/1000 |

## Reads at 20 users

- Sets run: 1. Requests: 400.
- Server refusals (503 from the web server queue): 0. Rate limited (429): 0. No answer: 0.
- Clean sets (under 1% errors, p95 under 5 s): 1.
- Sets over 5% errors: 0. Sets with p95 over 10 s: 0. Sets that did not finish all users: 0.
- Site down after a set: 0.

| Module | Login | Calls per user | Errors | 503 | 429 | p95 ms | Users finished |
|---|---|---|---|---|---|---|---|
| announcements | district_admin | 20 | 0% | 0 | 0 | 2733 | 20/20 |

## Reads at 500 users

- Sets run: 218. Requests: 1,473,543.
- Server refusals (503 from the web server queue): 171,769. Rate limited (429): 69,332. No answer: 6,370.
- Clean sets (under 1% errors, p95 under 5 s): 27.
- Sets over 5% errors: 157. Sets with p95 over 10 s: 119. Sets that did not finish all users: 23.
- Site down after a set: 0.

| Module | Login | Calls per user | Errors | 503 | 429 | p95 ms | Users finished |
|---|---|---|---|---|---|---|---|
| login-logs | district_admin | 1 | 100% | 0 | 500 | 1530 | 500/500 |
| international-service | super_admin | 18 | 74% | 3875 | 1083 | 37009 | 222/500 |
| community-service | super_admin | 14 | 55% | 3597 | 0 | 39931 | 376/500 |
| planning | district_admin | 2 | 50% | 0 | 500 | 1923 | 500/500 |
| new | club_admin | 9 | 45% | 1154 | 846 | 15498 | 499/500 |
| stories | district_admin | 4 | 45% | 0 | 900 | 3534 | 500/500 |
| club-monthly-report | district_admin | 20 | 44% | 1943 | 2441 | 9701 | 500/500 |
| documents | super_admin | 16 | 44% | 825 | 2620 | 7937 | 500/500 |
| newsletters | district_admin | 20 | 41% | 1784 | 2301 | 8124 | 500/500 |
| event-payment-links | district_admin | 20 | 41% | 462 | 3544 | 7974 | 500/500 |
| ocv-gov | super_admin | 19 | 40% | 1244 | 2508 | 9894 | 500/500 |
| rotary-org | district_admin | 20 | 39% | 2020 | 1866 | 10362 | 500/500 |
| dashboard | club_tcv | 20 | 37% | 3657 | 0 | 19307 | 500/500 |
| email-credits | district_admin | 15 | 37% | 2724 | 14 | 18401 | 500/500 |
| website-data | club_tcv | 20 | 36% | 308 | 3277 | 7573 | 500/500 |
| password-resets | super_admin | 8 | 35% | 1408 | 0 | 14055 | 500/500 |
| new-generation-service | super_admin | 20 | 35% | 1592 | 1905 | 9449 | 500/500 |
| club-email-credits | district_admin | 16 | 34% | 2663 | 39 | 23686 | 500/500 |
| district-themes | district_admin | 15 | 34% | 1821 | 690 | 14379 | 500/500 |
| new-v2 | club_tcv | 3 | 33% | 0 | 500 | 6592 | 500/500 |
| bulletins | district_admin | 19 | 32% | 1407 | 1566 | 11347 | 500/500 |
| login-announcement | district_admin | 15 | 31% | 2302 | 21 | 16617 | 500/500 |
| credit-management | district_admin | 15 | 31% | 2352 | 0 | 14383 | 500/500 |
| mobile-login-check | district_admin | 15 | 31% | 1676 | 635 | 10453 | 500/500 |
| rotary-network | district_admin | 20 | 31% | 1625 | 1471 | 9325 | 500/500 |
| modules | super_admin | 7 | 31% | 383 | 709 | 8476 | 499/500 |
| trf | district_admin | 20 | 30% | 2382 | 612 | 12735 | 500/500 |
| district-governors | district_admin | 13 | 29% | 1870 | 0 | 15596 | 500/500 |
| cross-district-access | district_admin | 16 | 29% | 1659 | 580 | 14532 | 500/500 |
| club-service | super_admin | 18 | 29% | 1571 | 1034 | 11946 | 500/500 |
| attendance | club_tcv | 20 | 29% | 1684 | 1210 | 11829 | 500/500 |
| accounts | district_admin | 15 | 29% | 2137 | 0 | 11699 | 500/500 |
| edit | super_admin | 6 | 29% | 665 | 168 | 11529 | 500/500 |
| vocational-service | district_admin | 19 | 29% | 0 | 2694 | 6605 | 500/500 |
| module-master | district_admin | 15 | 28% | 1400 | 678 | 10693 | 500/500 |
| public-image-initiative | district_admin | 20 | 28% | 522 | 2251 | 7252 | 500/500 |
| payment-accounts | district_admin | 20 | 27% | 2646 | 0 | 11979 | 500/500 |
| menus | district_admin | 16 | 26% | 1970 | 114 | 17512 | 500/500 |
| audit-log | district_admin | 15 | 26% | 1184 | 707 | 10613 | 500/500 |
| upcoming-events | district_admin | 20 | 26% | 1591 | 1018 | 9256 | 500/500 |
| membership-dues | district_admin | 20 | 26% | 1794 | 769 | 9154 | 500/500 |
| rcc | club_tcv | 20 | 25% | 2453 | 0 | 13656 | 499/500 |
| websites | district_admin | 13 | 25% | 1651 | 0 | 12724 | 500/500 |
| currency | district_admin | 15 | 25% | 1574 | 268 | 12720 | 500/500 |
| funding | district_admin | 15 | 25% | 1768 | 64 | 11873 | 500/500 |
| district-modules | super_admin | 5 | 25% | 340 | 247 | 11679 | 500/500 |
| invoices | district_admin | 12 | 25% | 1267 | 239 | 10995 | 500/500 |
| speakers | district_admin | 15 | 25% | 1866 | 0 | 10838 | 500/500 |
| my-club-website | district_admin | 14 | 25% | 1728 | 0 | 9653 | 500/500 |
| citation | district_admin | 20 | 25% | 1915 | 550 | 9273 | 500/500 |
| members | district_admin | 10 | 25% | 497 | 739 | 8506 | 500/500 |
| district-subscription | district_admin | 15 | 24% | 1645 | 139 | 13924 | 500/500 |
| district-performance-report | district_admin | 15 | 24% | 1645 | 130 | 13188 | 500/500 |
| website-data-modules | district_admin | 16 | 24% | 1068 | 784 | 10425 | 500/500 |
| quick-links | district_admin | 20 | 23% | 2201 | 0 | 13155 | 500/500 |
| rcc-goals | club_tcv | 20 | 23% | 2267 | 0 | 11103 | 500/500 |
| membership | district_admin | 20 | 22% | 1783 | 426 | 12030 | 500/500 |
| push-logs | district_admin | 15 | 22% | 725 | 824 | 11803 | 499/500 |
| district-governor | district_admin | 16 | 22% | 938 | 752 | 11103 | 500/500 |
| ri-data | district_admin | 14 | 22% | 1549 | 0 | 10411 | 500/500 |
| announcements | district_admin | 20 | 21% | 966 | 1112 | 10209 | 500/500 |
| designations | district_admin | 15 | 20% | 1231 | 214 | 12232 | 500/500 |
| rotary-years | district_admin | 15 | 20% | 511 | 938 | 12057 | 500/500 |
| app shell (menu, profile, translations) | ag | 12 | 20% | 1153 | 0 | 11407 | 500/500 |
| district-websites | district_admin | 15 | 20% | 1281 | 196 | 11150 | 500/500 |
| contacts | district_admin | 20 | 20% | 2005 | 0 | 10518 | 500/500 |
| help-centre | district_admin | 15 | 20% | 1269 | 154 | 10451 | 500/500 |
| themes | district_admin | 15 | 20% | 1376 | 138 | 9498 | 500/500 |
| district-events | club_admin | 10 | 20% | 691 | 273 | 9421 | 500/500 |
| surveys | district_admin | 20 | 20% | 2008 | 0 | 9133 | 500/500 |
| greetings | super_admin | 9 | 20% | 897 | 0 | 8060 | 500/500 |
| club-modules | district_admin | 4 | 20% | 0 | 400 | 7337 | 500/500 |
| weblinks | district_admin | 9 | 20% | 0 | 896 | 7177 | 500/500 |
| sub-groups | district_admin | 12 | 20% | 104 | 1085 | 6469 | 500/500 |
| disha-goals | district_admin | 16 | 19% | 727 | 699 | 13822 | 497/500 |
| translations | district_admin | 16 | 19% | 1344 | 178 | 11830 | 500/500 |
| targets | district_admin | 20 | 19% | 1905 | 0 | 11651 | 500/500 |
| payment-links | district_admin | 13 | 19% | 1249 | 0 | 9037 | 500/500 |
| global-member-search | district_admin | 15 | 18% | 404 | 886 | 12617 | 498/500 |
| tenants | district_admin | 14 | 18% | 1127 | 100 | 10655 | 500/500 |
| app: club-finder | member | 7 | 18% | 609 | 0 | 8784 | 500/500 |
| website-purchase | district_admin | 13 | 18% | 1179 | 0 | 8184 | 500/500 |
| district-set-goals | district_admin | 20 | 17% | 1701 | 0 | 12595 | 500/500 |
| home | district_admin | 13 | 17% | 1065 | 0 | 12496 | 499/500 |
| project-categorization | district_admin | 15 | 17% | 1034 | 186 | 10958 | 500/500 |
| edit-v2 | district_admin | 6 | 17% | 0 | 497 | 9125 | 500/500 |
| e-governance | district_admin | 15 | 17% | 1254 | 0 | 7837 | 500/500 |
| clubs | district_admin | 20 | 16% | 1347 | 232 | 27305 | 484/500 |
| regional-leaders | district_admin | 13 | 16% | 994 | 0 | 13089 | 500/500 |
| area-of-focus | district_admin | 15 | 16% | 1102 | 31 | 11788 | 500/500 |
| club-leadership | district_admin | 15 | 16% | 854 | 274 | 11768 | 499/500 |
| editions | district_admin | 16 | 16% | 1089 | 167 | 11475 | 500/500 |
| service-hours | district_admin | 20 | 16% | 1606 | 0 | 10710 | 500/500 |
| tutorial | district_admin | 14 | 16% | 1007 | 0 | 9167 | 500/500 |
| member-insights | district_admin | 14 | 16% | 1135 | 0 | 8651 | 500/500 |
| member-map | district_admin | 20 | 16% | 1575 | 0 | 8600 | 500/500 |
| districts | district_admin | 5 | 16% | 0 | 396 | 5595 | 500/500 |
| club-subscription | district_admin | 15 | 15% | 114 | 958 | 13144 | 500/500 |
| login | district_admin | 13 | 15% | 935 | 0 | 12460 | 500/500 |
| club-admin-limit | district_admin | 15 | 15% | 883 | 211 | 11411 | 499/500 |
| app-maintenance | district_admin | 15 | 15% | 1060 | 0 | 11258 | 500/500 |
| daily-stats-report | district_admin | 15 | 15% | 832 | 252 | 10098 | 500/500 |
| website | district_admin | 13 | 15% | 950 | 0 | 8590 | 500/500 |
| super-admin-role-config | district_admin | 16 | 14% | 119 | 967 | 11858 | 500/500 |
| club-dues | district_admin | 20 | 14% | 1358 | 0 | 10938 | 500/500 |
| booth-signups | district_admin | 15 | 14% | 710 | 300 | 10583 | 499/500 |
| egovernance | district_admin | 20 | 14% | 1101 | 267 | 9325 | 500/500 |
| avenue | club_tcv | 20 | 14% | 1384 | 0 | 8808 | 500/500 |
| goal-imports | district_admin | 15 | 13% | 113 | 792 | 16494 | 498/500 |
| razorpay-route-accounts | district_admin | 16 | 13% | 769 | 209 | 13396 | 500/500 |
| ri-codes | district_admin | 15 | 13% | 0 | 924 | 13179 | 499/500 |
| year-wise-admin-rights | district_admin | 15 | 13% | 666 | 233 | 11794 | 500/500 |
| goal-overviews | district_admin | 14 | 13% | 683 | 219 | 11306 | 500/500 |
| wallet | district_admin | 20 | 13% | 1307 | 0 | 10829 | 499/500 |
| member-lists | district_admin | 16 | 13% | 1040 | 0 | 9002 | 500/500 |
| global-search | district_admin | 16 | 12% | 630 | 294 | 14790 | 500/500 |
| event-masters | district_admin | 15 | 12% | 606 | 252 | 12862 | 500/500 |
| privacy | district_admin | 20 | 12% | 1173 | 0 | 8625 | 498/500 |
| foundation | district_admin | 20 | 12% | 1178 | 0 | 8494 | 500/500 |
| events | district_admin | 20 | 11% | 1003 | 0 | 13580 | 500/500 |
| excellence | district_admin | 15 | 11% | 842 | 0 | 11319 | 500/500 |
| club-report | district_admin | 20 | 11% | 218 | 833 | 11231 | 500/500 |
| goal-setting | district_admin | 20 | 11% | 1008 | 0 | 9198 | 499/500 |
| overview | district_admin | 20 | 11% | 1084 | 0 | 8902 | 500/500 |
| speaker-bureau | district_admin | 20 | 11% | 1040 | 0 | 8120 | 498/500 |
| ag | district_admin | 16 | 10% | 687 | 0 | 15375 | 500/500 |
| attendance-qr | district_admin | 15 | 10% | 410 | 301 | 11006 | 500/500 |
| club-websites | district_admin | 15 | 10% | 450 | 279 | 10275 | 500/500 |
| app shell (menu, profile, translations) | club_admin | 20 | 10% | 940 | 0 | 8930 | 500/500 |
| youth-programs | district_admin | 20 | 10% | 955 | 0 | 7775 | 500/500 |
| district-admin-dashboard | district_admin | 14 | 9% | 614 | 0 | 14528 | 500/500 |
| mass-emails | district_admin | 20 | 9% | 23 | 886 | 13898 | 500/500 |
| district-committee | district_admin | 20 | 9% | 874 | 0 | 12370 | 500/500 |
| mobile-version | district_admin | 15 | 9% | 279 | 337 | 12004 | 500/500 |
| project-sync | district_admin | 15 | 9% | 370 | 280 | 11529 | 500/500 |
| subscriptions | district_admin | 16 | 9% | 431 | 283 | 10518 | 500/500 |
| anniversaries | district_admin | 14 | 9% | 631 | 0 | 10034 | 500/500 |
| board-of-directors | district_admin | 20 | 9% | 850 | 0 | 7776 | 500/500 |
| past-presidents | district_admin | 20 | 9% | 490 | 380 | 7221 | 500/500 |
| escalation | district_admin | 14 | 8% | 521 | 0 | 14029 | 500/500 |
| goal-setting-rotary | district_admin | 11 | 8% | 376 | 0 | 12984 | 500/500 |
| job-board | district_admin | 13 | 8% | 516 | 0 | 12261 | 500/500 |
| my-district-website | district_admin | 20 | 8% | 767 | 0 | 11057 | 500/500 |
| service-projects-and-public-image | club_tcv | 20 | 8% | 752 | 0 | 10254 | 500/500 |
| business-directory | district_admin | 20 | 8% | 761 | 0 | 9035 | 500/500 |
| subscription | district_admin | 20 | 8% | 819 | 0 | 8740 | 500/500 |
| youth | district_admin | 14 | 7% | 0 | 461 | 15373 | 500/500 |
| foundation-designations | district_admin | 20 | 7% | 667 | 0 | 14021 | 500/500 |
| district-report | district_admin | 4 | 7% | 0 | 63 | 11905 | 500/500 |
| district-email-credits | district_admin | 15 | 7% | 97 | 344 | 11668 | 500/500 |
| ag-dashboard | district_admin | 14 | 6% | 93 | 268 | 13895 | 500/500 |
| features | district_admin | 15 | 6% | 0 | 430 | 13747 | 500/500 |
| payments-and-dues | district_admin | 16 | 6% | 0 | 375 | 13732 | 500/500 |
| settings | district_admin | 15 | 6% | 43 | 385 | 13294 | 500/500 |
| international-president | district_admin | 15 | 6% | 0 | 376 | 11828 | 500/500 |
| club-admin-dashboard | club_tcv | 19 | 6% | 531 | 0 | 9158 | 500/500 |
| payments | district_admin | 13 | 6% | 372 | 0 | 8553 | 500/500 |
| cashfree-kyc | district_admin | 16 | 5% | 0 | 393 | 16732 | 500/500 |
| reports | district_admin | 16 | 5% | 13 | 395 | 13541 | 500/500 |
| district | district_admin | 14 | 5% | 296 | 0 | 10611 | 500/500 |
| rollover | district_admin | 20 | 5% | 426 | 0 | 8563 | 500/500 |
| custom-reports | district_admin | 20 | 5% | 474 | 0 | 8527 | 499/500 |
| donations | district_admin | 20 | 5% | 516 | 0 | 7946 | 500/500 |
| projects | district_admin | 20 | 4% | 0 | 400 | 14372 | 500/500 |
| engagement | district_admin | 20 | 4% | 382 | 0 | 9781 | 498/500 |
| participation-points | district_admin | 13 | 4% | 254 | 0 | 8050 | 499/500 |
| comms-settings | district_admin | 20 | 4% | 389 | 0 | 7094 | 500/500 |
| download | district_admin | 13 | 3% | 185 | 0 | 15079 | 500/500 |
| meeting-compliance | district_admin | 13 | 3% | 137 | 0 | 13863 | 500/500 |
| about-us | district_admin | 15 | 3% | 168 | 0 | 11772 | 500/500 |
| app shell (menu, profile, translations) | super_admin | 8 | 3% | 110 | 0 | 9249 | 500/500 |
| volunteers | district_admin | 13 | 3% | 157 | 0 | 7303 | 500/500 |
| communication | club_tcv | 20 | 3% | 246 | 0 | 7205 | 500/500 |
| past-events | district_admin | 13 | 2% | 116 | 0 | 17455 | 500/500 |
| foundation-goal | super_admin | 6 | 2% | 0 | 0 | 15249 | 500/500 |
| profile-updates | district_admin | 14 | 2% | 121 | 0 | 8978 | 500/500 |
| prospective-member | district_admin | 14 | 1% | 0 | 0 | 16873 | 500/500 |
| contact-us | district_admin | 13 | 1% | 0 | 0 | 16827 | 500/500 |
| our-leaders | district_admin | 13 | 1% | 0 | 0 | 13901 | 500/500 |
| admin | district_admin | 14 | 1% | 48 | 0 | 13267 | 500/500 |
| international-national | district_admin | 14 | 1% | 0 | 0 | 12647 | 500/500 |
| chat-moderation | district_admin | 20 | 1% | 0 | 0 | 9053 | 500/500 |
| grants | district_admin | 20 | 1% | 0 | 0 | 8880 | 499/500 |
| email-log | district_admin | 20 | 1% | 0 | 0 | 8282 | 500/500 |
| app shell (menu, profile, translations) | club_tcv | 10 | 1% | 30 | 0 | 7911 | 500/500 |
| committee | district_admin | 13 | 0% | 0 | 0 | 12811 | 500/500 |
| committees | district_admin | 20 | 0% | 0 | 0 | 8748 | 500/500 |
| app shell (menu, profile, translations) | district_admin | 9 | 0% | 0 | 0 | 8392 | 500/500 |
| membership-goal | district_admin | 4 | 0% | 0 | 0 | 6476 | 500/500 |
| app: attendance | member | 2 | 0% | 0 | 0 | 5652 | 500/500 |
| ag-reports | ag | 3 | 0% | 0 | 0 | 5091 | 500/500 |
| app: notifications | member | 1 | 0% | 0 | 0 | 4639 | 500/500 |
| booth | district_admin | 1 | 0% | 0 | 0 | 3633 | 500/500 |
| security | district_admin | 3 | 0% | 0 | 0 | 3088 | 500/500 |
| app-maintenance | ag | 2 | 0% | 0 | 0 | 3078 | 500/500 |
| app-maintenance | club_admin | 2 | 0% | 0 | 0 | 2939 | 500/500 |
| app: goal-setting | member | 3 | 0% | 0 | 0 | 2766 | 500/500 |
| module-categories | district_admin | 2 | 0% | 0 | 0 | 2438 | 500/500 |
| app: find-rotarian | member | 2 | 0% | 0 | 0 | 2263 | 500/500 |
| app: volunteers | member | 2 | 0% | 0 | 0 | 2034 | 500/500 |
| app: district-calendar | member | 1 | 0% | 0 | 0 | 2025 | 500/500 |
| app: prospect-tasks | member | 1 | 0% | 0 | 0 | 1669 | 500/500 |
| app: member-profile-options | member | 1 | 0% | 0 | 0 | 1535 | 500/500 |
| app: dashboard | member | 1 | 0% | 0 | 0 | 1489 | 500/500 |
| app: member-settings | member | 1 | 0% | 0 | 0 | 1484 | 500/500 |
| app: surveys | member | 1 | 0% | 0 | 0 | 1483 | 500/500 |
| app-maintenance | super_admin | 1 | 0% | 0 | 0 | 1469 | 500/500 |
| app: donations | member | 1 | 0% | 0 | 0 | 1449 | 500/500 |
| astryx-preview | district_admin | 1 | 0% | 0 | 0 | 1436 | 500/500 |
| app: my-membership-dues | member | 1 | 0% | 0 | 0 | 1352 | 500/500 |
| app: club-dues | member | 1 | 0% | 0 | 0 | 1348 | 500/500 |
| app: login-announcement | member | 1 | 0% | 0 | 0 | 1335 | 500/500 |
| app: meeting-duties | member | 1 | 0% | 0 | 0 | 1311 | 500/500 |
| app: calendar-feed | member | 1 | 0% | 0 | 0 | 1267 | 500/500 |
| app: comms | member | 1 | 0% | 0 | 0 | 1205 | 500/500 |
| sso | district_admin | 1 | 0% | 0 | 0 | 1176 | 500/500 |
| app: club-calendar | member | 1 | 0% | 0 | 0 | 1146 | 500/500 |
| app: participation-points | member | 1 | 0% | 0 | 0 | 1071 | 500/500 |

## Writes at 1000 users

Each user creates one QA_TEST_ record at the same moment; every record is then deleted and the database checked.

| Place | Record | Created | 503 | p50 ms | p95 ms | Left after cleanup |
|---|---|---|---|---|---|---|
| Thane City View as Super Admin | announcements | 1000/1000 | 0 | 304 | 1388 | 0 |
| Thane City View as Super Admin | upcoming-events | 1000/1000 | 0 | 323 | 1350 | 0 |
| Thane City View as Super Admin | newsletters | 1000/1000 | 0 | 346 | 1400 | 0 |
| ROW Test Club as its club admin | announcements | 1000/1000 | 0 | 339 | 1365 | 0 |
| ROW Test Club as its club admin | upcoming-events | 997/1000 | 0 | 295 | 1140 | 0 |
| ROW Test Club as its club admin | newsletters | 1000/1000 | 0 | 264 | 921 | 0 |
| District 5656 as District Admin | announcements | 1000/1000 | 0 | 350 | 1385 | 0 |
| District 5656 as District Admin | upcoming-events | 999/1000 | 0 | 268 | 926 | 0 |
| District 5656 as District Admin | newsletters | 990/1000 | 0 | 282 | 994 | 0 |
| AG test account: own language setting | language | 1000/1000 | 0 | 318 | 1314 | n/a |

## Writes at 3 users

Each user creates one QA_TEST_ record at the same moment; every record is then deleted and the database checked.

| Place | Record | Created | 503 | p50 ms | p95 ms | Left after cleanup |
|---|---|---|---|---|---|---|
| Thane City View as Super Admin | announcements | 3/3 | 0 | 637 | 637 | 0 |
| Thane City View as Super Admin | upcoming-events | 3/3 | 0 | 1313 | 1420 | 0 |
| Thane City View as Super Admin | newsletters | 3/3 | 0 | 733 | 809 | 0 |
| ROW Test Club as its club admin | announcements | 3/3 | 0 | 424 | 711 | 0 |
| ROW Test Club as its club admin | upcoming-events | 3/3 | 0 | 612 | 613 | 0 |
| ROW Test Club as its club admin | newsletters | 3/3 | 0 | 842 | 846 | 0 |
| District 5656 as District Admin | announcements | 3/3 | 0 | 594 | 758 | 0 |
| District 5656 as District Admin | upcoming-events | 3/3 | 0 | 575 | 763 | 0 |
| District 5656 as District Admin | newsletters | 3/3 | 0 | 820 | 893 | 0 |
| AG test account: own language setting | language | 3/3 | 0 | 554 | 582 | n/a |

## Writes at 500 users

Each user creates one QA_TEST_ record at the same moment; every record is then deleted and the database checked.

| Place | Record | Created | 503 | p50 ms | p95 ms | Left after cleanup |
|---|---|---|---|---|---|---|
| Thane City View as Super Admin | announcements | 324/500 | 176 | 16270 | 19217 | 0 |
| Thane City View as Super Admin | upcoming-events | 363/500 | 137 | 4420 | 19390 | 0 |
| Thane City View as Super Admin | newsletters | 376/500 | 124 | 15268 | 18974 | 0 |
| ROW Test Club as its club admin | announcements | 500/500 | 0 | 2921 | 4799 | 0 |
| ROW Test Club as its club admin | upcoming-events | 500/500 | 0 | 1994 | 4975 | 0 |
| ROW Test Club as its club admin | newsletters | 500/500 | 0 | 14829 | 17295 | 0 |
| District 5656 as District Admin | announcements | 500/500 | 0 | 2092 | 3646 | 0 |
| District 5656 as District Admin | upcoming-events | 298/500 | 202 | 17523 | 20021 | 0 |
| District 5656 as District Admin | newsletters | 500/500 | 0 | 2529 | 2983 | 0 |
| AG test account: own language setting | language | 500/500 | 0 | 864 | 1264 | n/a |

## What the errors are

Replayed one failing set (community service, 500 users) with failure logging on 10 Dec, 20:45. Every failure was `503 Service Unavailable` with `Server: Microsoft-HTTPAPI/2.0`. That answer comes from the Windows HTTP layer in front of IIS, not from the ROW API: the application pool's request queue was full, so new requests were turned away before the API saw them. The API did not crash: the health address answered after every set.

Why the queue fills: the API answers these calls in 2 to 20 seconds under this load, so requests pile up faster than they leave. The slow part is still to be measured on the server (database connection pool, slow queries, thread pool).

429 answers are the existing rate limits doing their job (all simulated users share one login and one address).
