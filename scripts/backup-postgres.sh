#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -f .env ]]; then
  echo "Missing .env. Copy .env.example to .env first." >&2
  exit 1
fi
set -a
source .env
set +a
mkdir -p backups
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="backups/arktribehq-${stamp}.dump"
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-arktribehq}" -d "${POSTGRES_DB:-arktribehq}" --format=custom > "$file"
echo "Backup written: $file"
