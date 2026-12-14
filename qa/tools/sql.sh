#!/bin/bash
# usage: bash qa/tools/sql.sh "<sql>"   (row_production; login from row/db.txt, never printed)
# QA_DB_LOCAL=1: the local copy (127.0.0.1:3317, row_prod_copy) instead, to match a local QA_BASE.
if [ -n "$QA_DB_LOCAL" ]; then
  "/c/Program Files/MySQL/MySQL Server 8.4/bin/mysql.exe" -h127.0.0.1 -P3317 -uroot --table row_prod_copy -e "$1" 2>&1
  exit
fi
. /e/websites/row/qa/tools/dbenv.sh
"$MYBIN/mysql.exe" --defaults-extra-file="$DBCNF" --table row_production -e "$1" 2>&1
