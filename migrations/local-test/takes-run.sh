#!/bin/zsh
# A take saved as it is recorded (2026120108): the whole rehearsal from a fresh rebuild, under ICU en-US and under C,
# in one run (sections/2026-12-01-takes.md). Needs PostgreSQL 17's bin on PATH, PGPORT (a throwaway cluster, never
# gradebook-prod) and PG8000_PATH. Run from the repo's root.
set -e
export PGHOST=${PGHOST:-127.0.0.1} PGUSER=${PGUSER:-postgres}
U=postgresql://$PGUSER@$PGHOST:$PGPORT
for db in fv_tk fv_tk_c; do
  psql $U/postgres -qc "drop database if exists $db with (force)"
  if [ $db = fv_tk ]; then
    psql $U/postgres -qc "create database $db template template0 locale_provider icu icu_locale 'en-US' lc_collate 'en_US.UTF-8' lc_ctype 'en_US.UTF-8'"
  else
    psql $U/postgres -qc "create database $db template template0 locale 'C'"
  fi
  DATABASE_URL=$U/$db node scripts/db-rebuild.mjs --check > /dev/null
  echo "== $db ($(psql $U/$db -Atc "select datlocprovider::text || ' ' || coalesce(datlocale, datcollate) from pg_database where datname = current_database()"))"
  (cd migrations/local-test && PGDATABASE=$db python3 takes.py | grep -v '^PASS')
done
