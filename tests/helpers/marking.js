/**
 * A made-up class for the tests of entering marks (tests/marking-undo.test.js, tests/gradebook-odd-marks.test.js, tests/own-mark-lost.test.js), and a teacher's steps on it as the
 * gradebook takes them (features/gradebook/model/): a key, a typed score, a line of a menu, a status, ⌘Z.
 */
import { expect } from 'vitest';
import '../../data-api/layer.ts';
import { readColumns } from '../../data-api/columns.ts';
import { typeStatus } from '../../data-api/typed.ts';
import { lastChange, redoLast, undoLast } from '../../data-api/undo.ts';
import { boxDone, keyPressed } from '../../features/gradebook/model/act.ts';
import { cellChose, cellMenuAt } from '../../features/gradebook/model/menuActs.ts';

export const STUDENTS = ['s0', 's1', 's2', 's3'];
const RUBRIC = {
  id: 'R1',
  name: 'Lab',
  criteria: [
    { id: 'C1', name: 'Ideas', competencyId: 'T1', tagIds: ['T1'], displayOrder: 1 },
    { id: 'C2', name: 'Data', competencyId: 'T2', tagIds: ['T2'], displayOrder: 2 },
  ],
};

/** A mark on both competencies, and one with no score. Work each has a 2 on, unless `more` says otherwise. */
export const TWO = { score: 2, mod: 0, note: '', status: null };
export const NONE = { ...TWO, score: null };
export const work = more => ({
  kind: 'proficiency',
  tagIds: ['T1', 'T2'],
  date: '2026-10-01',
  marks: [TWO, TWO, TWO, TWO],
  ...more,
});
/** s0 and s1 share the grade of a pair. */
export const pair = (...statuses) =>
  work({ together: 2, marks: [0, 1, 2, 3].map(i => ({ ...TWO, status: statuses[i] ?? null })) });

const pieceFrom = ({ kind, together = 1, maxPoints, tagIds, date }, i) => ({
  tagIds,
  date,
  id: 'a' + i,
  title: 'Work ' + i,
  scoreMode: kind === 'rubric' ? 'proficiency' : kind,
  maxPoints: kind === 'points' ? maxPoints : 1,
  ...(kind === 'rubric' && { rubricId: 'R1', tagIds: ['T1', 'T2'] }),
  ...(together === 2 && { collaboration: 'pair', pairs: [['s0', 's1']] }),
  ...(together > 2 && { collaboration: 'group', groups: [STUDENTS.slice(0, together)] }),
});

/** The rows one student has on one piece. Partners have the first one's, unless `isOwn`. */
function rowsFrom({ together = 1, isOwn, marks }, piece, s) {
  const { id, scoreMode, rubricId, tagIds, date } = piece;
  const { score, mod, note } = marks[s < together && !(isOwn && s === 1) ? 0 : s];
  const { day = '2026-10-01' } = marks[s];
  const isLevel = scoreMode === 'proficiency';
  if (score === null || (isLevel && !score)) return [];
  const keys = rubricId ? ['C1', 'C2'] : tagIds.length ? tagIds : [UNLINKED_TAG_ID];
  return keys.map((tagId, k) => ({
    assessmentId: id,
    tagId,
    score: scoreMode === 'complete' ? Number(score > 1) : score,
    mod: isLevel ? normalizeScoreMod(score, mod) : 0,
    date: date || day,
    note: k ? '' : note,
    type: scoreTypeFor(piece), // as every score the app saves or loads has
  }));
}

function seed(cid, pieces, config) {
  COURSES[cid] = { id: cid, name: 'Science 10', gradingSystem: 'proficiency' };
  _cache.learningMaps[cid] = {
    subjects: [{ id: 'SUB', name: 'Science' }],
    sections: ['T1', 'T2'].map(id => ({
      id: 'sec' + id,
      subject: 'SUB',
      name: 'Group ' + id,
      tags: [{ id, code: id, label: id }],
    })),
  };
  _cache.rubrics[cid] = [RUBRIC];
  _cache.students[cid] = STUDENTS.map(id => ({ id, firstName: 'Student', lastName: id }));
  const list = pieces.map(pieceFrom);
  _cache.assessments[cid] = list;
  _cache.courseConfigs[cid] = { ...config };
  _cache.statuses[cid] = Object.fromEntries(
    pieces.flatMap(({ marks }, i) => marks.flatMap(({ status }, s) => (status ? [[`s${s}:a${i}`, status]] : []))),
  );
  _cache.scores[cid] = Object.fromEntries(
    STUDENTS.map((sid, s) => [sid, list.flatMap((piece, i) => rowsFrom(pieces[i], piece, s))]),
  );
  // A class that was opened is saved on the device too, and a group's copy is told from that what a save changed.
  for (const field of ['scores', 'statuses', 'assessments']) _saveCourseField(field, cid, _cache[field][cid]);
}

let classes = 0;
/** A class with these pieces of work, for `mark` to work on. Gives what `mark` gives. */
export function inClass(pieces, mark, config = {}) {
  const cid = 'marked' + classes++;
  seed(cid, pieces, config);
  try {
    return mark(cid);
  } finally {
    _clearCourseLocalState(cid);
  }
}

export const pieceOf = (cid, aid) => _cache.assessments[cid].find(a => a.id === aid);
export const cellOf = (cid, studentId = 's0') => ({ classId: cid, studentId, assessmentId: 'a0' });

/* What is saved. An entry with neither a score nor a comment is the same as none, as undo has it. */
export const saved = cid => ({
  scores: STUDENTS.map(sid =>
    (getScores(cid)[sid] || [])
      .filter(e => isScoreEntered(pieceOf(cid, e.assessmentId), e) || e.note)
      .map(({ assessmentId, tagId, score, mod = 0, date, type, note }) =>
        JSON.stringify([assessmentId, tagId, score, mod, date, type, note]),
      )
      .sort(),
  ),
  statuses: { ...getAssignmentStatuses(cid) },
  separate: _cache.assessments[cid].map(a => a.gradedSeparately || []),
});
/** The grades set aside on each piece, in full, and the group each is for. KNOWN DIFFERENCE: ⌘Z can file one under another
    member, so it is not said who has it. Under two, or one who doesn't share the grade, it is. */
const setAside = cid =>
  _cache.assessments[cid].map(({ id, pairs = [], groups = [], groupGradeAside = {} }) => {
    const sharing = [...pairs, ...groups].map(members => members.filter(sid => isLinkedGroupMember(cid, id, sid)));
    return Object.entries(groupGradeAside).map(([sid, grade]) => {
      const group = sharing.find(members => members.includes(sid)) ?? [];
      const isOnly = group.filter(each => groupGradeAside[each]).length === 1;
      return { of: isOnly ? group : 'under ' + sid, grade };
    });
  });
/** All a class has saved: scores, days, comments and statuses, who shares a grade, and what is set aside. */
export const whole = cid => ({
  ...saved(cid),
  shares: _cache.assessments[cid].map(a => [a.collaboration, a.pairs, a.groups]),
  aside: setAside(cid),
});

export function rowIdOf(classId, aid, row) {
  const [columns] = readColumns(classId, [aid], 'criteria', []);
  return columns[row % columns.length].rowId;
}
/** One competency's level, given in the grader or on another device. */
export const giveElsewhere = (cid, { sid = 's0', aid = 'a0', row = 0, level }) =>
  Grader.setLevel(cid, sid, aid, rowIdOf(cid, aid, row), level, 0);

/** A status given in the Grader. ⌘Z at once gives back exactly what was there, and Redo what it took back. */
function giveStatus(cid, cell, line) {
  const CODES = { missing: 'NS', excused: 'EXC', late: 'LATE' };
  const isOff = getAssignmentStatus(cid, cell.studentId, cell.assessmentId) === CODES[line];
  const [before, had] = [lastChange(cid), whole(cid)];
  typeStatus(cell, isOff ? null : line);
  if (lastChange(cid) === before) return;
  const done = saved(cid);
  undoLast(cid);
  expect(whole(cid), 'undo of a status').toEqual(had);
  redoLast(cid);
  expect(saved(cid), 'redo of a status').toEqual(done);
}

/** What a browser's number box answers with: a typo reads as blank, and says so. */
const inNumberBox = text => {
  const isNumber = /^-?(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?$/i.test(text);
  return { value: isNumber ? text : '', badInput: text !== '' && !isNumber };
};
/** A key on a cell of Scores or Competencies, then what the box it opens is left holding. Null leaves it as it opened. */
function press(cell, { view, rowId, key, text = null }) {
  const { box } = keyPressed(view, cell, rowId, key);
  // As web/ScoreBox.tsx saves: a typo is not a blank box.
  const { value, badInput } = text === null ? { value: box?.text } : inNumberBox(text);
  if (box && !badInput) boxDone(cell, value, !box.selects || text !== null, box.scoring);
}

/** One step of a teacher's: `does` is key, type, cell (a line of its menu), status, elsewhere or undo. */
export function act(cid, does, { sid = 's0', aid = 'a0', row = 0, line, ...more } = {}) {
  const cell = { classId: cid, studentId: sid, assessmentId: aid };
  if (does === 'elsewhere') giveElsewhere(cid, { sid, aid, row, ...more });
  if (does === 'status') giveStatus(cid, cell, line);
  if (does === 'undo') undoLast(cid);
  if (does === 'type') press(cell, { view: 'scores', rowId: null, ...more });
  if (does === 'key') press(cell, { view: 'competencies', rowId: rowIdOf(cid, aid, row), ...more });
  if (does !== 'cell') return;
  const isThere = cellMenuAt(cell)
    .flat()
    .some(each => each.id === line && !each.off);
  if (isThere) cellChose(cell, line);
}
/** Takes `steps` in a class with these pieces, then gives what `read` finds. */
export const after = (pieces, steps, read, config) =>
  inClass(
    pieces,
    cid => {
      for (const { does, ...where } of steps) act(cid, does, where);
      return read(cid);
    },
    config,
  );

/** The scores each of the pair has. */
export const both = cid =>
  ['s0', 's1'].map(sid =>
    getScores(cid)
      [sid].map(({ score }) => score)
      .filter(Boolean),
  );
