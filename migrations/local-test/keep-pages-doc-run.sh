#!/bin/zsh
# Keep Pages and .doc (2026120106): the whole rehearsal from a fresh rebuild, under ICU en-US and under C, in one
# run (sections/2026-12-01-keep-pages-doc.md). Needs PostgreSQL 17's bin on PATH, PGPORT (a throwaway cluster,
# never gradebook-prod) and PG8000_PATH. Run from the repo's root.
set -e
export PGHOST=${PGHOST:-127.0.0.1} PGUSER=${PGUSER:-postgres}
U=postgresql://$PGUSER@$PGHOST:$PGPORT
BUCKET="insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('work-originals', 'work-originals', false, 20971520, array['application/vnd.openxmlformats-officedocument.wordprocessingml.document'])"
for db in fv_kf fv_kf_c; do
  psql $U/postgres -qc "drop database if exists $db"
  if [ $db = fv_kf ]; then
    psql $U/postgres -qc "create database $db template template0 locale_provider icu icu_locale 'en-US' lc_collate 'en_US.UTF-8' lc_ctype 'en_US.UTF-8'"
  else
    psql $U/postgres -qc "create database $db template template0 locale 'C'"
  fi
  DATABASE_URL=$U/$db node scripts/db-rebuild.mjs --check > /dev/null
  psql $U/$db -qc "$BUCKET"
  echo "== $db ($(psql $U/$db -Atc "select datlocprovider::text || ' ' || coalesce(datlocale, datcollate) from pg_database where datname = current_database()"))"
  (cd migrations/local-test && PGDATABASE=$db python3 keep_pages_doc.py | grep -v '^PASS')
done
