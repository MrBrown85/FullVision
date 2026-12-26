// @ts-check
/* grader-group-rows-kinds.js — What a member's line holds on each kind of rubric, for the grader's rows graded for
   each student (G3; teacher/grader-group-rows.js says what is drawn and why):
   - the columns: the four levels (a rubric with no columns of its own, a Single-Point rubric, competencies), each
     with − | +; or a rubric's own columns (Six-Point and the like, shared/rubric-scale.js), stored as the level and
     ± each counts as, with no − | + of their own, as the grader's own buttons do;
   - an Advanced Rubric's checklist for one member, their own ticks (stored per student as today), a tick moving
     their level as the grader's checklist does (RubricChecks.levelAfterTick).
   The comment boxes are grader-group-rows-notes.js's. Every write goes through Grader. */
import { RubricChecks } from '../shared/rubric-checks.ts';
import { esc } from '../shared/html.ts';

export const GraderRowKinds = (function () {
  'use strict';
  var W = window;

  /* The rubric of `a` when it has columns of its own, else null. */
  function scaled(cid: string, a: FvAssessment | null | undefined) {
    var rubric = a && a.rubricId ? getRubricById(cid, a.rubricId) : null;
    return W.RubricScale && W.RubricScale.has(rubric) ? rubric : null;
  }
  /* True on a Single-Point rubric. */
  function single(cid: string, a: FvAssessment | null | undefined) {
    var rubric = a && a.rubricId ? getRubricById(cid, a.rubricId) : null;
    return !!rubric && rubricStyle(rubric) === 'single_point';
  }

  /* The grid's columns in the class's order: { k, head, sub, word, tone, steps }. `k` is what a cell picks and a key
     types; `sub` is a rubric column's name under its number; `steps` is whether the chosen cell holds − | +. */
  function cols(cid: string, a: FvAssessment | null | undefined): import('../types/strict/L1-16').GrCol[] {
    var rubric = scaled(cid, a);
    if (!rubric) {
      return levelOrderFor(cid).map(function (lv: number) {
        var word = scoreLevelText(lv, 0);
        return { k: lv, head: word, word: word, tone: lv, steps: true };
      });
    }
    return W.RubricScale.keys(rubric, levelOrderFor(cid)).map(function (k: number) {
      return {
        k: k,
        head: String(k),
        sub: W.RubricScale.name(rubric, k),
        word: W.RubricScale.label(rubric, k),
        tone: W.RubricScale.tone(rubric, k),
        steps: false,
      };
    });
  }
  /* What `sid` holds on row `rowId`, as a column: { k, mod } (k 0 for nothing). */
  function now(cid: string, a: FvAssessment, sid: string, rowId: string): import('../types/strict/L1-16').GrNow {
    var held = W.GraderGroupRows.held(cid, sid, a.id, rowId);
    var rubric = scaled(cid, a);
    if (!rubric) return { k: held.level, mod: normalizeScoreMod(held.level, held.mod) };
    return { k: held.level ? W.RubricScale.fromStored(rubric, held.level, held.mod) : 0, mod: 0 };
  }
  /* Column `k` (0 clears) for `sid` on row `rowId`. */
  function write(cid: string, a: FvAssessment, sid: string, rowId: string, k: number) {
    var rubric = scaled(cid, a);
    var stored = k && rubric ? W.RubricScale.toStored(rubric, k) : null;
    if (rubric) Grader.setLevel(cid, sid, a.id, rowId, stored ? stored.level : 0, stored ? stored.mod : 0);
    else Grader.setLevel(cid, sid, a.id, rowId, k, 0);
  }
  /* The column a number key names: on a rubric with its own columns, any of them; else 1 to 4. 0 for none. */
  function keyOf(cid: string, a: FvAssessment | null | undefined, key: unknown) {
    var n = Number(key);
    if (!(n >= 1 && n <= 6)) return 0;
    var rubric = scaled(cid, a);
    if (rubric) return W.RubricScale.isKey(rubric, n) ? n : 0;
    return n <= 4 ? n : 0;
  }

  /* ── An Advanced Rubric's checklist, for one member ──────────── */

  /* Row `rowId`'s checklist with `sid`'s ticks: a column a level, each box their own. */
  // html-safe: check labels through esc; ids are ours; levels are numbers
  function checklistHtml(cid: string, a: FvAssessment, crit: import('../types/strict/L1-16').GrCrit, sid: string) {
    var ticked = getRubricCheckIds(cid, sid, a.id);
    var at = now(cid, a, sid, crit.id).k;
    return cols(cid, a)
      .map(function (col: import('../types/strict/L1-16').GrCol) {
        return (
          '<div class="rsg-checklist-col l' +
          col.tone +
          (at === col.k ? ' is-chosen' : '') +
          '" data-level="' +
          col.k +
          '" data-level-name="' +
          esc(col.word) +
          '">' +
          RubricChecks.checksAt(crit, col.k)
            .map(function (check: import('../shared/rubric-checks.ts').RubricCheck) {
              return (
                '<label class="rsg-check grdt-check"><input type="checkbox" data-gr-tick="' +
                esc(check.id) +
                '" data-sid="' +
                sid +
                '" data-row="' +
                esc(crit.id) +
                '"' +
                (ticked.indexOf(check.id) >= 0 ? ' checked' : '') +
                '><span>' +
                esc(check.label) +
                '</span></label>'
              );
            })
            .join('') +
          '</div>'
        );
      })
      .join('');
  }
  /* The chip's words for `sid`'s ticks on `crit`: their count, or Checklist. */
  function checksChip(cid: string, a: FvAssessment, crit: import('../types/strict/L1-16').GrCrit, sid: string) {
    return RubricChecks.tickedCount(crit, getRubricCheckIds(cid, sid, a.id)).ticked;
  }
  /* A box ticked or not for `sid`: saved, then their level moves to the one the boxes suggest unless they hold
     another picked by hand (as the grader's checklist does). False when their work takes no score. */
  function tick(cid: string, a: FvAssessment, sid: string, rowId: string, checkId: string, on: boolean) {
    var crit = _rubricCriterionById(cid, a, rowId);
    if (!crit || (on && isScoreLocked(cid, sid, a.id))) return false;
    var before = getRubricCheckIds(cid, sid, a.id);
    var after = Grader.setTick(cid, sid, a.id, checkId, on);
    var current = now(cid, a, sid, rowId).k;
    var next = RubricChecks.levelAfterTick(crit, current, before, after);
    if (next !== current) write(cid, a, sid, rowId, next);
    return true;
  }

  return {
    checklistHtml: checklistHtml,
    checksChip: checksChip,
    cols: cols,
    keyOf: keyOf,
    now: now,
    scaled: scaled,
    single: single,
    tick: tick,
    write: write,
  };
})();

window.GraderRowKinds = GraderRowKinds; // bridge until the classic files that read it import it
