"""Lists every row of the local copy that still carries QA_TEST_ in any text column (all tables), plus the two throwaway members.
usage: python scan_left.py"""
import lib
from lib import sql
def scan():
    cols = sql("select table_name, group_concat(concat('`',column_name,'`') separator '|') from information_schema.columns c join information_schema.tables t using (table_schema, table_name) "
               "where table_schema='row_prod_copy' and t.table_type='BASE TABLE' and data_type in ('varchar','text','mediumtext','longtext','char','tinytext') group by table_name")
    left = {}
    for line in cols.splitlines():
        tb, cs = line.split("\t")
        where = " or ".join(f"{c} like '%QA\\\\_TEST\\\\_%'" for c in cs.split("|"))
        n = sql(f"select count(*) from `{tb}` where {where}")
        if n.isdigit() and int(n) > 0: left[tb] = int(n)
        elif not n.isdigit(): print("  scan error", tb, n[:100])
    return left
if __name__ == "__main__":
    print("tables scanned; rows with QA_TEST_:", scan() or "none")
    print("no-hard-delete triggers on:", sql("select group_concat(distinct event_object_table) from information_schema.triggers where trigger_schema='row_prod_copy' and action_statement like '%Hard delete%'"))
