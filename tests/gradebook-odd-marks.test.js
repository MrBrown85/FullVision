/**
 * Entering marks: the rebuild's rules (features/gradebook/model/, data-api/) against today's page
 * (teacher/page-gradebook.ts), on classes and runs of a teacher's steps fast-check makes up. Typing a score, clearing
 * it, marking cells, rows and columns, and undoing must leave the same scores saved, and the grid saying the same. The
 * old page is worked by its own keys and menus. FC_RUNS sets how many. It goes when the old page does.
 */
import './setup.js';
import * as fc from 'fast-check';
import { expect, it, vi } from 'vitest';
import { click, fire, key, mount, unmount } from './helpers/gradebook-dom.js';
import { readColumns } from '../data-api/columns.ts';
import { readCellShown } from '../data-api/grades.ts';
import { hasScore, typeStatus } from '../data-api/typed.ts';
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
        // Marked Missing or Excused, one of a pair or group keeps no copy of its grade.
        if (['NS', 'EXC'].includes(status) && together > 1 && s < together) return [];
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
/** A status given in the Grader: today's has no Undo, so ⌘Z is held to what taking it off by hand does. */
function giveStatus(old, rebuilt, { sid, aid, line }) {
  const was = getAssignmentStatus(old, sid, aid);
  const now = was === CODES[line] ? null : CODES[line];
  Grader.setStatus(old, sid, aid, now);
  const [before, had] = [lastChange(rebuilt), saved(rebuilt)];
  typeStatus({ classId: rebuilt, studentId: sid, assessmentId: aid }, now && line);
  if (lastChange(rebuilt) !== before) {
    // At once, ⌘Z gives back exactly what was there, its day too, and Redo what it took back.
    const left = saved(rebuilt);
    undoLast(rebuilt);
    expect(saved(rebuilt), 'undo of a status').toEqual(had);
    redoLast(rebuilt);
    expect(saved(rebuilt), 'redo of a status').toEqual(left);
  }
  const change = lastChange(rebuilt);
  const back = () => Grader.setStatus(old, sid, aid, was);
  if (change !== before) oldUndos.push({ cid: old, statuses: [], still: () => canUndo(change), back });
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
  if (does === 'elsewhere') [old, rebuilt].forEach(cid => giveElsewhere(cid, where));
  if (does === 'status') giveStatus(old, rebuilt, where);
  onOldPage(does, where);
  const taken = does === 'undo' && undoLast(rebuilt);
  byNewRules(does, where, rebuilt);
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
  const says = e =>
    JSON.stringify(e && (isScoreEntered(pieceOf(cid, aid), e) || e.note) ? [e.score, e.mod || 0, e.note || ''] : null);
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
const same = fc.property(madeUp, made =>
  inBoth(made, (old, rebuilt) => {
    expect(saved(rebuilt)).toEqual(saved(old));
    const steps = made.steps.map(({ piece: p, ...each }) => ({ ...each, aid: 'a' + (p % made.pieces.length) }));
    for (const { does, student, again, ...more } of steps) {
      const where = { sid: STUDENTS[student], row: 0, ...more };
      if (leftOut(does, where, rebuilt)) continue;
      const was = JSON.stringify(saved(old));
      const shared = sharedIn(rebuilt);
      const at = { undos: oldUndos.length, change: lastChange(rebuilt) };
      const before = saved(rebuilt);
      if (does === 'undo' || does === 'row') leaveNewerRowsOut(oldUndos.at(-1));
      const isTaken = bothDo(does, where, old, rebuilt);
      expect(saved(rebuilt), does).toEqual(saved(old));
      const redone = isTaken && again && redoLast(rebuilt);
      if (redone) {
        // A column or a name marks only who is still blank, and a grade goes to all who share it by then: neither is as
        // before when partners had two grades.
        const { cell } = redone;
        if (cell && !isApart(shared, cell.assessmentId, cell.studentId)) expect(saved(rebuilt), 'redo').toEqual(before);
        undoLast(rebuilt);
        expect(saved(rebuilt), 'undo after redo').toEqual(saved(old));
      } else expect(saved(rebuilt), 'no redo').toEqual(saved(old));
      const isIdle = JSON.stringify(saved(old)) === was;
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

it(
  `leaves the same scores as today's page after ${RUNS} made-up runs of marking`,
  { timeout: 20000 + RUNS * 200 },
  async () => {
    await fc.assert(same, { numRuns: RUNS });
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
