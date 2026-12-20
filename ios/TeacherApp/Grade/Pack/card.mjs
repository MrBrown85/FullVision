// One card of the grader, as plain data (teacher-mobile/tab-grade.ts, _renderStudentCard and the bar under it): its
// chips, its work, its rows, the comment, the Return bar and what ⋯ offers.
import { canTakeBack, takeBackReturn } from '../../../../shared/data-take-back.ts';
import { refusedPointsText } from '../../../../shared/points-typed.ts';
import { critOf, critRow, rowsOf, rubricOf, tagRow } from './levels.mjs';
import { notLoaded } from './row-names.mjs';
import { first, holdsGrades, isGraded, pieceOf, studentOf } from './parts.mjs';
import { rejoinAsk, statusHint } from './moves.mjs';
import { membersOf, returnIds, unitFor, unitName } from './units.mjs';
import { unsubmitOf, workOn } from './work.mjs';

const STATUS = { LATE: 'Late', NS: 'Missing', EXC: 'Excused' };

/* ── Chips: what is out of the ordinary ── */

function chips(cid, a, unit) {
  const ids = membersOf(unit);
  const kinds = ids
    .flatMap(m => studentOf(cid, m)?.designations || [])
    .map(code => {
      const d = BC_DESIGNATIONS[code];
      return d && d.iep ? 'IEP' : d && d.modified ? 'MOD' : code === 'ELL' ? 'ELL' : '';
    });
  const out = [...new Set(kinds)].filter(Boolean).map(text => ({ text }));
  ids.forEach(m => {
    const who = unit.view ? first(studentOf(cid, m)) + ': ' : '';
    const status = getAssignmentStatus(cid, m, a.id);
    if (unit.view && isGradedSeparately(a, m)) out.push({ text: who + 'Graded Separately' });
    else if (status) out.push({ text: who + STATUS[status], sid: m, status });
  });
  if (unit.separateFrom) out.push({ text: 'Graded Separately' });
  return out;
}

/* ── The marks: one part, or on a split piece the group's and each member's ── */

function overall(cid, a, sid) {
  const cell = assessmentCellValue(cid, sid, a);
  if (cell.kind === 'status') {
    const held = assessmentCellValue(cid, sid, a, true);
    const kept = held.kind === 'none' || held.kind === 'dibels' ? '' : ' · ' + held.text;
    return { text: (cell.status === 'NS' ? 'Missing' : 'Excused') + kept, tone: 0 };
  }
  if (cell.kind !== 'level') return { text: '', tone: 0 };
  const word = levelWord(cid, cell.level);
  return { text: word ? word + ' (' + cell.text + ')' : cell.text, tone: roundLevel(cell.level) };
}

function parts(cid, a, unit, byTag) {
  const whole = [{ name: '', sid: unit.st.id, rows: rowsOf(cid, unit.st.id, a, byTag) }];
  const rows = unit.view && !_groupRowsBlocked(cid, a) && groupRowIds(cid, a);
  const linked = unit.view ? unit.view.linked : [];
  const own = (m, r) => isRowForEachStudent(cid, a, r) || isApartOnRow(cid, a, m, r);
  if (!rows || !rows.some(r => linked.some(m => own(m, r)))) return whole;
  const order = [unit.st.id, ...linked.filter(m => m !== unit.st.id)];
  const row = (m, r, more) => {
    const crit = critOf(cid, a, r);
    return crit ? critRow(cid, m, a, crit, more) : tagRow(cid, m, a, r, more);
  };
  const shared = rows
    .filter(r => !isRowForEachStudent(cid, a, r))
    .map(r => {
      const on = order.filter(m => !isApartOnRow(cid, a, m, r));
      const who = on.find(m => !isGroupWithheld(cid, m, a.id)) || on[0];
      return who && row(who, r, 'group');
    })
    .filter(Boolean);
  const members = linked
    .map(m => ({
      name: displayNameWithLast(studentOf(cid, m)),
      sid: m,
      overall: overall(cid, a, m),
      held: isGroupWithheld(cid, m, a.id),
      rows: rows.filter(r => own(m, r)).map(r => row(m, r, isRowForEachStudent(cid, a, r) ? null : 'member')),
    }))
    .filter(p => p.rows.length);
  return [...(shared.length ? [{ name: 'The Group', sid: unit.st.id, rows: shared }] : []), ...members];
}

/** Who can be graded on their own on a group's row: the members not apart on it yet. */
export function rowMoves(cid, aid, sid, row) {
  const a = pieceOf(cid, aid);
  return unitFor(cid, a, sid)
    .view.linked.filter(m => !isApartOnRow(cid, a, m, row))
    .map(m => ({ sid: m, name: displayNameWithLast(studentOf(cid, m)) }));
}

function points(cid, a, sid) {
  const max = pointsPossibleFor(cid, sid, a);
  const raw = getPointsScore(cid, sid, a.id);
  return { max, maxText: formatPoints(max), text: raw == null ? '' : formatPoints(raw), ...pointsLook(a, raw, max) };
}

function pointsLook(a, value, max) {
  const fp = factoredPoints(a, value, max);
  return {
    percent: pointsPctHtml(value, max, 0).split('<')[0],
    bonus: value != null && value > max,
    factored: fp ? '= ' + formatPoints(fp.points) + ' / ' + formatPoints(fp.outOf) : '',
  };
}

/* ── The Return bar ── */

const day = iso => (iso ? ' ' + formatShortDate(iso) : '');

function bar(cid, a, unit) {
  const ids = returnIds(unit);
  const holds = holdsGrades(cid);
  const area = GraderWork.returnArea(cid, a, unit.st.id, ids, { revisions: true });
  const out = { act: holds ? 'none' : 'next', state: '', still: '', revise: false, revision: null, takeBack: false };
  if (!area) return out;
  if (area.revise) out.revise = true;
  else if (area.revision) out.revision = { id: area.revision.id };
  if (area.kind === 'revising' && area.revision) {
    const by = area.revision.revise_by;
    const when = by
      ? parseLocalDate(by).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
      : '';
    out.state = 'Returned for Revision' + (when ? ' · Revise by ' + when : '');
  }
  if (!holds) return out;
  if (area.kind === 'empty' || area.kind === 'revised') out.act = 'waiting';
  if (area.kind === 'draft') {
    out.act = 'return';
    const who = unit.view ? collabGroupLabel(unit.view.group) : first(unit.st);
    if (area.given) out.still = who + ' still sees the grade you returned' + day(area.given.returnedAt) + '.';
  }
  if (area.kind === 'returned') {
    out.state = 'Returned' + day(area.returnedAt);
    out.takeBack = !unit.view && !area.revision && canTakeBack(cid, unit.st.id, a.id);
  }
  return out;
}

/* ── ⋯ ── */

function more(cid, a, unit, byTag) {
  const people = unit.view ? unit.view.members.filter(m => !isGradedSeparately(a, m)) : [unit.st.id];
  const statuses = people.map(sid => {
    const status = getAssignmentStatus(cid, sid, a.id) || '';
    const may = canSetAssignmentStatus(cid, sid, a.id, 'NS');
    return {
      sid,
      name: unit.view ? displayNameWithLast(studentOf(cid, sid)) : '',
      status,
      may,
      hint: !may && !['NS', 'EXC'].includes(status) ? statusHint(cid, a, sid, !unit.view) : '',
    };
  });
  return {
    statuses,
    rejoin: unit.separateFrom ? { message: rejoinAsk(cid, a, unit.st.id) } : null,
    view: rubricOf(cid, a) ? (byTag ? 'Grade by Rubric' : 'Grade by Competencies') : null,
    unsubmit: unsubmitOf(cid, a, unit),
  };
}

/** A card, for the student it is drawn from. `byTag`: Grade by Competencies. */
export function card(cid, aid, sid, byTag) {
  const a = pieceOf(cid, aid);
  const unit = a && unitFor(cid, a, sid);
  if (!unit) return null;
  const at = unit.st.id;
  const kind = isPointsScored(a) && a.maxPoints ? 'points' : isCompletionScored(a) ? 'completion' : 'levels';
  const who = unit.view ? (unit.view.members.length === 2 ? 'Both' : 'the Group') : first(unit.st);
  return {
    sid: at,
    title: a.title,
    name: unitName(cid, unit),
    graded: isGraded(cid, at, a),
    locked: isScoreLocked(cid, at, aid),
    chips: chips(cid, a, unit),
    work: workOn(cid, a, unit),
    note: unit.view && _groupRowsBlocked(cid, a) ? notLoaded.split(',')[0] + ', so levels here are not copied to the group.' : '',
    parts: kind === 'levels' ? parts(cid, a, unit, byTag) : [],
    points: kind === 'points' ? { ...points(cid, a, at), names: rowsOf(cid, at, a, true).map(r => r.name) } : null,
    completion: kind === 'completion' ? { mark: getCompletionMark(cid, at, aid) || '' } : null,
    comment: { label: 'Comment for ' + who, text: getScoreComment(cid, at, aid) || '', bank: !!a.rubricId },
    bar: bar(cid, a, unit),
    more: more(cid, a, unit, byTag),
  };
}

/* ── Saving what is not a level ── */

/** Points as typed. Answers why they were refused, or ''. */
export function setPoints(cid, aid, sid, text) {
  const max = pointsPossibleFor(cid, sid, pieceOf(cid, aid));
  const was = getPointsScore(cid, sid, aid);
  const next = parsePointsInput(text, max, was);
  const said = refusedPointsText(text, max, was, first(studentOf(cid, sid)));
  if (next !== was && !said) Grader.setPoints(cid, sid, aid, next);
  return said;
}

/** A student's first name as the class shows it (displayNameFirst). */
export const firstName = (cid, sid) => first(studentOf(cid, sid));

/** − and +, inside the same limits as typing. */
export function stepPoints(cid, aid, sid, by) {
  const max = pointsPossibleFor(cid, sid, pieceOf(cid, aid));
  const next = (getPointsScore(cid, sid, aid) || 0) + by;
  Grader.setPoints(cid, sid, aid, Math.max(0, Math.min(max * POINTS_EXTRA_CREDIT_FACTOR, next)));
}

export function setCompletion(cid, aid, sid, mark) {
  Grader.setMark(cid, sid, aid, getCompletionMark(cid, sid, aid) === mark ? null : mark);
}

/** A status set, or taken off when it is already on. Answers what was done, for Undo to name, or ''. */
export function setStatus(cid, aid, sid, status) {
  const was = getAssignmentStatus(cid, sid, aid) || null;
  const next = was === status ? null : status;
  if (!canSetAssignmentStatus(cid, sid, aid, next)) return '';
  Grader.setStatus(cid, sid, aid, next);
  return next ? 'Marked ' + STATUS[next] : 'Took off ' + STATUS[was];
}

/* ── Returning ── */

/** The card's draft goes back to whoever it is for. */
export function returnCard(cid, aid, ids) {
  if (GraderWork.draftsIn(cid, aid, ids).length) Grader.returnGrades(cid, aid, ids);
}
/** What Return and Next would send: who, and their names; null when nothing waits. */
export function returning(cid, aid, sid) {
  const unit = unitFor(cid, pieceOf(cid, aid), sid);
  const ids = returnIds(unit);
  if (!holdsGrades(cid) || !GraderWork.draftsIn(cid, aid, ids).length) return null;
  return { ids, name: unit.view ? unitName(cid, unit) : first(unit.st) };
}
export const takeBack = (cid, aid, sid) => void takeBackReturn(cid, aid, [sid]);

/** What Return for Revision can ask about: the whole piece, or one criterion when there is more than one. */
export function revisionRows(cid, aid) {
  const rubric = rubricOf(cid, pieceOf(cid, aid)) || {};
  const rows = (rubric.criteria || []).map(c => ({ id: c.id, name: (c.name || 'Criterion') + ' only' }));
  return rows.length > 1 ? rows : [];
}

const onceKey = () => crypto.randomUUID();

/** Returned for revision. Answers what went wrong, or ''. */
export async function returnForRevision(cid, aid, sid, fix, by, critId) {
  const ask = { what_to_fix: fix.slice(0, 2000), revise_by: by || null, criterion_ids: critId ? [critId] : [] };
  const res = await Grader.returnForRevision(cid, sid, aid, ask, onceKey());
  if (['made', 'already_open'].includes(res && res.result)) return '';
  if (res && res.result === 'invalid') return 'Check What to Fix and the date, then try again.';
  return 'This couldn’t be returned for revision. Try again.';
}

export async function cancelRevision(cid, aid, sid, id) {
  const res = await Grader.cancelRevision(cid, sid, aid, id, onceKey());
  return ['cancelled', 'not_open'].includes(res && res.result) ? '' : 'This couldn’t be taken back. Try again.';
}
