import sqlite3, sys
c = sqlite3.connect('/home/claude/cleanops/prisma/dev.db')
print("\n".join("|".join(map(str, r)) for r in c.execute(sys.argv[1])))
