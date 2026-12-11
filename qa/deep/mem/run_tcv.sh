#!/bin/bash
# Thane City View cycle: create + edit, exports / access, then remove from club.
cd /e/websites/row/qa/deep/mem
export PYTHONIOENCODING=utf-8
python m_members.py club_tcv > run_tcv1.log 2>&1
MID=$(grep -oE "^MID [0-9]+" run_tcv1.log | tail -1 | cut -d' ' -f2)
[ -z "$MID" ] && { echo "no MID" >> run_tcv1.log; exit 1; }
python m_members2.py club_tcv $MID > run_tcv2.log 2>&1
python m_members2.py club_tcv $MID remove > run_tcv3.log 2>&1
