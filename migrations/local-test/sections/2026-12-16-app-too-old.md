# A Function Can Refuse an App That Is Too Old (2026121720, 2026-12-16)

`../2026121720_app_too_old.sql` adds `fv_app_too_old(integer)` and `fv_require_app(integer)`. Nothing calls them yet. Rules: `docs/migrations.md`, "When the old shape can't be kept". Never against `gradebook-prod`.

How it was run: a throwaway PostgreSQL 17 (Postgres.app), a database made ICU en-US, rebuilt from the repo with `scripts/db-rebuild.mjs --check` (every part matches), then:

- The file twice, on the rebuilt database and on one whose baseline already has the two functions. Every run finishes and the second changes nothing. With `fv_require_app` replaced by another body first, the file stops at its guard with nothing changed.
- `app-too-old.sql`: a test function and a read that call `fv_require_app(3)` first, and a stub whose body is `fv_app_too_old(3)`, called as `authenticated` with the headers PostgREST sets. 37 of 37 calls answered as expected. Refused, always with PT503, the number 3, the hint and "network": no header, empty, null, words, negative, a fraction, 20 digits, two values, a line break, not JSON, JSON that is not an object, and one below. Let through: 3, 12, and no headers at all. The stub refuses every call. A refused save wrote no row; a read in a read-only transaction is refused the same way. `anon` may call neither.
- `app-too-old-undo.sql`: it stops while a function still uses them, and otherwise leaves the catalog as it was (`pg_dump --schema-only`, compared). Safe to run twice.
- The baseline with the file in it rebuilds and `--check` matches. `npm run test:db` passes on it.

Not run: PostgREST, which is not installed here. That PT503 becomes HTTP 503 follows PostgREST's rule for `PTxyz`, which `save_categories`' PT409 (2026121607) already relies on.
