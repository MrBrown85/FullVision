# Live Checks

Two runs watch the live site; neither gates a merge. `live-student.yml` runs nightly against the live database from main's code; `live-site.yml` runs after a push to `production` against fullvision.ca. A failure opens or updates one issue (`scripts/live-report.mjs`). How to read them: `docs/testing.md`, "Live checks".

- **Built:** both runs (#2762, #2774).
- **Not built:** alerts beyond the GitHub issue; a check of the Supabase edge functions' own logs.
