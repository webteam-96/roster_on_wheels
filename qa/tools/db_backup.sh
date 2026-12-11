#!/bin/bash
# Full dump of row_production before the QA write tests. Output: _local/backups (gitignored).
. "$(dirname "$0")/dbenv.sh"
out="/e/websites/row/_local/backups/row_production-pre-qa-$(date +%Y%m%d-%H%M).sql.gz"
"$MYBIN/mysqldump.exe" --defaults-extra-file="$DBCNF" --single-transaction --quick --routines --triggers --no-tablespaces row_production | gzip > "$out"
echo "exit ${PIPESTATUS[0]} $(ls -la "$out")"
