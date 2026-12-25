#!/usr/bin/env bash
# First-time setup on an Ubuntu server (Ionos VPS or cloud server). Safe to run again.
#   sudo ./deploy/install.sh app.example.ca
set -euo pipefail
cd "$(dirname "$0")/.."
DOMAIN=${1:-}
[[ $DOMAIN =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo "Usage: sudo ./deploy/install.sh app.example.ca"; exit 1; }
[[ $EUID -eq 0 ]] || { echo "Run this with sudo."; exit 1; }

# Never take over a server that already runs websites.
if ! docker compose ps -q web 2>/dev/null | grep -q . && { cat /proc/net/tcp /proc/net/tcp6 2>/dev/null || true; } | awk '$4 == "0A" && $2 ~ /:(0050|01BB)$/ {f=1} END {exit !f}'; then
  echo "Something on this server already uses the web ports (80/443), so another site may be running here."
  echo "Nothing was changed."
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  apt-get update -q
  apt-get install -y -q docker.io docker-compose-v2 docker-buildx
fi

# Building needs about 2 GB of memory; add swap on small servers that have none.
if (( $(awk '/MemTotal/{print $2}' /proc/meminfo) < 3500000 )) && [[ -z $(swapon --noheadings) && ! -e /swapfile ]]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if [[ ! -e .env ]]; then
  (umask 077; cat > .env <<EOF
DOMAIN=$DOMAIN
DB_PASSWORD=$(openssl rand -hex 24)
SESSION_SECRET=$(openssl rand -hex 32)
SEED_PASSWORD=$(openssl rand -hex 8)
EOF
  )
else
  sed -i "s/^DOMAIN=.*/DOMAIN=$DOMAIN/" .env
fi

docker compose up -d --build --wait --wait-timeout 300
printf '15 3 * * * root %q >/dev/null\n' "$PWD/deploy/backup.sh" > /etc/cron.d/cleanops-backup

echo
echo "Running at https://$DOMAIN (the first visit can take a minute while the certificate is issued)."
echo "Password for every test account: $(sed -n 's/^SEED_PASSWORD=//p' .env)"
