# The History of Marks

The database's own history of rubric levels, competency levels and checklist ticks (`docs/decisions/2026-12-10-mark-audit.md`): `migrations/2026121005_mark_audit.sql`, a table, `mark_audit`, written by triggers on `rubric_score`, `tag_score` and `rubric_check_score`, purged at 2 years; a piece deleted for good keeps its history. Drafted in #2590, not applied; nothing in the app reads it yet. The score and term rating history it sits beside is 2026121004 (#2581, applied Dec 10). Not built: any screen that shows a mark's history.
