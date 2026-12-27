/**
 * Entering marks: the rebuild's rules (features/gradebook/model/, data-api/) against today's page
 * (teacher/page-gradebook.ts), on classes and runs of a teacher's steps fast-check makes up. Typing a score, clearing
 * it, marking cells, rows and columns, and undoing must leave the same scores saved, and the grid saying the same. The
 * old page is worked by its own keys and menus. FC_RUNS sets how many. It goes when the old page does.
 */
import './setup.js';
import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { click, fire, key, mount, unmount } from './helpers/gradebook-dom.js';
import { readColumns } from '../data-api/columns.ts';
import { readCellShown } from '../data-api/grades.ts';
import '../data-api/layer.ts';
import { _groupWrite } from '../shared/data-scoring.ts';
import { hasScore, typeLevel, typeStatus } from '../data-api/typed.ts';
import { canUndo, dropChange, lastChange, redoLast, undoLast } from '../data-api/undo.ts';
import { boxDone, keyPressed } from '../features/gradebook/model/act.ts';
import { hasStatus } from '../features/gradebook/model/cellWords.ts';
import { cellChose, cellMenuAt, titleChose, titleMenuAt } from '../features/gradebook/model/menuActs.ts';
import { boxStart } from '../features/gradebook/model/typing.ts';
import { nameChose, nameMenuAt } from '../features/gradebook/model/nameActs.ts';

const RUNS = Number(process.env.FC_RUNS) || 300;
const STUDENTS = ['s0', 's1', 's2', 's3'];
const RUBRIC = {
  id: 'R1',
  name: 'Lab',
  criteria: [
    { id: 'C1', name: 'Ideas', competencyId: 'T1', tagIds: ['T1'], displayOrder: 1 },
    { id: 'C2', name: 'Data', competencyId: 'T2', tagIds: ['T2'], displayOrder: 2 },
  ],
};

const mark = fc.record({
  score: fc.option(fc.integer({ min: 0, max: 4 })),
  mod: fc.constantFrom(-1, 0, 1),
  note: fc.constantFrom('', '', 'Say more.'),
  status: fc.constantFrom(null, null, null, 'NS', 'EXC', 'LATE'),
  day: fc.constantFrom('2026-10-01', '2026-11-05'), // it was scored, on work with no date
});
const piece = fc.record({
  kind: fc.constantFrom('proficiency', 'points', 'points', 'complete', 'rubric'),
  maxPoints: fc.constantFrom(4, 10, 33.5),
  tagIds: fc.subarray(['T1', 'T2']),
  date: fc.constantFrom('', '2026-10-01', '2026-11-05'),
  categoryId: fc.constantFrom(null, 'labs', 'tests'),
  together: fc.constantFrom(1, 1, 2, 2, 3, 4), // how many share the grade: a pair, or a group
  isOwn: fc.boolean(), // the second of them has a different one
  marks: fc.array(mark, { minLength: 4, maxLength: 4 }),
});

const typed = fc.oneof(
  fc.constantFrom(
    '',
    '0',
    '-0',
    '3',
    '4',
    '3.5',
    '+',
    '-',
    'B',
    '3+',
    ' 3 ',
    '8..5',
    '7,5',
    '1e1',
    '.5',
    '3.125',
    '-1',
    '-0.001',
    '20.004',
  ),
  fc.integer({ min: -1, max: 70 }).map(String),
  fc.double({ min: -1, max: 70, noNaN: true }).map(String),
  fc.string({ maxLength: 4 }),
);
const at = { student: fc.constantFrom(0, 0, 1, 1, 2, 3), piece: fc.nat(1) };
// A digit on a cell of Scores, or Edit Score with none; then what the box holds. Null leaves it.
const type = fc.record({
  does: fc.constant('type'),
  ...at,
  digit: fc.option(fc.nat(9).map(String)),
  text: fc.option(typed),
});
const press = fc.record({
  does: fc.constant('key'),
  ...at,
  row: fc.nat(1),
  key: fc.constantFrom(...'0123412345+-=_cCiIx', 'Backspace', 'Delete'),
  text: fc.option(typed),
});
const step = fc.oneof(
  { weight: 3, arbitrary: type },
  { weight: 3, arbitrary: press },
  { weight: 4, arbitrary: fc.record({ does: fc.constant('undo'), again: fc.boolean() }) },
  // Missing, Excused or Late, given in the Grader, where it can be undone.
  {
    weight: 2,
    arbitrary: fc.record({ does: fc.constant('status'), ...at, line: fc.constantFrom('missing', 'excused', 'late') }),
  },
  fc.record({ does: fc.constant('cell'), ...at, line: fc.constantFrom('clear', 'missing', 'excused', 'late') }),
  fc.record({ does: fc.constant('column'), ...at, line: fc.constantFrom('missing', 'excused', 'undoBlanks') }),
  fc.record({ does: fc.constant('row'), ...at, line: fc.nat(8) }),
  // One competency's level, given in the grader or on another device.
  fc.record({ does: fc.constant('elsewhere'), ...at, row: fc.nat(1), level: fc.integer({ min: 1, max: 4 }) }),
);
// Everyone who shares a grade out: one by the Grader, the rest by the cell's menu, with a newer level first or not. Then
// ⌘Z, and the rest come back.
const allOut = fc
  .record({
    piece: fc.nat(1),
    first: fc.nat(1),
    level: fc.option(fc.integer({ min: 1, max: 4 })),
    clears: fc.boolean(),
  })
  .map(({ piece, first, level, clears }) => {
    const line = 'missing';
    const rest = [0, 1, 2, 3].filter(i => i !== first).map(student => ({ does: 'cell', student, piece, line }));
    return [
      { does: 'status', student: first, piece, line },
      ...(level ? [{ does: 'elsewhere', student: 1 - first, piece, row: 0, level }] : []),
      ...rest,
      { does: 'undo', again: false },
      ...(clears ? [{ does: 'cell', student: first, piece, line: 'clear' }] : []),
      ...rest,
    ];
  });
// The whole work cleared, or given one level, which leaves a row it was blank on, or at that level, as it was. That row is
// scored elsewhere, then ⌘Z, then ⌘⇧Z.
const newerRow = fc
  .record({
    ...at,
    level: fc.integer({ min: 1, max: 4 }),
    newer: fc.integer({ min: 1, max: 4 }),
    clears: fc.boolean(),
  })
  .map(({ level, newer, clears, ...work }) => [
    { does: 'elsewhere', ...work, row: 0, level },
    clears ? { does: 'cell', ...work, line: 'clear' } : { does: 'type', ...work, digit: `${level}`, text: null },
    { does: 'elsewhere', ...work, row: clears ? 1 : 0, level: newer },
    { does: 'undo', again: true },
  ]);
const madeUp = fc.record({
  gradingSystem: fc.constantFrom('proficiency', 'letter', 'both'),
  pieces: fc.array(piece, { minLength: 1, maxLength: 2 }),
  steps: fc
    .array(fc.oneof({ weight: 18, arbitrary: step }, allOut, newerRow), { minLength: 3, maxLength: 10, size: 'max' })
    .map(steps => steps.flat()),
});

function seed(cid, { gradingSystem, pieces, config = {} }) {
  COURSES[cid] = { id: cid, name: 'Science 10', gradingSystem };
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
  _cache.categories[cid] = ['labs', 'tests'].map((id, i) => ({ id, name: id, weight: 50, displayOrder: i }));
  _cache.students[cid] = STUDENTS.map(id => ({ id, firstName: 'Student', lastName: id }));
  const work = pieces.map(({ kind, together, isOwn, marks, maxPoints, ...a }, i) => ({
    ...a,
    id: 'a' + i,
    title: 'Work ' + i,
    scoreMode: kind === 'rubric' ? 'proficiency' : kind,
    maxPoints: kind === 'points' ? maxPoints : 1,
    ...(kind === 'rubric' && { rubricId: 'R1', tagIds: ['T1', 'T2'] }),
    ...(together === 2 && { collaboration: 'pair', pairs: [['s0', 's1']] }),
    ...(together > 2 && { collaboration: 'group', groups: [STUDENTS.slice(0, together)] }),
  }));
  _cache.assessments[cid] = work;
  _cache.statuses[cid] = {};
  _cache.courseConfigs[cid] = { ...config };
  _cache.scores[cid] = Object.fromEntries(
    STUDENTS.map((sid, s) => [
      sid,
      work.flatMap(({ id, scoreMode, rubricId, tagIds, date }, i) => {
        const { marks, together, isOwn } = pieces[i];
        const { score, mod, note } = marks[s < together && !(isOwn && s === 1) ? 0 : s];
        const { status, day = '2026-10-01' } = marks[s];
        if (status) _cache.statuses[cid][sid + ':' + id] = status;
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
          type: scoreTypeFor(work[i]), // as every score the app saves or loads has
        }));
      }),
    ]),
  );
  // A class that was opened is saved on the device too, and a group's copy is told from that what a save changed.
  for (const field of ['scores', 'statuses', 'assessments']) _saveCourseField(field, cid, _cache[field][cid]);
}

/* What a browser's number box answers with: a typo reads as blank, and says so. */
const inNumberBox = text => {
  const isNumber = /^-?(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?$/i.test(text);
  return { value: isNumber ? text : '', badInput: text !== '' && !isNumber };
};

const find = selector => document.querySelector(selector);
const menuLine = id => find(`.gb-ctx-menu [data-ctx="${id}"]:not(.is-disabled)`);
const show = mode =>
  (find(`.gb-scores-row`) === null) === (mode === 'scores') &&
  click(find(`[data-action="setView"][data-mode="${mode}"]`));
function endBox(box, text) {
  if (!box) return;
  if (text !== null) {
    const { value, badInput } = inNumberBox(text);
    box.value = value;
    box.validity = { badInput };
  }
  fire(box, 'blur');
}
const CELL_LINES = { clear: 'clearCell', missing: 'markMissing', excused: 'excuseCell', late: 'lateCell' };
const TITLE_LINES = { missing: 'markUngradedNS', excused: 'markUngradedEXC', undoBlanks: 'undoBulkStatus' };

/** Today's page's list of what ⌘Z takes back, as it hands it to a name's menu. */
let oldUndos;
function findUndos() {
  const { open } = GradebookStudentMenu;
  GradebookStudentMenu.open = (event, name, { undoStack }) => (oldUndos = undoStack);
  fire(find('#gb-rowheads .gb-grid-rowhead-name'), 'contextmenu');
  GradebookStudentMenu.open = open;
}
const CODES = { missing: 'NS', excused: 'EXC', late: 'LATE' };

/* KNOWN FAULTS, for the owner to settle: how a student graded with others loses their own mark. Each lost mark is worked
   out here and held to, so this is red the day the fault is fixed. Then it comes out, and the mark is what is expected.
   1. Off: one who was marked alone and is Missing or Excused still has their mark when the work is given to a pair or group.
      Once the status is off, _copyGroupGradeTo (shared/data-scoring.ts) writes the others' grade over it, or nothing when
      they have none.
   2. On: two marked one by one, then made a pair, have different grades. Missing or Excused takes the student's own grade
      off as if it were the group's (_clearGroupCopy), and keeps no copy. */
const lost = { off: 0, on: 0 };
const rowsOf = (cid, sid, aid) => saved(cid).scores[STUDENTS.indexOf(sid)].filter(row => JSON.parse(row)[0] === aid);
const butDay = rows => JSON.stringify(rows.map(row => JSON.parse(row).toSpliced(4, 1)));
/** Each mark that a change of status can lose: whose it is, and whether they are Missing or Excused. */
const marksAtRisk = cid =>
  _cache.assessments[cid].flatMap(({ id: aid }) =>
    STUDENTS.filter(sid => isLinkedGroupMember(cid, aid, sid)).flatMap(sid => {
      const [isOut, had, from] = [
        isGroupWithheld(cid, sid, aid),
        rowsOf(cid, sid, aid),
        _groupGradeHolder(cid, aid, sid),
      ];
      const isOwn = isOut || (from && rowsOf(cid, from, aid).length && butDay(rowsOf(cid, from, aid)) !== butDay(had));
      return had.length && isOwn ? [{ sid, aid, isOut, had }] : [];
    }),
  );
/** Holds each side to the marks these faults lose, and counts them. */
function expectMarksLost(cid, atRisk) {
  for (const { sid, aid, isOut, had } of atRisk) {
    if (isGroupWithheld(cid, sid, aid) === isOut) continue;
    const from = isOut && backToGroupGradeSource(cid, aid, sid);
    const left = isOut ? (from ? rowsOf(cid, from, aid) : had) : [];
    const isLost = butDay(left) !== butDay(had);
    expect(rowsOf(cid, sid, aid), `KNOWN FAULT ${isOut ? 'off' : 'on'}: their own mark is lost`).toEqual(
      isLost ? left : had,
    );
    if (isLost) lost[isOut ? 'off' : 'on'] += 1;
  }
}
/** What an entry says, but for its day. One with neither a score nor a comment is none. */
const entrySays = (cid, aid, e) =>
  JSON.stringify(e && (isScoreEntered(pieceOf(cid, aid), e) || e.note) ? [e.score, e.mod || 0, e.note || ''] : null);
/** ⌘Z on today's side, which has none, when `sid`'s status `code` came off a mark of their own: the status, each row the
    change altered as it was, and nothing else: a score it left alone, and newer by now, stays though its comment goes back
    (tests/typed-mark-save.test.js, "keeps a row changed since, and puts the comment back"). A score of their own,
    cleared since, is back too (there, "puts their own score back when the partner’s, the same, has been cleared since"),
    unless no one else shared the grade then: the one cleared was their own. Made before the change; the answer is given
    what it left. */
function backUnder(cid, sid, aid, code) {
  const own = () => (getScores(cid)[sid] || []).filter(e => e.assessmentId === aid);
  const at = (rows, tag) => rows.find(e => e.tagId === tag);
  const says = (rows, tag) => entrySays(cid, aid, at(rows, tag));
  const had = structuredClone(own());
  const isSharing = each => each !== sid && isLinkedGroupMember(cid, aid, each) && !isGroupWithheld(cid, each, aid);
  const isScored = (rows, tag) => isScoreEntered(pieceOf(cid, aid), at(rows, tag));
  const tookGroups = STUDENTS.some(isSharing);
  return left => () => {
    const [now, aside] = [structuredClone(own()), pieceOf(cid, aid).groupGradeAside];
    Grader.setStatus(cid, sid, aid, code);
    const isCleared = tag => tookGroups && isScored(had, tag) && !isScored(now, tag);
    const isBack = tag => isCleared(tag) || says(had, tag) === says(now, tag) || says(had, tag) !== says(left, tag);
    const tags = [...new Set([...had, ...now].map(e => e.tagId))];
    const score = (rows, tag) => JSON.stringify(JSON.parse(says(rows, tag) ?? 'null')?.slice(0, 2));
    // Given again since at the same level counts too, by its day, as in daysBack.
    const isGivenSince = tag => [now, left].every(rows => at(rows, tag)) && at(now, tag).date !== at(left, tag).date;
    const isNewer = tag =>
      !isCleared(tag) &&
      score(had, tag) === score(left, tag) &&
      (score(now, tag) !== score(left, tag) || isGivenSince(tag));
    const back = tag => (isNewer(tag) && at(now, tag) ? { ...at(now, tag), note: at(had, tag)?.note } : at(had, tag));
    const rows = structuredClone(tags.flatMap(tag => (isBack(tag) ? back(tag) : at(now, tag)) ?? []));
    const others = getScores(cid)[sid].filter(e => e.assessmentId !== aid);
    _groupWrite(cid, '', aid, () => saveScores(cid, { ...getScores(cid), [sid]: [...others, ...rows] }), []);
    saveAssessments(
      cid,
      _cache.assessments[cid].map(a => (a.id === aid ? { ...a, groupGradeAside: aside } : a)),
    );
  };
}
/** The grades set aside on each piece, in full, and the group each is for. KNOWN DIFFERENCE: ⌘Z can file one under another
    member, as today's does by hand, so it is not said who has it. Under two, or one who doesn't share the grade, it is. */
const setAside = cid =>
  _cache.assessments[cid].map(({ id, pairs = [], groups = [], groupGradeAside = {} }) => {
    const sharing = [...pairs, ...groups].map(members => members.filter(sid => isLinkedGroupMember(cid, id, sid)));
    return Object.entries(groupGradeAside).map(([sid, grade]) => {
      const group = sharing.find(members => members.includes(sid)) ?? [];
      const isOnly = group.filter(each => groupGradeAside[each]).length === 1;
      return { of: isOnly ? group : 'under ' + sid, grade };
    });
  });
/** All a class has saved: every student's scores, days, comments and statuses, who shares a grade, and what is set aside. */
const whole = cid => ({
  ...saved(cid),
  shares: _cache.assessments[cid].map(a => [a.collaboration, a.pairs, a.groups]),
  aside: setAside(cid),
});
const isWhole = (cid, was) => JSON.stringify(whole(cid)) === JSON.stringify(was);
/** Puts a class back as it is now, all of it. */
function wholeBack(cid) {
  const [scores, statuses, pieces] = structuredClone([
    getScores(cid),
    getAssignmentStatuses(cid),
    _cache.assessments[cid],
  ]);
  return () => {
    saveAssignmentStatuses(cid, { ...statuses });
    _groupWrite(cid, '', '', () => saveScores(cid, structuredClone(scores)), []);
    saveAssessments(cid, structuredClone(pieces));
  };
}
/** Taking a status back by hand copies the partner's mark, with its day. ⌘Z gives back the day `sid`'s own mark had, if
    its score is still what it was, whatever its comment says by now. One given again since, at the same level, keeps its
    own (tests/typed-mark-save.test.js, "leaves the day of another competency marked again since"). Made before the change;
    the answer is given what it left, before the status is taken back. */
function daysBack(cid, sid, aid) {
  const own = () => structuredClone((getScores(cid)[sid] || []).filter(e => e.assessmentId === aid));
  const had = own();
  const dayOn = (rows, tag) => rows.find(e => e.tagId === tag)?.date;
  const dayOf = e => {
    const was = had.find(each => each.tagId === e.tagId);
    const isSame = was && entrySays(cid, aid, { ...was, note: '' }) === entrySays(cid, aid, { ...e, note: '' });
    return isSame ? was.date : e.date;
  };
  return left => {
    const now = own();
    const isGivenSince = tag => [now, left].every(rows => dayOn(rows, tag)) && dayOn(now, tag) !== dayOn(left, tag);
    return () => {
      const day = e => (isGivenSince(e.tagId) ? dayOn(now, e.tagId) : dayOf(e));
      const rows = (getScores(cid)[sid] || []).map(e => (e.assessmentId === aid ? { ...e, date: day(e) } : e));
      _groupWrite(cid, '', aid, () => saveScores(cid, { ...getScores(cid), [sid]: rows }), []);
    };
  };
}
/** What the new rules' class is held to after ⌘Z of a status with nothing changed since: all it had before the status. */
let untouched = null;
/** A status given in the Grader. Today's has no Undo there. So ⌘Z with nothing changed since is held to the whole class as
    it was. Only once something has changed is it held to a stand-in: taking the status off by hand, with the mark's own
    day, or for one with a mark of their own under it, what they had. */
function giveStatus(old, rebuilt, { sid, aid, line }) {
  const was = getAssignmentStatus(old, sid, aid);
  const now = was === CODES[line] ? null : CODES[line];
  const atRisk = [old, rebuilt].map(cid => marksAtRisk(cid).filter(each => each.sid === sid && each.aid === aid));
  const isUnder = atRisk[0].some(({ isOut }) => isOut) && !['NS', 'EXC'].includes(now);
  const byHand = code => Grader.setStatus(old, sid, aid, code);
  const [under, ownDays, asItWas] = [backUnder(old, sid, aid, was), daysBack(old, sid, aid), wholeBack(old)];
  byHand(now);
  const left = structuredClone(getScores(old)[sid].filter(e => e.assessmentId === aid));
  const takeBack = () => {
    const putDays = ownDays(left);
    byHand(was);
    putDays();
  };
  const standIn = isUnder ? under(left) : takeBack;
  const [before, had] = [lastChange(rebuilt), whole(rebuilt)];
  typeStatus({ classId: rebuilt, studentId: sid, assessmentId: aid }, now && line);
  [old, rebuilt].forEach((cid, i) => expectMarksLost(cid, atRisk[i]));
  if (lastChange(rebuilt) === before) return;
  // At once, ⌘Z gives back exactly what was there, and Redo what it took back.
  const done = saved(rebuilt);
  undoLast(rebuilt);
  expect(whole(rebuilt), 'undo of a status').toEqual(had);
  if (isUnder) {
    standIn();
    expect(saved(old), 'undo of a status, on today’s side').toEqual(saved(rebuilt));
    byHand(now); // Redo takes the status off again, and the mark is lost again (fault 1)
  }
  redoLast(rebuilt);
  expect(saved(rebuilt), 'redo of a status').toEqual(isUnder ? saved(old) : done);
  const [change, after] = [lastChange(rebuilt), [old, rebuilt].map(whole)];
  const back = () => {
    if (isWhole(rebuilt, after[1])) untouched = had;
    if (isWhole(old, after[0])) asItWas();
    else standIn();
  };
  oldUndos.push({ cid: old, statuses: [], still: () => canUndo(change), back });
}
/** Today's page draws what was saved under it. */
const redraw = () => ['detailed', 'scores'].forEach(show);

/** The step on today's page. */
function onOldPage(does, { sid, aid, row, digit, text, key: pressed, line }) {
  const cells = () => [...document.querySelectorAll(`#gb-data td[data-sid="${sid}"][data-aid="${aid}"]`)];
  const cell = () => cells()[row % cells().length];
  const press = k => {
    document.querySelectorAll('.gb-focus').forEach(el => el.classList.remove('gb-focus'));
    cell().classList.add('gb-focus');
    cell().focus();
    key(cell(), k);
  };
  show(does === 'key' ? 'detailed' : 'scores');
  if (does === 'undo') key(document.body, 'z', { metaKey: true });
  if (does === 'type') {
    if (digit === null) {
      fire(cell(), 'contextmenu');
      click(menuLine('editCell'));
    } else press(digit);
    endBox(find('.gb-scores-input'), text);
  }
  if (does === 'key') {
    press(pressed);
    endBox(find('.gb-pts-input'), text);
  }
  if (does === 'cell') fire(cell(), 'contextmenu');
  if (does === 'column') fire(find(`.gb-grid-colhead[data-aid="${aid}"] .gb-grid-colhead-label`), 'contextmenu');
  if (does === 'row') fire(find(`#gb-rowheads .gb-grid-rowhead-name[data-sid="${sid}"]`), 'contextmenu');
  const chosen =
    does === 'cell'
      ? menuLine(CELL_LINES[line])
      : does === 'column'
        ? menuLine(TITLE_LINES[line])
        : does === 'row' && nameLines()[line];
  if (chosen) click(chosen);
}
const nameLines = () => [
  ...document.querySelectorAll('.gb-ctx-sub .gb-ctx-item:not(.is-disabled), .gb-ctx-item[data-ctx="undoLast"]'),
];

const giveElsewhere = (cid, { sid, aid, row, level }) =>
  Grader.setLevel(cid, sid, aid, columnOf(cid, aid, row).rowId, level, 0);

function columnOf(classId, aid, row) {
  const [columns] = readColumns(classId, [aid], 'criteria', []);
  return columns[row % columns.length];
}

/** The same step by the new rules. */
function byNewRules(does, { sid, aid, row, digit, text, key: pressed, line }, classId) {
  const cell = { classId, studentId: sid, assessmentId: aid };
  if (does === 'type' || does === 'key') {
    const { box } =
      does === 'type'
        ? keyPressed('scores', cell, null, digit)
        : keyPressed('competencies', cell, columnOf(classId, aid, row).rowId, pressed);
    // As web/ScoreBox.tsx saves: a typo is not a blank box.
    const { value, badInput } = text === null ? { value: box?.text } : inNumberBox(text);
    if (box && !badInput) boxDone(cell, value, !box.selects || text !== null, box.scoring);
  }
  const has = groups => groups.flat().some(each => each.id === line && !each.off);
  if (does === 'cell' && has(cellMenuAt(cell))) cellChose(cell, line);
  const work = { classId, assessmentId: aid, shown: STUDENTS };
  if (does === 'column' && has(titleMenuAt(work).groups)) titleChose(work, line);
  const name = { classId, studentId: sid, shown: _cache.assessments[classId].map(a => a.id), only: [] };
  if (does === 'row') {
    const lines = nameMenuAt(name)[1].flatMap(l => (l.id === 'undo' ? [] : l.list.flat().filter(({ count }) => count)));
    const undo = nameMenuAt(name)[1].filter(l => l.id === 'undo');
    const chosen = [...undo, ...lines][line];
    if (chosen) nameChose(name, chosen.id);
  }
}

/** One step on both sides. Answers with what ⌘Z took back by the new rules. */
function bothDo(does, where, old, rebuilt) {
  untouched = null;
  if (does === 'elsewhere') [old, rebuilt].forEach(cid => giveElsewhere(cid, where));
  if (does === 'status') giveStatus(old, rebuilt, where);
  onOldPage(does, where);
  const taken = does === 'undo' && undoLast(rebuilt);
  byNewRules(does, where, rebuilt);
  if (untouched) expect(whole(rebuilt), 'undo of a status, nothing changed since').toEqual(untouched);
  if (['elsewhere', 'status', 'undo'].includes(does)) redraw();
  return taken;
}

const pieceOf = (cid, aid) => _cache.assessments[cid].find(a => a.id === aid);
/** Every two students who share one grade, and whether what they have is the same: `isAlike` but for the day. */
function sharedIn(cid) {
  const marks = (sid, aid, day) =>
    JSON.stringify(
      getScores(cid)
        [sid].filter(e => e.assessmentId === aid)
        .map(({ tagId, score, mod = 0, note = '', date }) => [tagId, score, mod, note, day && date]),
    );
  return _cache.assessments[cid].flatMap(({ id, groupGradeAside }) => {
    const sharing = STUDENTS.filter(sid => isLinkedGroupMember(cid, id, sid) && !isGroupWithheld(cid, sid, id));
    const isSame = (one, two, day) => marks(one, id, day) === marks(two, id, day);
    return sharing.flatMap(one =>
      sharing.map(two => ({
        of: `${id} ${one}`,
        two,
        isAlike: isSame(one, two),
        // With the group's grade set aside, whoever isn't Missing or Excused has none, or their own.
        isSame: !groupGradeAside && isSame(one, two, true),
      })),
    );
  });
}
const isApart = (shared, aid, sid) => shared.some(each => !each.isSame && each.of === `${aid} ${sid}`);
/** What ⌘Z takes back differently after a step, each for the owner to settle: that one ⌘Z is left out, and no other. */
function leaveUndosOut({ does, aid, line }, rebuilt, { undos, change, isIdle, isTheirs }) {
  const [isOld, isNew] = [oldUndos.length > undos, lastChange(rebuilt) !== change];
  // Undo Marking Blank Cells: today's page spends ⌘Z on the marks already gone.
  if (does === 'column' && line === 'undoBlanks')
    oldUndos.splice(0, undos, ...oldUndos.filter(each => !each.statuses || each.back || each.aid !== aid));
  // An edit that changed nothing: today's page spends ⌘Z on it (Colin, Dec 22: it is skipped).
  else if (isOld && !isNew && isIdle) oldUndos.pop();
  // A grade that reached a partner who had none, or that very grade as their own, or a status on one whose grade is not
  // the pair's: today's page gives them the pair's grade, and ours what they had.
  else if (isOld && isNew && isTheirs) dropChange((oldUndos.pop(), lastChange(rebuilt)));
}
/** Item 4 of docs/decisions/2026-12-22-gradebook-marking-undo-and-look.md: a newer score stops ⌘Z only on a row the edit
    altered. Today's page differs for an edit of the whole work (Clear Score, or one level for every competency), where one
    on any row stops it. So a row the edit left as it was, and that has changed since, comes off today's own list. */
function leaveNewerRowsOut(undo) {
  if (!(undo?.tagIds?.length > 1)) return;
  const { cid, sid, aid, tagIds, prevEntries } = undo;
  const says = e => entrySays(cid, aid, e);
  const after = JSON.parse(undo.after);
  const isNewer = (tagId, i) => {
    const left = JSON.stringify(after[i] && after[i].slice(0, 3));
    const now = getScores(cid)[sid].find(e => e.assessmentId === aid && e.tagId === tagId);
    return says(prevEntries[i]) === left && says(now) !== left;
  };
  const kept = tagIds.map((tagId, i) => !isNewer(tagId, i));
  const [ids, entries, states] = [tagIds, prevEntries, after].map(list => list.filter((_, i) => kept[i]));
  Object.assign(undo, { tagIds: ids, prevEntries: entries, after: JSON.stringify(states) });
}
/** The same item: "Undo looks only at the score that was edited." Today's page looks at the comment beside it too, and gives a
    cleared score back to nobody once that has changed. That one ⌘Z is left out on both sides. */
function leaveNewerCommentsOut(undo, rebuilt) {
  if (!undo?.tagIds || isScoreLocked(undo.cid, undo.sid, undo.aid)) return;
  const { cid, sid, aid, tagIds } = undo;
  const now = tagIds.map(tagId => getScores(cid)[sid].find(e => e.assessmentId === aid && e.tagId === tagId));
  const left = JSON.parse(undo.after).map(each => each ?? [null, 0, '']);
  const scoreOf = e => (e && isScoreEntered(pieceOf(cid, aid), e) ? [Number(e.score), e.mod || 0] : [null, 0]);
  const isSameScore = now.every((e, i) => JSON.stringify(scoreOf(e)) === JSON.stringify(left[i].slice(0, 2)));
  const isSameComment = now.every((e, i) => (e?.note || '') === left[i][2]);
  if (isSameScore && !isSameComment) dropChange((oldUndos.pop(), lastChange(rebuilt)));
}
/** Steps the two sides are known to take differently. Each is for the owner to settle, then comes out of here. */
function leftOut(does, { sid, aid, row, digit, text, key: pressed, line }, classId) {
  // Clear Score on Missing or Excused work: today's page clears the score kept under it (Colin, Dec 22: refused).
  if (does === 'cell' && line === 'clear') return isScoreLocked(classId, sid, aid);
  if (does === 'elsewhere') return pieceOf(classId, aid).scoreMode !== 'proficiency';
  // Edit Score, or a key, on Missing or Excused work: today's page clears its score, and counts a step to undo even when
  // nothing is saved. The new rules say to take the status off.
  if (isScoreLocked(classId, sid, aid) && (does === 'key' || digit === null)) return true;
  if (does === 'type') {
    // The score the box opened on, typed again: it is saved now (Colin, Dec 22), and today's page takes it as unchanged.
    const start = boxStart(readCellShown(classId, sid, aid));
    return (digit !== null || text !== null) && inNumberBox(text ?? digit).value === start;
  }
  if (does !== 'key') return false;
  // An empty cell cleared: today's page can take a student's partner out of the pair's grade over it.
  const { rowId, takes } = columnOf(classId, aid, row);
  const isBox = pieceOf(classId, aid).scoreMode === 'points' && !['Backspace', 'Delete'].includes(pressed);
  const clears = isBox ? !inNumberBox(text ?? pressed).value : ['0', 'Backspace', 'Delete'].includes(pressed);
  return clears && !hasScore({ classId, studentId: sid, assessmentId: aid, rowId: takes === 'piece' ? null : rowId });
}

/* An entry with neither a score nor a comment is the same as none, as both undos have it. */
const saved = cid => ({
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

// Edit Score on rubric or Complete/Incomplete work opens the grader, which saves nothing by opening.
PageAssignments.openGrader = () => {};
let classes = 0;
/** One made-up class on each side, for `work` to mark. */
function inBoth(made, work) {
  const [old, rebuilt] = ['old' + classes, 'new' + classes++];
  mount(() => [old, rebuilt].forEach(cid => seed(cid, made)), { course: old });
  vi.stubGlobal('Event', document.defaultView.Event);
  findUndos();
  try {
    work(old, rebuilt);
  } finally {
    dismissSyncToast();
    vi.unstubAllGlobals();
    unmount();
    [old, rebuilt].forEach(_clearCourseLocalState); // or thousands of classes fill the memory
  }
}
/** Every cell of today's Scores against what the new page draws there. Missing and Excused stand alone. */
function sameWords(rebuilt) {
  show('scores');
  for (const el of document.querySelectorAll('.gb-scores-cell')) {
    const { sid, aid } = el.dataset;
    const shown = readCellShown(rebuilt, sid, aid);
    const hasScore = shown.kind !== 'none' && !hasStatus(shown);
    const marks = hasScore ? (shown.late ? 'L' : '') + (shown.separate ? 'S' : '') : '';
    expect((shown.lines.join('') || '—') + marks, `${sid} on ${aid}`).toBe(el.textContent.trim());
  }
}
/** What is saved, with the dates left out of one cell, and of its partners', who share its grade. */
const undated = (state, { classId, studentId, assessmentId }) => ({
  ...state,
  scores: state.scores.map((rows, i) =>
    STUDENTS[i] !== studentId && !isLinkedGroupMember(classId, assessmentId, STUDENTS[i])
      ? rows
      : rows.map(row => {
          const [aid, tagId, score, mod, , ...rest] = JSON.parse(row);
          return aid === assessmentId ? JSON.stringify([aid, tagId, score, mod, '', ...rest]) : row;
        }),
  ),
});
/** What is saved, with each student's Overall Comment on a piece said once: it is one comment, whichever of the piece's rows
    hold it. Which do is held by tests of their own, above and in tests/typed-mark-save.test.js. */
function read(cid) {
  const { scores, ...rest } = saved(cid);
  const all = scores.map(rows => rows.map(row => JSON.parse(row)));
  return {
    ...rest,
    scores: all.map(rows =>
      rows.filter(([, , score]) => score !== null).map(row => JSON.stringify(row.toSpliced(6, 1))),
    ),
    comments: all.map(rows => Object.fromEntries(rows.filter(row => row[6]).map(row => [row[0], row[6]]))),
  };
}
const same = fc.property(madeUp, made =>
  inBoth(made, (old, rebuilt) => {
    expect(read(rebuilt)).toEqual(read(old));
    const setElsewhere = new Set();
    const steps = made.steps.map(({ piece: p, ...each }) => ({ ...each, aid: 'a' + (p % made.pieces.length) }));
    for (const { does, student, again, ...more } of steps) {
      const where = { sid: STUDENTS[student], row: 0, ...more };
      if (leftOut(does, where, rebuilt)) continue;
      if (does === 'elsewhere') setElsewhere.add(`${where.aid} ${where.sid}`);
      const was = JSON.stringify(read(old));
      const shared = sharedIn(rebuilt);
      const at = { undos: oldUndos.length, change: lastChange(rebuilt) };
      const before = read(rebuilt);
      if (does === 'undo' || does === 'row') {
        leaveNewerCommentsOut(oldUndos.at(-1), rebuilt);
        leaveNewerRowsOut(oldUndos.at(-1));
      }
      const atRisk = [old, rebuilt].map(marksAtRisk);
      const isTaken = bothDo(does, where, old, rebuilt);
      if (does !== 'status') [old, rebuilt].forEach((cid, i) => expectMarksLost(cid, atRisk[i]));
      expect(read(rebuilt), does).toEqual(read(old));
      const redone = isTaken && again && redoLast(rebuilt);
      if (redone) {
        // A column or a name marks only who is still blank, and a grade goes to all who share it by then: neither is as
        // before when partners had two grades.
        const { cell } = redone;
        // A score set on another device carries that day's date. Redo gives back the change's own score, dated as it was.
        const isShared = cell && isLinkedGroupMember(rebuilt, cell.assessmentId, cell.studentId);
        const sharing = isShared ? STUDENTS : [cell?.studentId];
        const isDated = cell && !sharing.some(sid => setElsewhere.has(`${cell.assessmentId} ${sid}`));
        const as = state => (isDated ? state : undated(state, cell));
        if (cell && !isApart(shared, cell.assessmentId, cell.studentId))
          expect(as(read(rebuilt)), 'redo').toEqual(as(before));
        undoLast(rebuilt);
        expect(read(rebuilt), 'undo after redo').toEqual(read(old));
      } else expect(read(rebuilt), 'no redo').toEqual(read(old));
      const isIdle = JSON.stringify(read(old)) === was;
      const sharing = sharedIn(rebuilt);
      const isTheirs =
        does === 'status'
          ? isApart(shared, where.aid, where.sid) || isApart(sharing, where.aid, where.sid)
          : sharing.some(
              now => now.isAlike && shared.some(was => was.of === now.of && was.two === now.two && !was.isSame),
            );
      leaveUndosOut({ does, ...where }, rebuilt, { ...at, isIdle, isTheirs });
    }
    sameWords(rebuilt);
  }),
);

/** Found by a run on Dec 26: Missing taken off a mark of their own, the group's cleared and given again at the same level,
    then ⌘Z twice. The mark given again keeps its day. */
const GIVEN_AGAIN = {
  gradingSystem: 'proficiency',
  pieces: [
    {
      ...{ kind: 'proficiency', maxPoints: 4, tagIds: [], date: '', categoryId: null, together: 3, isOwn: false },
      marks: [1, 'NS', 'EXC', null].map(has => ({
        ...{ score: has === 1 ? 1 : null, mod: -1, note: '', day: '2026-10-01' },
        status: has === 1 ? null : has,
      })),
    },
  ],
  steps: [
    { does: 'status', student: 1, piece: 0, line: 'missing' },
    { does: 'cell', student: 0, piece: 0, line: 'clear' },
    { does: 'elsewhere', student: 0, piece: 0, row: 1, level: 1 },
    { does: 'undo', again: true },
    { does: 'undo', again: false },
  ],
};
/** Found by a run on Dec 27: Excused off a mark of their own, the group's same grade cleared, one row given again, ⌘Z. */
const CLEARED_BESIDE = {
  gradingSystem: 'proficiency',
  pieces: [
    {
      ...GIVEN_AGAIN.pieces[0],
      tagIds: ['T1', 'T2'],
      marks: ['EXC', null, 'NS', null].map((status, i) => ({
        ...{ score: i ? null : 1, mod: -1, note: '', day: '2026-10-01' },
        status,
      })),
    },
  ],
  steps: [
    { does: 'status', student: 0, piece: 0, line: 'late' },
    { does: 'elsewhere', student: 0, piece: 0, row: 0, level: 1 },
    { does: 'cell', student: 0, piece: 0, line: 'clear' },
    { does: 'elsewhere', student: 0, piece: 0, row: 1, level: 1 },
    { does: 'undo', again: true },
    { does: 'undo', again: false },
    { does: 'undo', again: false },
  ],
};

it(
  `leaves the same scores as today's page after ${RUNS} made-up runs of marking`,
  { timeout: 20000 + RUNS * 200 },
  async () => {
    Object.assign(lost, { off: 0, on: 0 });
    await fc.assert(same, { numRuns: RUNS, examples: [[GIVEN_AGAIN], [CLEARED_BESIDE]] });
    expect(Math.min(lost.off, lost.on)).toBeGreaterThan(0); // the runs met both known faults
  },
);

/* Runs that once lost or changed a mark, each on work whose two competencies are both at 2. */
const TWO = { score: 2, mod: 0, note: '', status: null };
const work = more => ({
  kind: 'proficiency',
  tagIds: ['T1', 'T2'],
  date: '2026-10-01',
  marks: [TWO, TWO, TWO, TWO],
  ...more,
});
const FIRST = { sid: 's0', aid: 'a0', row: 0, text: null };
/** Works `steps` on both sides, then gives what `read` finds on today's page and by the new rules. */
function afterBoth(pieces, steps, read, config) {
  let found;
  inBoth({ gradingSystem: 'proficiency', pieces, config }, (old, rebuilt) => {
    for (const { does, ...where } of steps) bothDo(does, { ...FIRST, ...where }, old, rebuilt);
    found = [read(old), read(rebuilt)];
  });
  return found;
}
const levels = cid => getScores(cid).s0.map(({ tagId, score }) => [tagId, score]);

it('⌘Z leaves both levels when the work is Missing by then', () => {
  const steps = [{ does: 'key', key: '3' }, { does: 'cell', line: 'missing' }, { does: 'undo' }];
  expect(afterBoth([work()], steps, levels)).toEqual(
    Array(2).fill([
      ['T1', 3],
      ['T2', 2],
    ]),
  );
});

it('⌘Z takes back one competency’s level though another on the work has changed since (J3)', () => {
  inBoth({ gradingSystem: 'proficiency', pieces: [work()] }, (old, rebuilt) => {
    const step = (does, more) => bothDo(does, { ...FIRST, ...more }, old, rebuilt);
    const both = () => [old, rebuilt].map(cid => Object.fromEntries(levels(cid)));
    step('key', { key: '3' });
    [old, rebuilt].forEach(cid => giveElsewhere(cid, { ...FIRST, row: 1, level: 4 }));
    step('undo');
    expect(both()).toEqual(Array(2).fill({ T1: 2, T2: 4 }));
    // Its own level changed since: the newer one stays.
    step('key', { key: '3' });
    [old, rebuilt].forEach(cid => giveElsewhere(cid, { ...FIRST, row: 0, level: 1 }));
    step('undo');
    expect(both()).toEqual(Array(2).fill({ T1: 1, T2: 4 }));
  });
});

it.each([
  { does: 'key', key: '0' },
  { does: 'cell', line: 'clear' },
])('⌘Z leaves a comment on the one row it was on (%o)', step => {
  const said = work({ kind: 'points', maxPoints: 10, marks: [{ ...TWO, note: 'Say more.' }, TWO, TWO, TWO] });
  const read = cid =>
    getScores(cid)
      .s0.map(({ tagId, score, note }) => [tagId, score, note])
      .sort();
  const whole = [
    ['T1', 2, 'Say more.'],
    ['T2', 2, ''],
  ];
  expect(afterBoth([said], [step, { does: 'undo' }], read)).toEqual([whole, whole]);
});

/* Pairs: s0 and s1 share the grade. */
const pair = (...statuses) =>
  work({ together: 2, marks: [0, 1, 2, 3].map(i => ({ ...TWO, status: statuses[i] ?? null })) });
const both = cid =>
  ['s0', 's1'].map(sid =>
    getScores(cid)
      [sid].map(({ score }) => score)
      .filter(Boolean),
  );

it('Clear Score on one of a pair clears both, so the next key can’t part them', () => {
  const said = { ...pair(), marks: [{ ...TWO, note: 'Say more.' }, TWO, TWO, TWO] };
  expect(afterBoth([said], [{ does: 'cell', line: 'clear' }], both)).toEqual([
    [[], []],
    [[], []],
  ]);
});

it('Clear Score clears both of a pair after ⌘Z took Missing off, with the Overall Comment on one row or on both', () => {
  const out = { ...TWO, note: 'Say more.', status: 'NS' };
  const said = work({ together: 2, isOwn: true, marks: [TWO, out, TWO, TWO] });
  const steps = [
    { does: 'status', line: 'missing' },
    { does: 'cell', sid: 's1', line: 'missing' },
    { does: 'undo' },
    { does: 'cell', line: 'clear' },
  ];
  const read = cid => [both(cid), _cache.assessments[cid][0].gradedSeparately ?? []];
  const notes = cid => ['s0', 's1'].map(sid => getScores(cid)[sid].filter(({ note }) => note).length);
  expect(afterBoth([said], steps.slice(0, 3), notes)[1]).toEqual([2, 1]);
  // Colin, Dec 25 2026: clearing a score a group shares clears it for the whole group.
  expect(afterBoth([said], steps, read)).toEqual(Array(2).fill([[[], []], []]));
});

it('Clear Score leaves a partner whose Overall Comment is another their own grade', () => {
  const said = work({
    together: 2,
    isOwn: true,
    marks: [{ ...TWO, note: 'Good.' }, { ...TWO, note: 'Say more.' }, TWO, TWO],
  });
  expect(afterBoth([said], [{ does: 'cell', line: 'clear' }], both)).toEqual(Array(2).fill([[], [2, 2]]));
});

it('⌘Z gives the pair’s grade to a partner who was Missing when it was cleared, and no longer is', () => {
  const steps = [{ does: 'cell', line: 'clear' }, { does: 'cell', sid: 's1', line: 'late' }, { does: 'undo' }];
  const found = afterBoth([pair(null, 'NS')], steps, both);
  expect(found.map(each => each.map(scores => scores.sort()))).toEqual(Array(2).fill([[2, 2], [2, 2]])); // prettier-ignore
});

it.each(['missing', 'excused'])('⌘Z still works once the partner is %s, and gives them no score', line => {
  const steps = [{ does: 'cell', line: 'clear' }, { does: 'cell', sid: 's1', line }, { does: 'undo' }];
  expect(afterBoth([pair()], steps, both)).toEqual(Array(2).fill([[2, 2], []]));
  const typedFirst = [{ does: 'key', key: '4' }, ...steps.slice(1)];
  expect(afterBoth([pair()], typedFirst, both)).toEqual(Array(2).fill([[2, 2], []]));
});

/* Missing on s0 in the Grader, then on s1, and ⌘Z: with everyone out, the pair's grade is set aside. */
const [OUT, PARTNER_OUT] = [{ does: 'status', line: 'missing' }, { does: 'cell', sid: 's1', line: 'missing' }]; // prettier-ignore

/* A student's own mark, lost when they are graded with others. On work marked for each alone, which is then given together.
   Every line that says KNOWN FAULT is what the app does, not what it should: it goes red the day that is fixed. */
const NONE = { ...TWO, score: null };
const alone = (...scores) => work({ marks: [0, 1, 2, 3].map(i => ({ ...TWO, score: scores[i] ?? null })) });
const giveTogether = (cid, ...who) =>
  saveAssessments(
    cid,
    _cache.assessments[cid].map(a => ({
      ...a,
      ...(who.length > 2 ? { collaboration: 'group', groups: [who] } : { collaboration: 'pair', pairs: [who] }),
    })),
  );
const scoresOf = cid => STUDENTS.slice(0, 3).map(sid => rowsOf(cid, sid, 'a0').map(row => JSON.parse(row)[2]));
const S0 = rebuilt => ({ classId: rebuilt, studentId: 's0', assessmentId: 'a0' });

describe.each([['excused'], ['missing']])('A mark of their own, under %s, on work given together since', status => {
  it.each([
    ['a pair, and the partner has no grade', [3], ['s0', 's1'], [[], [], []]],
    ['a pair, and the partner has a 4', [3, 4], ['s0', 's1'], [[4, 4], [4, 4], []]],
    ['a group of three, and the others have no grade', [3], STUDENTS.slice(0, 3), [[], [], []]],
    [
      'a group of three, and the others have a 4',
      [3, 4, 4],
      STUDENTS.slice(0, 3),
      [
        [4, 4],
        [4, 4],
        [4, 4],
      ],
    ],
  ])('in %s', (_, scores, who, gone) => {
    inBoth({ gradingSystem: 'proficiency', pieces: [alone(...scores)] }, (old, rebuilt) => {
      Grader.setStatus(old, 's0', 'a0', CODES[status]);
      typeStatus(S0(rebuilt), status);
      [old, rebuilt].forEach(cid => giveTogether(cid, ...who));
      const had = saved(rebuilt);
      expect(scoresOf(rebuilt)[0]).toEqual([3, 3]);
      Grader.setStatus(old, 's0', 'a0', null);
      typeStatus(S0(rebuilt), null);
      expect([old, rebuilt].map(scoresOf), 'KNOWN FAULT off: their own 3 is lost').toEqual([gone, gone]);
      undoLast(rebuilt);
      expect(saved(rebuilt), 'undo gives back the 3 and the status').toEqual(had);
      redoLast(rebuilt);
      expect(scoresOf(rebuilt), 'KNOWN FAULT off: Redo loses it again').toEqual(gone);
      undoLast(rebuilt);
      expect(saved(rebuilt)).toEqual(had);
    });
  });

  it('with everyone out, comes back whole by ⌘Z, and the grade set aside stays', () => {
    inBoth({ gradingSystem: 'proficiency', pieces: [alone(3, 4, 4)] }, (_, rebuilt) => {
      typeStatus(S0(rebuilt), status);
      giveTogether(rebuilt, 's0', 's1', 's2');
      for (const sid of ['s1', 's2']) typeStatus({ ...S0(rebuilt), studentId: sid }, status);
      const read = () => [saved(rebuilt), pieceOf(rebuilt, 'a0').groupGradeAside];
      const had = structuredClone(read());
      expect([scoresOf(rebuilt), Object.keys(had[1])]).toEqual([[[3, 3], [], []], ['s2']]);
      typeStatus(S0(rebuilt), null);
      expect(scoresOf(rebuilt)).toEqual([[3, 3], [], []]); // nobody's grade to write over it
      undoLast(rebuilt);
      expect(read()).toEqual(had);
    });
  });

  it('is not put back by ⌘Z over a grade the pair was given since', () => {
    inBoth({ gradingSystem: 'proficiency', pieces: [alone(3, 4)] }, (_, rebuilt) => {
      typeStatus(S0(rebuilt), status);
      giveTogether(rebuilt, 's0', 's1');
      typeStatus(S0(rebuilt), null);
      giveElsewhere(rebuilt, { ...FIRST, sid: 's1', level: 1 });
      const now = saved(rebuilt);
      expect(undoLast(rebuilt)).toBe(null);
      expect(saved(rebuilt)).toEqual(now);
    });
  });

  it('is lost when the status goes on, for partners marked apart before they were a pair', () => {
    inBoth({ gradingSystem: 'proficiency', pieces: [alone(3, 4)] }, (old, rebuilt) => {
      [old, rebuilt].forEach(cid => giveTogether(cid, 's0', 's1'));
      const had = saved(rebuilt);
      Grader.setStatus(old, 's0', 'a0', CODES[status]);
      typeStatus(S0(rebuilt), status);
      const gone = [[], [4, 4], []];
      expect([old, rebuilt].map(scoresOf), 'KNOWN FAULT on: their own 3 is lost').toEqual([gone, gone]);
      undoLast(rebuilt);
      expect(saved(rebuilt), 'undo gives it back').toEqual(had);
      Grader.setStatus(old, 's0', 'a0', null);
      expect(scoresOf(old), 'KNOWN FAULT on: off by hand gives the partner’s').toEqual([[4, 4], [4, 4], []]);
    });
  });

  it('is lost after Back to Group Grade under it, for one graded separately', () => {
    inBoth({ gradingSystem: 'proficiency', pieces: [pair()] }, (old, rebuilt) => {
      for (const cid of [old, rebuilt]) {
        Grader.gradeSeparately(cid, 'a0', 's0');
        for (const row of [0, 1]) giveElsewhere(cid, { ...FIRST, row, level: 3 });
        Grader.setStatus(cid, 's0', 'a0', CODES[status]);
        Grader.backToGroupGrade(cid, 'a0', 's0');
      }
      const had = saved(rebuilt);
      expect(scoresOf(rebuilt)).toEqual([
        [3, 3],
        [2, 2],
        [2, 2],
      ]);
      Grader.setStatus(old, 's0', 'a0', null);
      typeStatus(S0(rebuilt), null);
      const gone = [
        [2, 2],
        [2, 2],
        [2, 2],
      ];
      expect([old, rebuilt].map(scoresOf), 'KNOWN FAULT off: their own 3 is lost').toEqual([gone, gone]);
      undoLast(rebuilt);
      expect(saved(rebuilt), 'undo gives it back').toEqual(had);
    });
  });
});

it.each([['points'], ['rubric'], ['complete']])('A mark of their own under Excused is lost on %s work too', kind => {
  const marks = [{ ...TWO, score: 3 }, NONE, NONE, NONE];
  inBoth({ gradingSystem: 'proficiency', pieces: [work({ kind, marks })] }, (_, rebuilt) => {
    typeStatus(S0(rebuilt), 'excused');
    giveTogether(rebuilt, 's0', 's1');
    const had = saved(rebuilt);
    expect(had.scores[0]).toHaveLength(2);
    typeStatus(S0(rebuilt), null);
    expect(saved(rebuilt).scores[0], 'KNOWN FAULT off').toEqual([]);
    undoLast(rebuilt);
    expect(saved(rebuilt)).toEqual(had);
  });
});

it('⌘Z gives back a mark under Excused though the pair’s grade is set aside, found by the made-up runs', () => {
  const marks = [{ ...TWO, score: 1 }, { ...TWO, score: 1, status: 'EXC' }, NONE, NONE];
  inBoth(
    { gradingSystem: 'proficiency', pieces: [work({ tagIds: [], date: '', together: 2, marks })] },
    (old, rebuilt) => {
      bothDo('cell', { ...FIRST, line: 'excused' }, old, rebuilt);
      const had = saved(rebuilt);
      bothDo('status', { ...FIRST, sid: 's1', line: 'late' }, old, rebuilt);
      bothDo('undo', FIRST, old, rebuilt);
      expect([old, rebuilt].map(saved)).toEqual([had, had]);
      expect(scoresOf(rebuilt)).toEqual([[], [1], []]);
    },
  );
});

it('⌘Z of Missing gives back the day of the mark, though the partner’s same grade has another', () => {
  const marks = [{ ...TWO, score: 3, day: '2026-11-05' }, { ...TWO, score: 3 }, TWO, TWO];
  const before = work({ date: '2026-10-15', marks: [{ ...TWO, score: 1 }, TWO, TWO, TWO] });
  const pieces = [work({ date: '', together: 2, marks, isOwn: true }), before];
  inBoth({ gradingSystem: 'proficiency', pieces, config: { calcMethod: 'mostRecent' } }, (old, rebuilt) => {
    const read = () => [
      getScores(rebuilt)
        .s0.map(({ score, date }) => [score, date])
        .sort(),
      getOverallProficiency(rebuilt, 's0'),
    ];
    const had = read();
    expect(had[1]).toBe(3);
    typeStatus({ classId: rebuilt, studentId: 's0', assessmentId: 'a0' }, 'missing');
    undoLast(rebuilt);
    expect(read()).toEqual(had);
  });
});

/* A pair with the same 1, given on different days: s0's is under Missing, and s1's is dated November 5. */
const twoDays = work({ tagIds: [], date: '', together: 2, marks: [{ ...TWO, score: 1, status: 'NS' }, { ...TWO, day: '2026-11-05' }, NONE, NONE] }); // prettier-ignore
const daysOf = cid => getScores(cid).s1.map(({ score, date }) => [score, date]);

it('⌘Z of Missing gives back the mark’s own day though the partner is back since, found by the made-up runs', () => {
  const steps = [{ does: 'status', sid: 's1', line: 'missing' }, { does: 'cell', line: 'missing' }, { does: 'undo' }];
  expect(afterBoth([twoDays], steps, daysOf)).toEqual(Array(2).fill([[1, '2026-11-05']]));
});

it('⌘Z of Missing leaves a score the partner was given since its newer day', () => {
  const steps = [
    { does: 'status', sid: 's1', line: 'missing' },
    { does: 'cell', line: 'missing' },
    { does: 'elsewhere', level: 3 },
    { does: 'undo' },
  ];
  const found = afterBoth([twoDays], steps, cid => [daysOf(cid), getScores(cid).s0.map(({ score, date }) => [score, date])]); // prettier-ignore
  expect(found[1]).toEqual(found[0]);
  expect(found[1][0]).toEqual(found[1][1]); // the partner's 3, and its day
  expect(found[1][0]).toEqual([[3, expect.not.stringMatching('2026-11-05')]]);
});

it('KNOWN DIFFERENCE: ⌘Z files the pair’s grade set aside under the other partner, as today’s does by hand', () => {
  inBoth({ gradingSystem: 'proficiency', pieces: [pair()] }, (old, rebuilt) => {
    for (const sid of ['s0', 's1']) {
      Grader.setStatus(old, sid, 'a0', 'NS');
      typeStatus({ ...S0(rebuilt), studentId: sid }, 'missing');
    }
    const under = () => [old, rebuilt].map(cid => Object.keys(pieceOf(cid, 'a0').groupGradeAside ?? {}));
    const had = whole(rebuilt);
    expect(under()).toEqual([['s1'], ['s1']]);
    Grader.setStatus(old, 's0', 'a0', null);
    typeStatus(S0(rebuilt), null);
    expect(under()).toEqual([[], []]);
    Grader.setStatus(old, 's0', 'a0', 'NS');
    undoLast(rebuilt);
    expect(under()).toEqual([['s0'], ['s0']]);
    expect(whole(rebuilt), 'the same grade, for the same pair').toEqual(had);
    expect(had.aside[0]).toMatchObject([{ of: ['s0', 's1'], grade: { entries: [{ score: 2 }, { score: 2 }] } }]);
  });
});

it('⌘Z puts the comment under Missing back on the one row it was on, not on both', () => {
  const own = { ...TWO, status: 'NS', note: 'Say more.' };
  const piece = work({
    tagIds: ['T1', 'T2'],
    together: 2,
    isOwn: true,
    marks: [{ ...TWO, score: 1 }, own, NONE, NONE],
  });
  inBoth({ gradingSystem: 'proficiency', pieces: [piece] }, (_, rebuilt) => {
    const had = saved(rebuilt);
    typeStatus({ classId: rebuilt, studentId: 's1', assessmentId: 'a0' }, null);
    undoLast(rebuilt);
    expect(saved(rebuilt)).toEqual(had);
  });
});

it('Redo takes Missing off as the first time did, with the rest of the group Missing since', () => {
  const own = { ...TWO, status: 'NS' };
  inBoth(
    { gradingSystem: 'proficiency', pieces: [work({ together: 3, marks: [own, NONE, NONE, NONE] })] },
    (_, rebuilt) => {
      const at = studentId => ({ classId: rebuilt, studentId, assessmentId: 'a0' });
      typeLevel(at('s1'), null); // the group's score, cleared
      const first = saved(rebuilt);
      typeStatus(at('s0'), null);
      const off = saved(rebuilt);
      for (const sid of ['s1', 's2']) setAssignmentStatus(rebuilt, sid, 'a0', 'NS');
      expect(off.scores[0]).toEqual([]); // the group has no grade
      undoLast(rebuilt);
      expect(saved(rebuilt).scores[0]).toEqual(first.scores[0]);
      redoLast(rebuilt);
      expect(saved(rebuilt).scores[0]).toEqual([]);
      undoLast(rebuilt);
      expect(saved(rebuilt).scores[0]).toEqual(first.scores[0]);
    },
  );
});

it('Redo of the same score typed again leaves a newer one, though typing it split the student off', () => {
  const marks = [{ ...TWO, score: 1 }, TWO, TWO, TWO];
  inBoth({ gradingSystem: 'proficiency', pieces: [work({ together: 2, isOwn: true, marks })] }, (_, rebuilt) => {
    const cell = { classId: rebuilt, studentId: 's1', assessmentId: 'a0' };
    const { rowId } = columnOf(rebuilt, 'a0', 0);
    keyPressed('competencies', cell, rowId, '2');
    giveElsewhere(rebuilt, { sid: 's1', aid: 'a0', row: 0, level: 4 });
    undoLast(rebuilt);
    redoLast(rebuilt);
    expect(both(rebuilt)[1][0]).toBe(4);
  });
});

it('⌘Z of Missing leaves blank a partner who was blank, though the pair’s grade is set aside', () => {
  const marks = [{ ...TWO, score: null }, TWO, TWO, TWO];
  inBoth({ gradingSystem: 'proficiency', pieces: [work({ together: 2, isOwn: true, marks })] }, (_, rebuilt) => {
    const give = sid => typeStatus({ classId: rebuilt, studentId: sid, assessmentId: 'a0' }, 'missing');
    give('s1');
    expect(both(rebuilt)).toEqual([[], []]);
    give('s0');
    undoLast(rebuilt);
    expect(both(rebuilt)).toEqual([[], []]);
    undoLast(rebuilt);
    expect(both(rebuilt)).toEqual([[], [2, 2]]);
  });
});

it('⌘Z of Clear Score puts back one criterion though the other was scored since, where today’s does nothing', () => {
  const none = { ...TWO, score: null };
  const steps = [
    { does: 'key', key: '1' },
    { does: 'cell', line: 'clear' },
    { does: 'elsewhere', row: 1, level: 1 },
    { does: 'undo' },
  ];
  const read = cid => levels(cid).filter(([, score]) => score).sort(); // prettier-ignore
  const found = afterBoth([work({ kind: 'rubric', marks: [none, none, none, none] })], steps, read);
  expect(found).toEqual([[['C2', 1]], [['C1', 1], ['C2', 1]]]); // prettier-ignore
});

it('⌘Z gives back a cleared Incomplete though its comment has changed since, where today’s does nothing', () => {
  const incomplete = { ...TWO, score: 0, note: 'Say more.' };
  const piece = work({ kind: 'complete', tagIds: [], marks: [incomplete, NONE, NONE, NONE] });
  inBoth({ gradingSystem: 'proficiency', pieces: [piece] }, (old, rebuilt) => {
    bothDo('key', { ...FIRST, key: '0' }, old, rebuilt);
    // As another device leaves it.
    for (const cid of [old, rebuilt]) Grader.setOverallComment(cid, 's0', 'a0', 'Better.');
    const row = cid => rowsOf(cid, 's0', 'a0').map(each => [JSON.parse(each)[2], JSON.parse(each)[6]]);
    expect([old, rebuilt].map(row)).toEqual([[[null, 'Better.']], [[null, 'Better.']]]);
    bothDo('undo', FIRST, old, rebuilt);
    expect([old, rebuilt].map(row)).toEqual([[[null, 'Better.']], [[0, 'Better.']]]);
  });
});

it('⌘Z of Missing, with the partner Missing too, leaves no copy of a grade that is then cleared', () => {
  const steps = [OUT, PARTNER_OUT, { does: 'undo' }, { does: 'cell', line: 'clear' }, PARTNER_OUT];
  expect(afterBoth([pair()], steps, both)).toEqual(Array(2).fill([[], []]));
});

it('⌘Z of Missing, with the partner Missing too, gives the newer grade the partner had', () => {
  const steps = [OUT, { does: 'elsewhere', sid: 's1', level: 4 }, PARTNER_OUT, { does: 'undo' }, PARTNER_OUT];
  const read = cid => [both(cid).map(scores => scores.sort()), pieceOf(cid, 'a0').groupGradeAside];
  expect(afterBoth([pair()], steps, read)).toEqual(Array(2).fill([[[2, 4], [2, 4]], undefined])); // prettier-ignore
});

it.each([
  [2, 'proficiency'],
  [4, 'proficiency'],
  [2, 'points'],
])('⌘Z leaves a partner’s own grade theirs, through Excused and back (%i together, %s)', (together, kind) => {
  const marks = [{ ...TWO, score: 3 }, { ...TWO, note: 'Mine.' }, TWO, TWO];
  const steps = [
    { does: 'key', key: '4' },
    { does: 'cell', sid: 's1', line: 'excused' },
    { does: 'undo' },
    { does: 'cell', sid: 's1', line: 'excused' },
  ];
  const read = cid => [
    getScores(cid).s1.map(({ score, note }) => [score, note]),
    pieceOf(cid, 'a0').gradedSeparately,
    getAssignmentStatus(cid, 's1', 'a0'),
  ];
  const kept = [[[2, 'Mine.'], [2, '']], ['s1'], null]; // prettier-ignore
  expect(afterBoth([work({ kind, together, isOwn: true, marks })], steps, read)).toEqual([kept, kept]);
});

it('⌘Z after the grade a student has, which only splits their partner off, leaves the mark before it', () => {
  const marks = [{ ...TWO, score: 1 }, TWO, TWO, TWO];
  const steps = [{ does: 'key', sid: 's3', key: '4' }, { does: 'key', key: '1' }, { does: 'undo' }];
  const read = cid => [getScores(cid).s3[0].score, pieceOf(cid, 'a0').gradedSeparately];
  const kept = [4, ['s1']];
  expect(afterBoth([work({ together: 2, isOwn: true, marks })], steps, read)).toEqual([kept, kept]);
});

it('⌘Z after a Redo that only splits the partner off leaves the mark before it', () => {
  inBoth(
    {
      gradingSystem: 'proficiency',
      pieces: [work({ together: 2, isOwn: true, marks: [{ ...TWO, score: 1 }, TWO, TWO, TWO] })],
    },
    (old, rebuilt) => {
      bothDo('key', { ...FIRST, sid: 's3', key: '4' }, old, rebuilt);
      bothDo('key', { ...FIRST, key: '1' }, old, rebuilt);
      undoLast(rebuilt);
      redoLast(rebuilt);
      undoLast(rebuilt);
      expect([getScores(rebuilt).s3[0].score, pieceOf(rebuilt, 'a0').gradedSeparately]).toEqual([4, ['s1']]);
    },
  );
});

it('⌘Z of a cleared group score gives a member who was scored alone the same row as today’s', () => {
  const alone = work({
    tagIds: [],
    together: 3,
    isOwn: true,
    marks: [TWO, ...Array(3).fill({ ...TWO, score: null })],
  });
  const steps = [{ does: 'elsewhere', sid: 's1', level: 2 }, { does: 'key', key: '0' }, { does: 'undo' }];
  const [then, now] = afterBoth([alone], steps, cid => saved(cid).scores);
  expect(now).toEqual(then);
  expect(now.map(rows => rows.length)).toEqual([1, 1, 1, 0]);
});

it('⌘Z puts back the day of a comment’s row, though its score was cleared before', () => {
  const said = work({ date: '', marks: [{ ...TWO, note: 'Say more.' }, TWO, TWO, TWO] });
  const steps = [{ does: 'key', key: 'Backspace' }, { does: 'cell', line: 'clear' }, { does: 'undo' }];
  const read = cid => getScores(cid).s0.map(({ tagId, date }) => [tagId, date]).sort(); // prettier-ignore
  const days = ['T1', 'T2'].map(row => [row, '2026-10-01']);
  expect(afterBoth([said], steps, read)).toEqual([days, days]);
});

it('Excused stands alone for one graded separately, with no S', () => {
  inBoth({ gradingSystem: 'proficiency', pieces: [pair(null, 'EXC')] }, (old, rebuilt) => {
    [old, rebuilt].forEach(cid => Grader.gradeSeparately(cid, 'a0', 's1'));
    expect(readCellShown(rebuilt, 's1', 'a0')).toMatchObject({ separate: true, text: 'EXC' });
    show('detailed');
    sameWords(rebuilt);
  });
});

it('a level typed in Competencies on work with no date keeps the day the score had', () => {
  const later = work({ date: '2026-11-05', marks: [{ ...TWO, score: 4 }, TWO, TWO, TWO] });
  const read = cid => [getScores(cid).s0[0].score, getScores(cid).s0[0].date, getOverallProficiency(cid, 's0')];
  const found = afterBoth([work({ date: '' }), later], [{ does: 'key', key: '1' }], read, { calcMethod: 'mostRecent' });
  expect(found).toEqual([
    [1, '2026-10-01', 4],
    [1, '2026-10-01', 4],
  ]);
});

it.each(['-0.001', '20.004'])('%s typed for work out of 10 is past the limit, however it rounds', text => {
  const outOf10 = work({ kind: 'points', maxPoints: 10 });
  const read = cid => getPointsScore(cid, 's0', 'a0');
  expect(afterBoth([outOf10], [{ does: 'type', digit: '2', text }], read)).toEqual([2, 2]);
});
