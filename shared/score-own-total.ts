// @ts-check
/* score-own-total.js — a points score's own total (score.out_of, migrations/2026120502_score_out_of.sql;
   docs/decisions/2026-12-05-quiz-grading-math.md). Colin, Dec 5: "that student, yes, has a different total than
   the rest of the class." When a quiz question doesn't count for one student, their score is out of their own
   smaller total (8 / 9), never scaled back to the piece's. On an entry it is `outOf`; none is the piece's total.
   The data layer's and the grader's helpers for it, kept here because the files that call them are at their size
   limits. calc.js reads it itself (pointsOwnTotal, pointsPossibleFor); nothing here works out a grade. */

/**
 * A score's own total: a number over 0, or null for the piece's.
 **/
export function _ownTotal(v: string | number | false | null | undefined): number | null {
  var n = v == null || v === '' ? NaN : Number(v);
  return n > 0 ? n : null;
}

/** An entry's + / − and own total as one value, so two copies of a cell that differ in either are told apart.
 */
export function _modAndOwnTotal(e: FvScoreEntry | QuizWant) {
  return (e && e.mod ? e.mod : 0) + ':' + ((e && _ownTotal(e.outOf)) || '');
}

/** The own total this device holds for a student's points score on a piece, or null.
 */
export function _ownTotalOf(cid: string, sid: string, aid: string) {
  var held = (getScores(cid)[sid] || []).find(function (e: FvScoreEntry) {
    return e && e.assessmentId === aid && _ownTotal(e.outOf) !== null;
  });
  return held ? _ownTotal(held.outOf) : null;
}

/** After _setPointsScoreOne sets a points score (one entry per competency the piece lists), its own total on each
   of the student's entries for the piece. `outOf` is a number, null for the piece's total, or undefined to keep
   the one the score has (a score typed in the gradebook keeps it). True when an entry changed, before the one
   save.
  */
export function _ownTotalPass(list: FvScoreEntry[], aid: string, outOf: number | undefined | null) {
  var mine = (list || []).filter(function (e) {
    return e && e.assessmentId === aid;
  });
  var had = mine.find(function (e) {
    return _ownTotal(e.outOf) !== null;
  });
  var own = outOf === undefined ? (had ? _ownTotal(had.outOf) : null) : _ownTotal(outOf);
  var changed = false;
  mine.forEach(function (e) {
    if (_ownTotal(e.outOf) === own) return;
    if (own === null) delete e.outOf;
    else e.outOf = own;
    changed = true;
  });
  return changed;
}

/** A points score's own total from the server's score row (get_gradebook, get_assessment_detail, the class
   bundle's out_of) onto its entry: only on points work with a score. Returns the entry.
  */
export function _withOwnTotal(
  assessment: FvAssessment,
  row: { out_of?: number | null } | null | undefined,
  entry: FvScoreEntry,
) {
  var own = _ownTotal(row && row.out_of);
  if (own !== null && entry.score != null && isPointsScored(assessment) && !isCompletionScored(assessment))
    entry.outOf = own;
  return entry;
}

/** A class bundle score row as a cell's score: [enrollment, assessment, value, status, comment, + / −, Note for
   the Report, own total]. A row from before a value was added has none of it.*/
export function _bundleScoreOf(r: (string | number | null | undefined)[]) {
  var own = r[7] == null ? null : r[7];
  return { value: r[2], status: r[3], comment: r[4], modifier: r[5] || 0, report_note: r[6] || null, out_of: own };
}

/** The own total the server last had for a student's points score on a piece (this device's saved baseline), or
   null.*/
export function _sentOwnTotal(cid: string, sid: string, aid: string) {
  if (!_hasServerState('scores', cid)) return null;
  var held = (_serverState.scores![cid][sid] || []).find(function (e: FvScoreEntry) {
    return e && e.assessmentId === aid && _ownTotal(e.outOf) !== null;
  });
  return held ? _ownTotal(held.outOf) : null;
}

/** upsert_score's last parameters for a score with a value: the + / − on proficiency work; on points work the
   score's own total. p_out_of null keeps the server's total, so it is sent only to say something: the own total
   this score has, or 0 (back to the piece's total) when the server had one and this score has none (Undo of a
   Confirm that set one). Returns `params`.
  */
export function _addScoreParams(
  params: Record<string, string | number | null>,
  cid: string,
  sid: string,
  aid: string,
  isPoints: boolean,
  modifier: number,
) {
  var own = isPoints ? _ownTotalOf(cid, sid, aid) : null;
  if (!isPoints) params.p_modifier = modifier;
  else if (own !== null) params.p_out_of = own;
  else if (_sentOwnTotal(cid, sid, aid) !== null) params.p_out_of = 0;
  return params;
}

/** A backup's points cell's own total: the first entry's that has one, as restore takes it (0 < n <= 100000), or
   null without a score.
  */
export function _backupOwnTotal(
  entries: { outOf?: string | number | null }[],
  isPoints: boolean,
  cellValue: number | null,
) {
  if (!isPoints || cellValue == null) return null;
  var held = (entries || []).find(function (e) {
    var n = _ownTotal(e && e.outOf);
    return n !== null && n <= 100000;
  });
  return held ? _ownTotal(held.outOf) : null;
}

/** Grader.quizConfirmPlan's points cells: `cell` with its own total when it has one, as it was otherwise.
 */
export function _quizWithOwn(cell: QuizWant, own: number | null | undefined) {
  if (own != null) cell.outOf = own;
  return cell;
}

/** What Confirm records for a points row: its score and suggestion, and its own total (and the suggestion's) when
   it has one.*/
export function _quizWant(row: QuizConfirmRow) {
  var own = _ownTotal(row.outOf);
  var want: QuizWant = { score: row.points, mod: 0, sugg: row.points };
  if (own !== null) want.outOf = want.suggOutOf = own;
  return want;
}

/** Whether the suggestion a cell was confirmed from (`rec`) has moved from `sugg` (a score or level) and its own
   total `suggOutOf`.*/
export function _quizSuggMoved(
  rec: QuizWant,
  sugg: number | null | undefined,
  suggOutOf: number | false | null | undefined,
) {
  return Number(rec.sugg) !== Number(sugg) || _ownTotal(rec.suggOutOf) !== _ownTotal(suggOutOf);
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _modAndOwnTotal,
  _ownTotalOf,
  _ownTotalPass,
  _withOwnTotal,
  _bundleScoreOf,
  _addScoreParams,
  _backupOwnTotal,
  _quizWithOwn,
  _quizWant,
  _quizSuggMoved,
});
