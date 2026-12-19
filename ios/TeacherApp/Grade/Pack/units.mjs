// The grader's cards in order (teacher-mobile/tab-grade.ts, _allUnits): one for each student, or on pair and group work
// one for each group, drawn from the member its grade comes from, then each member graded on their own.
import { counts, first, holdsGrades, isGraded, pieceOf, pieces, roster, studentOf, takesWork } from './parts.mjs';
import { workFor } from './work.mjs';

/** { st, label, view, separateFrom }: `view` on a group's card only, its members and the ones its grade goes to. */
export function unitsOf(cid, a) {
  const units = groupGradingUnits(cid, a, roster(cid));
  if (!units) return roster(cid).map(sid => ({ st: studentOf(cid, sid) }));
  return units.map(u =>
    u.linked
      ? { st: studentOf(cid, u.source), view: { group: u.group, members: u.members, linked: u.linked } }
      : { st: studentOf(cid, u.sid), separateFrom: u.separateFrom || null },
  );
}

export const membersOf = unit => (unit.view ? unit.view.members : [unit.st.id]);
export const returnIds = unit => (unit.view ? unit.view.linked.slice() : [unit.st.id]);
/** A student's card: their own, or their group's. */
export const unitFor = (cid, a, sid) =>
  unitsOf(cid, a).find(u => (u.view ? membersOf(u).includes(sid) && !isGradedSeparately(a, sid) : u.st.id === sid));

export function unitName(cid, unit) {
  if (!unit.view) return displayName(unit.st);
  const firsts = unit.view.members.map(m => first(studentOf(cid, m)));
  return firsts.length === 2 && firsts[0] && firsts[1] ? firsts.join(' and ') : collabGroupLabel(unit.view.group);
}

const pageOf = (cid, a, unit) => ({
  aid: a.id,
  sid: unit.st.id,
  name: unitName(cid, unit),
  graded: isGraded(cid, unit.st.id, a),
});

/**
 * The cards to swipe through. `how.only`: the work waiting. `how.ids`: these students, in this order. `how.pieces`: one
 * student's work waiting and not in, a card for each piece.
 */
export function pages(cid, aid, how) {
  if (how.pieces) return studentPages(cid, aid, how.pieces);
  const a = pieceOf(cid, aid);
  if (!a) return [];
  const units = unitsOf(cid, a);
  const c = how.only ? counts(cid, a) : null;
  const ids = how.ids || (c && c.ids.tograde) || [];
  if (!ids.length) return units.map(u => pageOf(cid, a, u));
  const at = u => Math.min(...membersOf(u).map(m => (ids.includes(m) ? ids.indexOf(m) : Infinity)));
  const kept = units.filter(u => at(u) < Infinity);
  return (how.ids ? kept.sort((x, y) => at(x) - at(y)) : kept).map(u => pageOf(cid, a, u));
}

function studentPages(cid, aid, sid) {
  const waits = { tograde: 0, notin: 1 };
  const list = pieces(cid)
    .filter(a => takesWork(cid, a) && GraderWork.workStateOf(cid, a.id, sid) in waits)
    .sort(
      (x, y) =>
        waits[GraderWork.workStateOf(cid, x.id, sid)] - waits[GraderWork.workStateOf(cid, y.id, sid)] ||
        String(y.date || '').localeCompare(String(x.date || '')),
    );
  const open = pieceOf(cid, aid);
  if (open && !list.includes(open)) list.unshift(open);
  return list.map(a => ({
    ...pageOf(cid, a, unitFor(cid, a, sid) || { st: studentOf(cid, sid) }),
    name: displayName(studentOf(cid, sid)),
    piece: a.title + (workFor(cid, sid, a.id) ? '' : getAssignmentStatus(cid, sid, a.id) === 'NS' ? ' · Missing' : ' · Not In'),
  }));
}

/** The first card with a draft on it, for a To Return row. */
export function firstDraft(cid, aid) {
  const a = pieceOf(cid, aid);
  if (!a || !holdsGrades(cid)) return null;
  const unit = unitsOf(cid, a).find(u => GraderWork.draftsIn(cid, aid, returnIds(u)).length);
  return unit ? unit.st.id : null;
}

/**
 * All Caught Up: what was returned (or graded, in a class that holds no grades), what is not in, and the next piece.
 * `going`: whose return is still held for Undo. */
export function caughtUp(cid, aid, going) {
  const a = pieceOf(cid, aid);
  const holds = holdsGrades(cid);
  const done = getStudents(cid).filter(s =>
    going.includes(s.id) || (holds ? GradeState.stateOf(cid, s.id, aid) === GradeState.RETURNED : isGraded(cid, s.id, a)),
  ).length;
  const c = counts(cid, a);
  const out = c ? c.ids.notin.length : 0;
  const next = pieces(cid)
    .slice()
    .sort((x, y) => (y.date || '').localeCompare(x.date || ''))
    .find(b => b.id !== aid && (counts(cid, b) || { tograde: 0 }).tograde > 0);
  return {
    line: done + (holds ? ' returned' : ' graded') + (out ? ' · ' + out + ' not handed in' : ''),
    next: next ? { id: next.id, title: next.title } : null,
  };
}
