#!/usr/bin/env bash
# Online SQLite backup for Catatouille.
#
#   DATABASE_PATH=/var/lib/catatouille/catatouille.sqlite \
#   BACKUP_DIR=/var/backups/catatouille deploy/backup.sh
#
# Uses `sqlite3 .backup`, which is safe while the API is running because it
# copies a consistent snapshot instead of the raw file.
set -euo pipefail

DATABASE_PATH=${DATABASE_PATH:-/var/lib/catatouille/catatouille.sqlite}
BACKUP_DIR=${BACKUP_DIR:-/var/backups/catatouille}
RETENTION_DAYS=${RETENTION_DAYS:-14}

if [[ ! -f "$DATABASE_PATH" ]]; then
  echo "Database not found at $DATABASE_PATH" >&2
  exit 1
fi

if ! command -v sqlite3 >/dev/null 2>&1; then
  echo "sqlite3 is required for consistent backups (install the sqlite3 package)" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
target="$BACKUP_DIR/catatouille-$(date -u +%Y%m%dT%H%M%SZ).sqlite"

sqlite3 "$DATABASE_PATH" ".backup '$target'"

echo "Backup written to $target"

if [[ "$RETENTION_DAYS" -gt 0 ]]; then
  find "$BACKUP_DIR" -maxdepth 1 -name 'catatouille-*.sqlite' -mtime +"$RETENTION_DAYS" -delete
fi
