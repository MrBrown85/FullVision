// The Work Wall as plain data (shared/work-wall.ts): everyone's work on one piece, in the order and the filter chosen.
// shared/work-wall.ts draws as it counts, so its choices are made again here from the same functions.
import { pieceOf, roster, studentOf } from './parts.mjs';

const LEVELS = [4, 3, 2, 1];

function views(cid, a) {
  if (a.rubricId && !isPointsScored(a)) {
    const list = ((getRubricById(cid, a.rubricId) || {}).criteria || []).map(c => ({ id: c.id, name: c.name || 'Criterion' }));
    return { label: 'Criterion', list };
  }
  if (isPointsScored(a) || isCompletionScored(a)) return { label: '', list: [] };
  const tags = scoreTagIds(a, cid).filter(t => !isUnlinkedTag(t));
  const name = t => (getTagById(cid, t) || {}).label || (getSectionForTag(cid, t) || {}).name || t;
  return tags.length < 2 ? { label: '', list: [] } : { label: 'Competency', list: tags.map(id => ({ id, name: name(id) })) };
}

/* What one student's piece shows: `level` is its band, 0 for none; `value` is what Level sorts by. */
function markOf(cid, sid, a, by) {
  const none = { text: '', level: 0, value: 0, draft: GradeState.stateOf(cid, sid, a.id) === GradeState.DRAFT };
  if (GraderWork.workStateOf(cid, a.id, sid) === 'tograde') return { ...none, text: 'To Grade', draft: false };
  const cell = assessmentCellValue(cid, sid, a);
  if (cell.kind === 'status') return { ...none, text: cell.text };
  if (by) {
    const v = rowValue(cid, sid, a, by);
    return v > 0 ? { ...none, text: formatLevel(cid, v, ''), level: nearestScoreLevel(v).level, value: v } : none;
  }
  if (cell.kind === 'points') {
    const max = cell.outOf || pieceTotal(a) || 100;
    const text = formatPoints(cell.value) + '/' + formatPoints(max);
    return { ...none, text, level: cell.level || 0, value: (Number(cell.value) / max) * 4 };
  }
  if (cell.kind === 'complete') return { ...none, text: cell.text };
  return cell.kind === 'level' ? { ...none, text: cell.text, level: cell.level || 0, value: cell.value } : none;
}

function rowValue(cid, sid, a, id) {
  const crit = ((getRubricById(cid, a.rubricId) || {}).criteria || []).find(c => c.id === id);
  if (crit) return rubricCriterionLevel(cid, sid, a, crit) || 0;
  const mark = (tagMarksByAssessment(cid, sid, id) || []).find(e => e.assessmentId === a.id);
  return (mark && mark.score) || 0;
}

function groupsOf(rows, byLevel) {
  if (!byLevel) return [{ title: '', level: 0, rows }];
  const none = rows.filter(r => !r.level);
  return [
    ...LEVELS.map(n => ({ title: scoreLevelText(n, 0), level: n, rows: rows.filter(r => r.level === n) })),
    { title: 'No Level Yet', level: 0, rows: none.filter(r => !r.notIn) },
    { title: 'Not In', level: 0, rows: none.filter(r => r.notIn) },
  ].filter(g => g.rows.length);
}

// To Grade shows a pair or group graded together once, by the member whose work is in.
function onePerUnit(cid, a, rows) {
  const units = groupGradingUnits(cid, a, roster(cid, 'lastName')) || [];
  const unitOf = sid => units.find(u => (u.linked || []).includes(sid));
  return rows.filter(r => {
    const mates = unitOf(r.sid) ? rows.filter(x => unitOf(x.sid) === unitOf(r.sid)) : [r];
    return (mates.find(x => x.file) || mates[0]) === r;
  });
}

const rank = {
  name: () => 0,
  tograde: r => (r.toGrade ? 0 : r.notIn ? 2 : 1),
  level: r => (r.notIn ? 2 : r.level ? 0 : 1),
};

/** `how`: { sort, filter, by }, each null until chosen; it opens on To Grade First while work waits, else on Level. */
export function wall(cid, aid, how) {
  const a = pieceOf(cid, aid);
  if (!a) return null;
  const ids = roster(cid, 'lastName');
  const c = GraderWork.workCounts(cid, aid, ids);
  const sort = how.sort || (c.tograde ? 'tograde' : 'level');
  const all = ids.map(sid => {
    const sub = getStudentSubmission(cid, sid, aid);
    const files = (sub && sub.files) || [];
    const state = GraderWork.workStateOf(cid, aid, sid);
    return {
      sid,
      name: displayName(studentOf(cid, sid)),
      toGrade: state === 'tograde',
      notIn: state === 'notin',
      file: files.length ? String(files[0].id) : null,
      pages: files.length,
      writing: WritingWork.has(sub) ? WritingWork.firstLines(sub, 6) : null,
      bare: sub && sub.on_paper ? 'Handed in on paper' : state === 'notin' ? 'Not In' : 'No work sent',
      ...markOf(cid, sid, a, how.by),
    };
  });
  const f = how.filter || 'all';
  const keeps = { all: () => true, tograde: r => r.toGrade, notin: r => r.notIn };
  let rows = all.filter(keeps[f] || (r => r.level === Number(f)));
  if (f === 'tograde') rows = onePerUnit(cid, a, rows);
  rows.sort((x, y) => rank[sort](x) - rank[sort](y) || (sort === 'level' ? y.value - x.value : 0));
  return {
    title: a.title,
    sort,
    filters: [
      { value: 'all', title: 'All', count: all.length, level: 0 },
      ...LEVELS.map(n => ({
        value: String(n),
        title: scoreLevelText(n, 0),
        count: all.filter(r => r.level === n).length,
        level: n,
      })),
      { value: 'tograde', title: 'To Grade', count: c.tograde, level: 0 },
      { value: 'notin', title: 'Not In', count: c.notin, level: 0 },
    ],
    views: views(cid, a),
    groups: groupsOf(rows, sort === 'level' || Number(f) > 0),
  };
}
