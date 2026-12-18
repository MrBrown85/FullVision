# Alignment Plan (2026-11-13)

The work Colin kept on Nov 13 to bring FullVision in line with established gradebooks: safer mark saving, a database the repo can rebuild, type checks, smaller files, and the rest of the student page. It followed the handoff review (`handoff-review-plan.md`, S19). Wave 0 rulings: DECISIONS.md, "Wave 0 rulings (2026-11-13)". The full plan and its log are in git history.

Done, and carried on in their own plans: the comparison tool's review, one mark saves one mark (`one-mark-save-design.md`, `docs/write-path-plan.md`), the rebuildable database (`docs/database-rebuild.md`), the type check and file-size limit in CI, strict types (`typecheck-rest-plan.md`), ES modules (`es-modules-plan.md`), the first pieces out of `report-questionnaire` and `dash-class-manager`, the `public` schema grant closed.

## Open From This Plan

For Colin to decide (Nov 13 list; each may be settled since, check before building):

1. Unsure: built? Step 1 of mark saving, Undo sends each call once.
2. The phone's Undo after a score tap: no design for where it sits or when it shows (`device-only-to-server-plan.md`, Undo Last Marking).
3. Opened: where a teacher sees that a returned piece was opened, and the line the privacy page needs.
4. Whether the graders follow the roster's sort (today both use last name).
5. Class Results "before": a same-date piece made earlier is never listed as before. A one-line `calc.js` fix that changes what the card lists.
6. Whether to do the rewrite most of the questionnaire file's remaining pieces need (`questionnaire-file-map.md`).
7. Card follow-ups needing a deploy or migration: in `docs/ROADMAP.md` 1.8.
8. Settings on two computers: which per-device choices follow the teacher (`two-tabs-design.md`).

Found and not started:

- A piece made offline takes the time it reached the server; a restored class loses made-order.
- CI's schema snapshot does not cover `fv_private`.
- The Focus Area pick has no server column; how a teacher sets it is not settled.
- Three ignored arguments: `_oldSettingsWrite(params, options)` (`shared/data-config-settings`), `getObservationTemplates(cid)` (`shared/data-observations`), an unguarded `CURRICULUM_INDEX[courseTag]` (`shared/data-curriculum-index`).
- A Best or Lowest report line can name a different piece than the comment bank when three or more tie across competencies.

Parked:

- Speed limits (#49): set one only outside the spread of ten runs on `main`.
- Coverage of `calc.js` (#50): one hour's try; dropped if it does not work as is.
- The curriculum files' move (#39): only with a change that already touches those paths.
- Who owns a class (#5): with the first co-teacher work.
- Subfolders in `teacher/` (#38): now item 3 of `docs/decisions/2026-12-17-five-structure-changes.md`.
