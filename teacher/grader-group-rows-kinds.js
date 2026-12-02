// @ts-check
/* grader-group-rows-kinds.js — What a member's line holds on each kind of rubric, for the grader's rows graded for
   each student (G3; teacher/grader-group-rows.js says what is drawn and why):
   - the columns: the four levels (a rubric with no columns of its own, a Single-Point rubric, competencies), each
     with − | +; or a rubric's own columns (Six-Point and the like, shared/rubric-scale.js), stored as the level and
     ± each counts as, with no − | + of their own, as the grader's own buttons do;
   - an Advanced Rubric's checklist for the member chosen, their own ticks (stored per student as today), a tick
     moving their level as the grader's checklist does (RubricChecks.levelAfterTick);
   - a Single-Point rubric's own marks for each member: Work On and Went Beyond.
   Every write goes through Grader. */
/** @type {any} */ (window).GraderRowKinds = (function () {
  'use strict';
  var W = /** @type {any} */ (window);

  /* The rubric of `a` when it has columns of its own, else null. */
  function scaled(cid, a) {
    var rubric = a && a.rubricId ? getRubricById(cid, a.rubricId) : null;
    return W.RubricScale && W.RubricScale.has(rubric) ? rubric : null;
  }
  /* True on a Single-Point rubric. */
  function single(cid, a) {
    var rubric = a && a.rubricId ? getRubricById(cid, a.rubricId) : null;
    return !!rubric && rubricStyle(rubric) === 'single_point';
  }

  /* The grid's columns in the class's order: { k, head, sub, word, tone, steps }. `k` is what a cell picks and a key
     types; `sub` is a rubric column's name under its number; `steps` is whether the chosen cell holds − | +. */
  function cols(cid, a) {
    var rubric = scaled(cid, a);
    if (!rubric) {
      return levelOrderFor(cid).map(function (/** @type {number} */ lv) {
        var word = scoreLevelText(lv, 0);
        return { k: lv, head: word, word: word, tone: lv, steps: true };
      });
    }
    return W.RubricScale.keys(rubric, levelOrderFor(cid)).map(function (/** @type {number} */ k) {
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
  function now(cid, a, sid, rowId) {
    var held = W.GraderGroupRows.held(cid, sid, a.id, rowId);
    var rubric = scaled(cid, a);
    if (!rubric) return { k: held.level, mod: held.mod };
    return { k: held.level ? W.RubricScale.fromStored(rubric, held.level, held.mod) : 0, mod: 0 };
  }
  /* Column `k` (0 clears) for `sid` on row `rowId`. */
  function write(cid, a, sid, rowId, k) {
    var rubric = scaled(cid, a);
    var stored = k && rubric ? W.RubricScale.toStored(rubric, k) : null;
    if (rubric) Grader.setLevel(cid, sid, a.id, rowId, stored ? stored.level : 0, stored ? stored.mod : 0);
    else Grader.setLevel(cid, sid, a.id, rowId, k, 0);
  }
  /* The column a number key names: on a rubric with its own columns, any of them; else 1 to 4. 0 for none. */
  function keyOf(cid, a, key) {
    var n = Number(key);
    if (!(n >= 1 && n <= 6)) return 0;
    var rubric = scaled(cid, a);
    if (rubric) return W.RubricScale.isKey(rubric, n) ? n : 0;
    return n <= 4 ? n : 0;
  }

  /* ── An Advanced Rubric's checklist, for one member ──────────── */

  /* Row `rowId`'s checklist with `sid`'s ticks: a column a level, each box their own. */
  // html-safe: check labels through esc; ids are ours; levels are numbers
  function checklistHtml(cid, a, crit, sid) {
    var ticked = getRubricCheckIds(cid, sid, a.id);
    var at = now(cid, a, sid, crit.id).k;
    return cols(cid, a)
      .map(function (/** @type {any} */ col) {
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
            .map(function (/** @type {any} */ check) {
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
  function checksChip(cid, a, crit, sid) {
    return RubricChecks.tickedCount(crit, getRubricCheckIds(cid, sid, a.id)).ticked;
  }
  /* A box ticked or not for `sid`: saved, then their level moves to the one the boxes suggest unless they hold
     another picked by hand (as the grader's checklist does). False when their work takes no score. */
  function tick(cid, a, sid, rowId, checkId, on) {
    var crit = _rubricCriterionById(cid, a, rowId);
    if (!crit || (on && isScoreLocked(cid, sid, a.id))) return false;
    var before = getRubricCheckIds(cid, sid, a.id);
    var after = Grader.setTick(cid, sid, a.id, checkId, on);
    var current = now(cid, a, sid, rowId).k;
    var next = RubricChecks.levelAfterTick(crit, current, before, after);
    if (next !== current) write(cid, a, sid, rowId, next);
    return true;
  }

  /* ── A Single-Point rubric's marks, for each member ─────────── */

  /* Work On and Went Beyond for each member, on their sheet and page only. */
  // html-safe: names and comments through esc; ids are ours
  function singleNotesHtml(cid, a, crit, members) {
    var box = function (/** @type {any} */ st, /** @type {string} */ kind, /** @type {string} */ text) {
      var word = kind === 'work' ? 'Work On' : 'Went Beyond';
      return (
        '<textarea class="grdt-note gf-note" rows="1" data-gr-note="' +
        kind +
        '" data-sid="' +
        st.id +
        '" data-row="' +
        esc(crit.id) +
        '" aria-label="' +
        esc(word + ' for ' + displayNameWithLast(st)) +
        '" placeholder="' +
        esc('Only on ' + displayNameFirst(st) + '’s sheet and page') +
        '">' +
        esc(text || '') +
        '</textarea>'
      );
    };
    return (
      '<div class="gf-notes is-single"><span aria-hidden="true"></span>' +
      '<span class="grsp-note-label is-work"><span class="grsp-dot" aria-hidden="true"></span>Work On</span>' +
      '<span class="grsp-note-label is-beyond"><span class="grsp-dot" aria-hidden="true"></span>Went Beyond</span>' +
      members
        .map(function (/** @type {string} */ m) {
          var st = W.GraderGroupRows.student(cid, m);
          if (!st) return '';
          return (
            '<span class="gf-notes-name">' +
            esc(displayNameWithLast(st)) +
            '</span>' +
            box(st, 'work', getRubricCriterionComment(cid, m, a.id, crit)) +
            box(st, 'beyond', getRubricCriterionBeyond(cid, m, a.id, crit))
          );
        })
        .join('') +
      '</div>'
    );
  }

  /* A member's own comment box left: saved when it changed. `kind` is own (a criterion's line of their own), tag (a
     competency's comment), work or beyond (a Single-Point rubric's). */
  function saveNote(cid, a, sid, rowId, kind, text) {
    var crit = _rubricCriterionById(cid, a, rowId);
    var was =
      kind === 'tag'
        ? getTagComment(cid, sid, a.id, rowId)
        : !crit
          ? ''
          : kind === 'work'
            ? getRubricCriterionComment(cid, sid, a.id, crit)
            : kind === 'beyond'
              ? getRubricCriterionBeyond(cid, sid, a.id, crit)
              : getRubricCriterionOwn(cid, sid, a.id, crit);
    if (text === String(was || '').trim() || (kind !== 'tag' && !crit)) return false;
    if (kind === 'tag') Grader.setCompetencyComment(cid, sid, a.id, rowId, text);
    else if (kind === 'work') Grader.setCriterionComment(cid, sid, a.id, rowId, text);
    else if (kind === 'beyond') Grader.setWentBeyond(cid, sid, a.id, rowId, text);
    else Grader.setCriterionOwn(cid, sid, a.id, rowId, text);
    return true;
  }

  return {
    checklistHtml: checklistHtml,
    checksChip: checksChip,
    cols: cols,
    keyOf: keyOf,
    now: now,
    saveNote: saveNote,
    scaled: scaled,
    single: single,
    singleNotesHtml: singleNotesHtml,
    tick: tick,
    write: write,
  };
})();
