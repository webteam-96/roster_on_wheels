#!/bin/bash
# usage: bash qa/load/run.sh <label> <vus> [vus...]    e.g. bash qa/load/run.sh before 10 50 100 250 500
# Samples MySQL threads every 5 s during each step (the only server-side numbers reachable from this PC).
cd /e/websites/row
. qa/tools/dbenv.sh
label=$1; shift
python qa/tools/load_tokens.py || exit 1
mkdir -p qa/evidence/load
for v in "$@"; do
  echo "== $label: $v VUs"
  ( while true; do "$MYBIN/mysql.exe" --defaults-extra-file="$DBCNF" -N -e "select now(), (select variable_value from performance_schema.global_status where variable_name='Threads_connected'), (select variable_value from performance_schema.global_status where variable_name='Threads_running'), (select count(*) from information_schema.processlist where command<>'Sleep' and time>2)" 2>/dev/null; sleep 5; done ) > qa/evidence/load/$label-$v-mysql.tsv &
  sampler=$!
  "/c/Program Files/k6/k6.exe" run --quiet -e STAGE=$v -e HOLD=${HOLD:-90s} ${ROLE:+-e ROLE=$ROLE} -e TOKENS=../tmp/load-tokens.json -e OUT=../evidence/load/$label-$v.json qa/load/journeys.k6.js 2> qa/evidence/load/$label-$v.err | tail -1
  rc=$?
  kill $sampler 2>/dev/null
  if grep -q "thresholds on metrics" qa/evidence/load/$label-$v.err; then echo "STOPPED by threshold at $v VUs"; break; fi
  sleep 30
done
