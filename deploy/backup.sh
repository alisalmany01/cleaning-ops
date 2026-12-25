#!/usr/bin/env bash
# Nightly copy of the database and photos into ./backups, database kept 14 days.
# It sits on the same server, so also turn on server backups or copy it elsewhere.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups/photos
f=backups/db-$(date +%F).sql.gz
docker compose exec -T db pg_dump -U cleanops --clean --if-exists cleanops | gzip > "$f.part"
mv "$f.part" "$f"
docker compose cp -q app:/data/uploads/. backups/photos/ 2>/dev/null || docker compose cp app:/data/uploads/. backups/photos/
find backups -maxdepth 1 -name 'db-*.sql.gz' -mtime +14 -delete
