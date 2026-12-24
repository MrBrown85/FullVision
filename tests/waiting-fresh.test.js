/**
 * What waits in a class is kept a student at a time (data-api/waiting.ts). After each thing that can change it, here or
 * on another device, every kept answer is the one the rules give when asked again from nothing.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { appScript } from './helpers/app-source.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { readAssessments } from '../data-api/assessments.ts';
import { setComment } from '../data-api/marks.ts';
import { readReturnState, readToReturn, returnGrades, takeBackGrades } from '../data-api/returns.ts';
import { readStudents } from '../data-api/students.ts';
import { typeRowLevel } from '../data-api/typed.ts';
import { undoLast } from '../data-api/undo.ts';
import { readCellWaiting, readWaiting } from '../data-api/waiting.ts';

const cid = 'sci8';
const wasDemo = window.isDemoMode;
let row, students, pieces, one, other, piece, elsewhere;

/** The rules, asked for every cell with nothing kept. */
function fromNothing() {
  const holds = GradeState.holds(getReturnSettings(cid));
  const questions = getQuestionsWaiting(cid);
  const works = aid => GraderWork.workOn(cid, getAssignedAssessments(cid).find(a => a.id === aid) ?? null);
  const cells = students.map(sid =>
    pieces.map(aid => {
      const sent = works(aid) ? getStudentSubmission(cid, sid, aid) : null;
      return [
        holds && GraderWork.draftsIn(cid, aid, [sid]).length > 0,
        !!sent && GraderWork.workStateOf(cid, aid, sid) === 'tograde',
        GraderWork.revisionStateOf(cid, sid, aid) === 'revising',
        questions.some(q => q.enrollment_id === sid && q.assessment_id === aid),
        sent ? (sent.files || []).length : null,
      ];
    }),
  );
  const counts = (GraderWork.workOnInClass(cid) ? pieces : []).map(aid => GraderWork.workCounts(cid, aid, students));
  const returns = pieces.map(aid => {
    const ids = holds ? GraderWork.draftsReturned(cid, aid, students) : [];
    if (!ids.length) return null;
    return [ids, GradeState.draftsSentence(cid, ids), QuizPiece.leftOut(cid, aid, students).trim()];
  });
  return {
    cells,
    returns,
    toGrade: counts.reduce((sum, c) => sum + c.tograde, 0),
    toGradeWho: [...new Set(counts.flatMap(c => c.ids.tograde))],
    toReturn: pieces.reduce((sum, aid) => sum + (holds ? GraderWork.draftsIn(cid, aid, students).length : 0), 0),
    questions: questions.length,
  };
}

function asKept() {
  const { toGrade, toReturn, questions } = readWaiting(cid, students, pieces);
  return {
    cells: students.map(sid =>
      pieces.map(aid => {
        const { draft, toGrade, revising, asked, cameIn } = readCellWaiting(cid, sid, aid);
        return [draft, toGrade, revising, asked !== null, cameIn ? cameIn.photos : null];
      }),
    ),
    returns: pieces.map(aid => {
      const found = readToReturn(cid, aid, students);
      return found && [found.students, found.who, found.leftOut];
    }),
    toGrade: toGrade?.total ?? 0,
    toGradeWho: toGrade?.students ?? [],
    toReturn: toReturn?.total ?? 0,
    questions: questions?.total ?? 0,
  };
}

const cellOf = (studentId, assessmentId) => ({ classId: cid, studentId, assessmentId });
/** What another device wrote, as this one hears of it: the stored copy changes, and the class is read again. */
function onAnotherDevice(key, change) {
  const kept = JSON.parse(localStorage.getItem(key + cid));
  change(kept);
  localStorage.setItem(key + cid, JSON.stringify(kept));
  _invalidateAndRerender();
}
const isFree = (sid, aid) =>
  !isScoreLocked(cid, sid, aid) && !hasScoreOrFeedback(cid, sid, aid) && !getStudentSubmission(cid, sid, aid);

beforeAll(() => {
  runInThisContext(appScript('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
  window.isDemoMode = () => true;
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
  saveCourseConfig(cid, { ...getCourseConfig(cid), student_page_enabled: true, return_grades: 'on_return' });
  setCourseSendWork(cid, { send_work: true });
  setCourseFeedbackOptions(cid, { reflect_on_feedback: true }, crypto.randomUUID());
  students = readStudents(cid, 'lastName').map(s => s.id);
  pieces = readAssessments(cid).map(a => a.id);
  const free = readAssessments(cid)
    .filter(
      a =>
        a.scoring === 'levels' &&
        !a.together &&
        GraderWork.workOn(
          cid,
          getAssessments(cid).find(x => x.id === a.id),
        ),
    )
    .map(a => ({ aid: a.id, sids: students.filter(sid => isFree(sid, a.id)) }))
    .sort((x, y) => y.sids.length - x.sids.length)[0];
  piece = free.aid;
  row = readAssessments(cid).find(a => a.id === piece).rows[0].id;
  [one, elsewhere] = free.sids;
  other = cellOf(
    students.find(sid => sid !== one && sid !== elsewhere && !isScoreLocked(cid, sid, piece)),
    piece,
  );
});
afterAll(() => (window.isDemoMode = wasDemo));

let level = 1;
const step = async (name, change) => {
  asKept(); // every answer kept as it was
  await change();
  // The next look comes with someone else's mark, which names them alone: the change itself may have told nobody.
  typeRowLevel(other, row, (level = level === 1 ? 2 : 1));
  const now = fromNothing();
  expect(asKept(), name).toEqual(now);
  return now;
};
const look = (now, sid) => now.cells[students.indexOf(sid)][pieces.indexOf(piece)];

it('answers as the rules do after each change, here and on another device', async () => {
  expect(asKept()).toEqual(fromNothing());
  const said = {};
  const run = async (name, change, sid = one) => (said[name] = look(await step(name, change), sid));
  await run('handed in', () => markStudentWorkOnPaper(cid, piece, [one]));
  await run('marked', () => typeRowLevel(cellOf(one, piece), row, 3));
  await run('mark undone', () => [undoLast(cid), undoLast(cid)]); // the other student's, then this one's
  await run('commented', () => setComment(cellOf(one, piece), 'Good start'));
  await run('marked again', () => typeRowLevel(cellOf(one, piece), row, 2));
  await run('returned', () => returnGrades(cid, piece, [one]));
  await run('asked', () => {
    const sent = sendStudentReflection(cid, one, piece, { makes_sense: 'not_sure', question: 'Why?' }, one);
    expect(sent.ok).toBe(true);
  });
  await run('answered', () =>
    answerReflection(cid, getQuestionsWaiting(cid, one)[0].id, 'Because.', crypto.randomUUID()),
  );
  let made;
  await run('revision started', async () => {
    const ask = { what_to_fix: 'One more source.', revise_by: null, criterion_ids: [], keep_grade: true };
    made = await returnForRevision(cid, one, piece, ask, crypto.randomUUID());
    expect(made.result).toBe('made');
  });
  await run('revision called off', () => cancelRevision(cid, made.request.id, crypto.randomUUID()));
  await run('taken back', () => takeBackGrades(cid, piece, [one]));
  expect(said).toEqual({
    'handed in': [false, true, false, false, 0],
    marked: [true, false, false, false, 0],
    'mark undone': [false, true, false, false, 0],
    commented: [true, false, false, false, 0],
    'marked again': [true, false, false, false, 0],
    returned: [false, false, false, false, 0],
    asked: [false, false, false, true, 0],
    answered: [false, false, false, false, 0],
    'revision started': [false, false, true, false, 0],
    'revision called off': [false, false, false, false, 0],
    'taken back': [true, false, false, false, 0],
  });

  const theirs = {};
  const there = async (name, change) => (theirs[name] = look(await step(name, change), elsewhere));
  const rows = change => {
    const all = structuredClone(getGradeReturns(cid));
    all[piece] = { ...all[piece], [elsewhere]: change };
    _persistLoadedField(cid, 'gradeReturns', all);
    _invalidateAndRerender();
  };
  const at = '2026-12-22T17:00:00Z';
  await there('handed in', () =>
    onAnotherDevice('gb-student-work-', kept => {
      const { id, ...work } = kept.submissions.find(s => s.enrollment_id === one && s.assessment_id === piece);
      kept.submissions.push({ ...work, id: 'theirs', enrollment_id: elsewhere });
    }),
  );
  await there('marked', () => {
    const all = structuredClone(getScores(cid));
    all[elsewhere] = [
      ...(all[elsewhere] || []),
      { id: 'theirs', assessmentId: piece, tagId: row, score: 3, date: '2026-12-01' },
    ];
    _persistLoadedField(cid, 'scores', all);
    rows({ is_draft: true });
  });
  await there('returned', () => rows({ is_draft: false, returned_at: at }));
  await there('asked', () =>
    onAnotherDevice('gb-student-feedback-', kept => {
      const asked = {
        id: 'q',
        assessment_id: piece,
        enrollment_id: elsewhere,
        sent_at: at,
        makes_sense: 'not_sure',
        question: 'Why?',
      };
      kept.reflections[piece] = { ...kept.reflections[piece], [elsewhere]: asked };
    }),
  );
  await there('taken back', () => rows({ is_draft: false, taken_back_at: at, returned_at: null }));
  await there('revision started', () =>
    onAnotherDevice('gb-student-feedback-', kept => {
      const mine = kept.revisions[made.request.id];
      kept.revisions.theirs = { ...mine, id: 'theirs', enrollment_id: elsewhere, cancelled_at: null, created_at: at };
    }),
  );
  expect(theirs).toEqual({
    'handed in': [false, true, false, false, 0],
    marked: [true, false, false, false, 0],
    returned: [false, false, false, false, 0],
    asked: [false, false, false, true, 0],
    'taken back': [true, false, false, true, 0],
    'revision started': [false, false, true, true, 0],
  });

  await step('Send Work turned off', () => setCourseSendWork(cid, { send_work: false }));
  await there('a draft again', () => rows({ is_draft: true }));
  await there('grades no longer held', () => {
    saveCourseConfig(cid, { ...getCourseConfig(cid), return_grades: 'on_save' });
    rows({ is_draft: true }); // left from before
  });
  expect([theirs['a draft again'][0], theirs['grades no longer held'][0]]).toEqual([true, false]);
});

it('says a grade returned in the evening went back that day, not the next one', () => {
  saveCourseConfig(cid, { ...getCourseConfig(cid), return_grades: 'on_return' });
  const all = structuredClone(getGradeReturns(cid));
  all[piece] = { ...all[piece], [elsewhere]: { is_draft: false, returned_at: '2026-11-03T04:30:00Z' } }; // 8:30 pm in BC
  _persistLoadedField(cid, 'gradeReturns', all);
  _invalidateAndRerender();
  expect(readReturnState(cid, elsewhere, piece)).toMatchObject({ stands: 'returned', day: 'Nov 2' });
});

it('gives an evening’s work and an evening’s question the class’s own day, not the next one', () => {
  const evening = '2026-11-03T04:30:00Z'; // 8:30 pm on November 2 in BC
  setCourseSendWork(cid, { send_work: true });
  let sent;
  onAnotherDevice('gb-student-work-', kept => {
    sent = kept.submissions.find(s => s.state === 'sent' && !s.on_paper && pieces.includes(s.assessment_id));
    sent.sent_at = evening;
  });
  const { enrollment_id: sid, assessment_id: aid } = sent;
  onAnotherDevice('gb-student-feedback-', kept => {
    const asked = { id: 'late', assessment_id: aid, enrollment_id: sid, sent_at: evening };
    kept.reflections[aid] = {
      ...kept.reflections[aid],
      [sid]: { ...asked, makes_sense: 'not_sure', question: 'Why?' },
    };
  });
  const { cameIn, asked } = readCellWaiting(cid, sid, aid);
  expect([cameIn.day, asked]).toEqual(['Nov 2', 'Nov 2']);
});
