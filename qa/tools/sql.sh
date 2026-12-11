#!/bin/bash
# usage: bash qa/tools/sql.sh "<sql>"   (row_production; login from row/db.txt, never printed)
. /e/websites/row/qa/tools/dbenv.sh
"$MYBIN/mysql.exe" --defaults-extra-file="$DBCNF" --table row_production -e "$1" 2>&1
