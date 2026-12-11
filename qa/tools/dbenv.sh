# Sourced: writes a private MySQL option file from row/db.txt (first block) so the password never appears on a command line.
DBCNF="E:/websites/row/_local/qa-my.cnf"
pw=$(grep -m1 -i '^pass' "/e/websites/row/row/db.txt" | sed -E 's/^[^:]*:\s*//' | tr -d '\r')
printf '[client]\nhost=163.128.34.90\nport=3307\nuser=Mysql_admin_User\npassword="%s"\n' "$pw" > "$DBCNF"
MYBIN="/c/Program Files/MySQL/MySQL Server 8.4/bin"
