#!/usr/bin/env bash
# Full backup of the self-hosted (production) Supabase, without stopping it.
#
#   From your computer:  ssh user0 'bash -s' < scripts/backup-supabase.sh
#   With a name:         ssh user0 'bash -s -- before-audit-batch-2' < scripts/backup-supabase.sh
#   On the server:       ./backup-supabase.sh [name]
#
# Writes ~/deploy/supabase/backups/<date>-<time>[-name]/ on the server:
#   globals.sql      database roles
#   postgres.dump    the main database (pg_restore format)
#   _supabase.dump   Supabase's internal database
#   storage.tar      uploaded files, with the attributes that hold their content type
#   config.tar       docker files and .env: SECRET
#   db-config.tar    database settings, including its encryption key: SECRET
#   SHA256SUMS       checksums
#
# Nothing has to stop: pg_dump reads one consistent snapshot of a running database. Files are
# copied after the database, so every file the database knows about is in the copy.
# Old backups are never deleted. Restore steps: docs/infra/SELF_HOSTED_SUPABASE.md.
set -euo pipefail
umask 077

ROOT="${SUPABASE_DIR:-$HOME/deploy/supabase}"
DB="${SUPABASE_DB_CONTAINER:-supabase-db}"
LABEL="${1:-}"

fail() { echo "BACKUP FAILED: $*" >&2; exit 1; }

[[ "$LABEL" =~ ^[A-Za-z0-9_-]*$ ]] || fail "the name can only have letters, numbers, - and _"
[[ -d "$ROOT/docker/volumes/storage" ]] || fail "$ROOT/docker/volumes/storage does not exist"
[[ "$(docker inspect -f '{{.State.Running}}' "$DB" 2>/dev/null)" == true ]] ||
  fail "container $DB is not running"

mkdir -p "$ROOT/backups"
exec 9>"$ROOT/backups/.lock"
flock -n 9 || fail "another backup is running"

need_kb=$(($(du -sk "$ROOT/docker/volumes/storage" | cut -f1) + 2 * 1024 * 1024))
free_kb=$(df -Pk "$ROOT/backups" | awk 'NR==2 {print $4}')
((free_kb > need_kb)) || fail "not enough disk space ($((free_kb / 1024)) MB free)"

final="$ROOT/backups/$(date +%F-%H%M%S)${LABEL:+-$LABEL}"
work="$final.partial"
mkdir "$work"
trap 'echo "BACKUP FAILED. The unfinished copy is in $work" >&2' ERR

# stdin is closed for docker, because the script itself may arrive on stdin.
db() { docker exec "$DB" "$@" </dev/null; }

echo "Databases"
db pg_dumpall -U supabase_admin --globals-only >"$work/globals.sql"
for name in postgres _supabase; do
  db pg_dump -U supabase_admin -Fc "$name" >"$work/$name.dump"
done

echo "Uploaded files"
# 1 = a file changed while it was read. Uploads during a backup are normal, so that is only noted.
tar --xattrs --xattrs-include='user.*' -C "$ROOT/docker/volumes" -cf "$work/storage.tar" storage || {
  code=$?
  ((code == 1)) || fail "copying the uploaded files (tar exit code $code)"
  echo "  note: files were being uploaded during the copy"
}

echo "Configuration"
db tar -C /etc -cf - postgresql-custom >"$work/db-config.tar"
tar -C "$ROOT/docker" --exclude='volumes/db/data' --exclude='volumes/storage' \
  -cf "$work/config.tar" .

echo "Checking"
for name in postgres _supabase; do
  # Reads the whole archive, not only its table of contents.
  docker exec -i "$DB" pg_restore -f /dev/null <"$work/$name.dump"
done
grep -q "CREATE ROLE" "$work/globals.sql" || fail "globals.sql has no roles"
stored=$(find "$ROOT/docker/volumes/storage" -type f | wc -l)
copied=$(tar -tvf "$work/storage.tar" | grep -c '^-')
((copied > 0 && copied + 20 >= stored)) || fail "only $copied of $stored uploaded files were copied"
(cd "$work" && sha256sum -- *.sql *.dump *.tar >SHA256SUMS && sha256sum --quiet -c SHA256SUMS)

mv "$work" "$final"
trap - ERR
echo "BACKUP COMPLETE: $final"
echo "  $copied of $stored uploaded files"
ls -lh "$final"
