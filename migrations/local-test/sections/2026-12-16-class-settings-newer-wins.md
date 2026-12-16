# Class Settings: the Newer Change Wins (2026121608, 2026-12-16)

`class_settings_newer_wins.py` proves `../2026121608_class_settings_newer_wins.sql`, migration M16 of the move of device-only teacher work to the server (step 3). Template, copies and seeding as `categories_version.py` (`step3_common.py`); the template holds 2026121601, which this file needs. Never against gradebook-prod.

```bash
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> PG8000_PATH=<dir> python3 class_settings_newer_wins.py
FV_NONSUPER=<role> ... python3 class_settings_newer_wins.py                                             # as a role that is not a superuser
```

What it changes: `course` gains `setting_changed` (an empty object on every class); `update_course` gains `p_made_ms_ago bigint default null` as its last argument (the old signature is dropped in the same transaction), works out when the change was made with 2026121601's `fv_private.change_time`, and leaves out of the write each setting whose held change is newer. A setting with no time of its own is no newer than the class's floor, `least(updated_at, when the file was first applied)`, kept in `setting_changed._floor` at the first write. One row (`course_settings`) is added to `fv_newer_wins_marker`. No setting's value changes.

What it checks, in five scenarios: `rule` (two devices changing different settings both stand; an older change arriving later does not beat a newer one and is no error; no age is now; the same key twice is one save; another teacher is refused); `floor` (a class last saved three days ago with the file applied a day ago takes a change made two days ago and not one made four days ago, also after another setting's save has moved `updated_at`; a class saved after the file refuses a change older than the file); `race` (two sessions changing different settings of one class at once, 200 times: both stand); `apply` (as M15's, and a second run does not move the marker); `undo` (the fast stop and the full removal, each twice, and the file again after each).

Result on 2026-12-16, PostgreSQL 17 (Postgres.app), ICU `en-US`: 65 of 65 ok, and 71 of 71 as a role that is not a superuser. Both files applied to one copy in either order. Not run in a C-locale database or under other time zones: times are written as UTC text in a fixed format, as 2026121601 does, whose own run covers three zones.
