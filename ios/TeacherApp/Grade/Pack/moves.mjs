// Moving a member of a pair or group in and out of the group's grade (teacher-mobile/grade-group-moves.ts), for the
// whole piece or for one row. Putting a member back can replace their marks, so it asks first, in the web's words.
import './row-names.mjs';
import '../../../../teacher-mobile/grade-group-row-back.ts';
import { first, studentOf } from './parts.mjs';
import { groupPiece, notLoaded, rowName } from './row-names.mjs';

const list = names => (names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names.at(-1));
const ownRows = (cid, a, sid) =>
  (groupRowIds(cid, a) || []).filter(r => isRowForEachStudent(cid, a, r) || isApartOnRow(cid, a, sid, r));

export const gradeSeparately = (cid, aid, sid) => void Grader.gradeSeparately(cid, aid, sid);

/** What Back to Group Grade replaces, to ask before it; '' when nothing is, and so nothing is asked. */
export function rejoinAsk(cid, a, sid) {
  if (!backToGroupGradeSource(cid, a.id, sid)) return '';
  const name = first(studentOf(cid, sid));
  const who = collabGroupLabel(getCollabGroupOf(a, sid));
  const mine = ownRows(cid, a, sid);
  if (!mine.length) return name + '’s own levels, comments and Overall Comment will be replaced by ' + who + '’s.';
  const theirs = groupRowIds(cid, a).filter(r => !mine.includes(r));
  if (!theirs.length) return name + '’s Overall Comment will be replaced by ' + who + '’s.';
  return (
    name +
    '’s levels and comments on ' +
    list(theirs.map(r => rowName(cid, a, r))) +
    ', and the Overall Comment, will be replaced by ' +
    who +
    '’s.'
  );
}

/** Back to the group's grade. Answers what to say when it was refused, or ''. */
export function rejoin(cid, aid, sid) {
  Grader.backToGroupGrade(cid, aid, sid);
  const a = groupPiece(cid, aid);
  return isGradedSeparately(a, sid) && _groupRowsBlocked(cid, a) ? notLoaded : '';
}

/** One member graded apart on one row. Answers what to say when it was refused, or ''. */
export const apartOnRow = (cid, aid, sid, row) => (Grader.apartOnRow(cid, aid, sid, row, true) ? '' : refused(cid, aid));
const refused = (cid, aid) => (_groupRowsBlocked(cid, groupPiece(cid, aid)) ? notLoaded : '');

/** What going back on one row asks: { title, message }, or null when it moves nothing. */
export function backOnRowAsk(cid, aid, sid, row) {
  const a = groupPiece(cid, aid);
  const from = MGroupRowBack.source(cid, a, sid, row);
  if (!from) return null;
  const mine = MGroupRowBack.held(cid, a, sid, row);
  return {
    title: MGroupRowBack.title(cid, a, row),
    message: MGroupRowBack.sentence(cid, a, studentOf(cid, sid), row, mine, MGroupRowBack.held(cid, a, from, row)),
  };
}

let gone = null; // what the member held on the row, for Undo

/** Back on one row: { said, undo }, `undo` when Undo can put it back. */
export function backOnRow(cid, aid, sid, row) {
  const a = groupPiece(cid, aid);
  const mine = MGroupRowBack.held(cid, a, sid, row);
  if (!Grader.apartOnRow(cid, aid, sid, row, false)) return { said: refused(cid, aid), undo: false };
  gone = { cid, aid, sid, row, mine };
  const name = displayNameWithLast(studentOf(cid, sid));
  return { said: name + ' Back to Group Grade on ' + rowName(cid, a, row), undo: true };
}

/** Undo: apart again with what they held. Answers what to say when it could not be done, or ''. */
export function undoBackOnRow() {
  if (!gone) return '';
  const { cid, aid, sid, row, mine } = gone;
  gone = null;
  if (MGroupRowBack.restore(cid, aid, sid, row, mine)) return '';
  return refused(cid, aid) || 'Undo could not put ' + first(studentOf(cid, sid)) + '’s mark back, so nothing was changed.';
}

/** Why Missing and Excused can't be picked for a member of a group, or ''. */
export function statusHint(cid, a, sid, single) {
  if (isLinkedGroupMember(cid, a.id, sid) && _groupRowsBlocked(cid, a))
    return notLoaded.split(',')[0] + ', so Missing and Excused can’t be set yet.';
  if (single || !_ownGroupRowsHeld(cid, a.id, sid)) return '';
  const held = ownRows(cid, a, sid).filter(r => {
    const e = MGroupRowBack.held(cid, a, sid, r).entry;
    return !!e && (isScoreEntered(a, e) || !!e.critNote || !!e.critBeyond || !!e.critOwn);
  });
  const what = held.length ? list(held.map(r => rowName(cid, a, r))) : 'own rows';
  return 'Clear ' + first(studentOf(cid, sid)) + '’s ' + what + ' to mark Missing or Excused.';
}
