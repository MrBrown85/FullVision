/**
 * A grade: every figure and word a student's own page draws of what they were given (layer/student-page/) is what
 * layer/grades/ makes of their teacher's class: each piece with its points, Factor, % and bar, each competency with its
 * steps, the overall, the letter and %, each category and the month's change. The classes are made up, each with one odd thing
 * a real class can have. FC_RUNS sets how many, FC_SEED which.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { givenOn } from '../layer/grades/cell.ts';
import { gradesOf } from '../layer/grades/for-class.ts';
import { levelsByWork, monthChange } from '../layer/grades/over-time.ts';
import { gradeOn, groupShown, overallForStudents } from '../layer/grades/overall.ts';
import { forStudents, levelText, stepName } from '../layer/grades/words.ts';
import { pageReply } from '../layer/student-page/page.ts';
import { gradesOnPage } from '../layer/student-page/student-grades.ts';
import { CID, dice, oddClass, STUDENTS, TODAY } from './helpers/odd-graded-class.js';
import { pageResults } from '../supabase/functions/student-submit/results.ts';
import { packedMath } from './helpers/student-math.js';
import { apart, ODD, openOdd } from './helpers/one-grade.js';
import { heldOf, openClass } from './helpers/student-beside-teacher.js';

const KINDS = kinds();
const RUNS = Number(process.env.FC_RUNS || 6 * Object.keys(KINDS).length);
const SEED = Number(process.env.FC_SEED || 20261230);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00-08:00`));
});
afterEach(() => vi.useRealTimers());

/* ── The classes ── */

function kinds() {
  const gone = (thing, percent) => ({
    held(d, held) {
      for (const each of held.things)
        if (each.thing === thing && d.chance(percent)) each.goneAt = '2026-12-01T10:00:00.000Z';
    },
  });
  /** Saved since with other marks, not given back yet. */
  const drafts = {
    odd(d, odd) {
      const other = oddClass(d, 5);
      for (const [key, mark] of Object.entries(odd.marks)) {
        const status = mark.parts['status/'];
        const now = other.marks[key]?.parts ?? {};
        mark.parts = Object.fromEntries(Object.entries(now).filter(([part]) => part !== 'status/'));
        if (status) mark.parts['status/'] = status;
      }
    },
  };
  return {
    ...ODD,
    // A zone no one can read stops the teacher's app itself: the page's own answer to one is held below.
    zone: {
      held(d, held) {
        const own = held.things.find(({ thing }) => thing === 'class').fields;
        own.timeZone = d.of(['America/Toronto', 'UTC', 'Asia/Tokyo', '']);
      },
    },
    ...{ drafts, compGone: gone('competency', 40), rubricGone: gone('rubric', 50), folderGoneAt: gone('folder', 60) },
    ...{ categoryGoneAt: gone('category', 40), courseGoneAt: gone('course', 60) },
    copiedAndFactored: {
      held(d, held) {
        ODD.copiedRows.held(d, held);
        ODD.factored.held(d, held);
      },
    },
  };
}

/** Where the page isn't sent enough to agree, and what it lacks. Each comes off when the page is sent it. */
const NOT_TOLD = {
  firstDay: 'the day a mark on undated work was first given',
  ownTotalUnderMissing: 'a total of their own on work since marked Missing',
  noCourse: 'that a competency is in no course (G49)',
  courseGone: 'the same, its course gone (G49)',
  courseGoneAt: 'the same, its course deleted (G49)',
  lineLeft: 'one level for the whole of the work, with a comment left on a competency (G48)',
  emptyRubric: 'the levels on work whose rubric has no rows',
};
const TOLD = Object.keys(KINDS).filter(kind => !NOT_TOLD[kind]);

/* ── The two sides ── */

const CODES = { Emerging: 'EMG', Developing: 'DEV', Proficient: 'PRF', Extending: 'EXT' };
const LEVELS = Object.keys(CODES);
const levelNamed = word => LEVELS.indexOf(word) + 1;
/** "Proficient −" is a third of a level under 3. */
function stepSaid(value) {
  const [level, sign] = stepName(value).split(' ');
  return {
    level: levelNamed(level),
    value: levelNamed(level) + ({ '+': 1 / 3, '−': -1 / 3 }[sign] ?? 0),
    code: CODES[level],
  };
}
/** The whole level a figure rounds to, by the one decimal it prints with. Under a half: none, and its word is Emerging. */
const wholeOf = value => Math.min(4, Math.round(Math.round(value * 10 + 1e-9) / 10));
const written = number => String(Math.round(number * 100) / 100);
const whole = percent => `${Math.round(Number(percent.toPrecision(12)))}%`;

function pieceSaid(grades, student, piece, { students_see_factored: isFactored }) {
  const cell = givenOn(grades, student, piece);
  const none = { kind: 'none', text: '' };
  if (grades.mark(student, piece).status === 'missing') return none;
  if (cell.kind === 'complete' || cell.kind === 'incomplete')
    return { kind: 'complete', text: cell.kind === 'complete' ? 'Complete' : 'Incomplete' };
  if (cell.kind === 'level')
    return {
      kind: 'level',
      text: forStudents.mark(grades.of, cell.value, cell.percent),
      level: wholeOf(cell.value),
    };
  if (cell.kind !== 'points') return none;
  const total = (cell.outOf ?? piece.outOf) || 100;
  const times = isFactored ? piece.factor : 1;
  const [points, outOf] = [written(cell.points * times), written(total * times)];
  return {
    ...{ kind: 'points', text: `${points} / ${outOf}`, level: cell.level, points, outOf },
    ...(times !== 1 && { factor: times }),
    percent: whole((cell.points / total) * 100),
    bar: Math.min(100, (cell.points / total) * 100),
  };
}

function competencySaid(grades, student, id) {
  const { of } = grades;
  const isLetter = of.style === 'letter';
  const value = grades.competency(student, id);
  const word = LEVELS[Math.max(1, wholeOf(value)) - 1];
  const on = levelsByWork(grades, student, id).map(({ work, value: each }) => {
    const step = stepSaid(each);
    return isLetter
      ? { work, value: each, level: step.level, text: levelText(of, each), code: '' }
      : { work, ...step, text: stepName(each) };
  });
  if (!(value > 0)) return { id, value: 0, level: 0, text: '', code: '', step: 0, on };
  const said = isLetter ? { text: levelText(of, value), code: '' } : { text: word, code: CODES[word] };
  return { id, value, level: wholeOf(value), ...said, step: levelNamed(word), on };
}

/** What of a class one-grade.js takes out before the two are compared, as the page isn't sent it. */
function leftOut(run) {
  const { marks, settings } = oddClass(dice(SEED + run), 5);
  const all = Object.values(marks);
  const isOwn = ({ parts }) => parts['status/']?.put === 'missing' && parts['score/']?.put.outOf;
  return [
    all.filter(isOwn).length,
    all.filter(({ firstDay }) => firstDay).length,
    settings.competencies.filter(({ course }) => !course).length,
  ];
}

/** Of work whose day has come, as their page lists it. */
function teacherSays(parts, student, reply) {
  const all = gradesOf(parts, CID, { which: 'returned', until: null });
  const grades = all.as({}, { work: all.of.work.filter(({ date }) => date <= all.of.today) });
  const { of } = grades;
  const { letter, percent } = grades.course(student);
  const month = monthChange(grades, student);
  const hasLetter = of.style !== 'proficiency';
  const categories = (hasLetter ? of.categories : []).flatMap(({ id, counting }) => {
    const grade = gradeOn(
      grades,
      student,
      grades.work.filter(({ category }) => category === id),
      counting,
    );
    if (grade.percent === null) return [];
    const shown = grades.shown(grade.percent);
    return [{ id, text: `${grades.letter(shown)} ${shown}%`, level: groupShown(grades, grade).level }];
  });
  const overall = overallForStudents(grades, student);
  const isWorded = of.style !== 'letter' && grades.overall(student) > 0;
  return {
    today: of.today,
    work: Object.fromEntries(
      reply.assessments.flatMap(sent => {
        const piece = of.work.find(({ id }) => id === sent.id);
        return piece ? [[sent.id, pieceSaid(grades, student, piece, sent)]] : [];
      }),
    ),
    learning: {
      mode: of.style,
      overall: {
        ...overall,
        word: isWorded ? overall.text.split(' · ')[0] : '',
        letter: hasLetter && percent !== null ? { grade: letter, pct: `${percent}%` } : null,
      },
      trend: month && month.dir ? { dir: month.dir, from: month.from } : null,
      categories,
      competencies: Object.fromEntries(of.competencies.map(({ id }) => [id, competencySaid(grades, student, id)])),
      steps: LEVELS.map((name, at) => ({ level: at + 1, name, code: CODES[name] })),
    },
  };
}

function pageSays(reply) {
  const { today, result, learning } = gradesOnPage(reply);
  return {
    today,
    work: Object.fromEntries(reply.assessments.map(({ id }) => [id, result(id)])),
    learning: learning && {
      ...learning,
      competencies: Object.fromEntries(learning.competencies.map(each => [each.id, each])),
    },
  };
}

/** Each figure to 9 places: the two add the same numbers, not always in the same order. */
function near(said) {
  if (typeof said === 'number') return Number(said.toFixed(9));
  if (Array.isArray(said)) return said.map(near);
  if (!said || typeof said !== 'object') return said;
  return Object.fromEntries(
    Object.entries(said)
      .sort()
      .map(([name, each]) => [name, near(each)]),
  );
}
/** How many figures and words are in it. */
const counted = said =>
  said && typeof said === 'object' ? Object.values(said).reduce((all, each) => all + counted(each), 0) : 1;

async function classOf(kind, run) {
  const { parts } = await openOdd(dice(SEED + run), KINDS[kind]);
  return STUDENTS.map(student => ({ student, parts, reply: pageReply(parts, { classId: CID, student }) }));
}

describe('a student has the grades their teacher has', () => {
  it('whatever a class has been given', async () => {
    let compared = 0;
    const out = [0, 0, 0];
    for (let run = 0; run < RUNS; run++) {
      leftOut(run).forEach((count, at) => (out[at] += count));
      const kind = TOLD[run % TOLD.length];
      for (const { student, parts, reply } of await classOf(kind, run)) {
        const teacher = near(teacherSays(parts, student, reply));
        expect(apart(teacher, near(pageSays(reply))), `${kind}, run ${run}, ${student}`).toEqual([]);
        compared += counted(teacher);
      }
    }
    if (process.env.FC_RUNS)
      process.stderr.write(
        `Grades compared: ${compared}, in ${RUNS} made-up classes of ${TOLD.length} kinds. Changed: 0. ` +
          `Left out: ${out[0]} totals of their own under Missing, ${out[1]} marks' first days, ` +
          `${out[2]} competencies in no course.\n`,
      );
  });

  it('with My Learning off there is none, and each piece reads the same', async () => {
    for (const { reply } of await classOf('plain', 1)) {
      const { learning, ...rest } = reply;
      const off = gradesOnPage({ ...rest, show_my_learning: false });
      expect(learning).toBeTruthy();
      expect(off.learning).toBeNull();
      expect(pageSays({ ...rest, show_my_learning: false }).work).toEqual(pageSays(reply).work);
      // Sent by mistake, it is still off.
      expect(gradesOnPage({ ...reply, show_my_learning: false }).learning).toBeNull();
    }
  });

  it.each(Object.entries(NOT_TOLD))('%s: the two still differ, for want of %s', async kind => {
    let differ = 0;
    for (let run = 0; run < 40 && !differ; run++)
      for (const { student, parts, reply } of await classOf(kind, run))
        differ += apart(near(teacherSays(parts, student, reply)), near(pageSays(reply))).length;
    expect(differ, 'They agree now: take it out of NOT_TOLD').toBeGreaterThan(0);
  });
});

/* Worked by hand. 2 am UTC on November 16 is still November 15 in Vancouver, 30 days before December 15 (TODAY). So a
   level set then was already theirs a month ago, though the work of November 1 says Developing, and nothing has changed
   since. One set at noon on November 16 is a change. */
it('a level set by hand in the evening is from that evening, where the class is', async () => {
  const odd = oddClass(dice(3), 5);
  Object.assign(odd.settings, { style: 'proficiency', coursesEqual: false, categories: [] });
  odd.settings.competencies = [{ id: 't0', folder: null, course: 'c1' }];
  const piece = { id: 'a0', made: 1, date: '2026-11-01', isDraft: false, scoring: 'levels', outOf: null, dropped: 0 };
  odd.pieces = [{ ...piece, factor: 1, category: null, competencies: ['t0'], rubric: null }];
  const given = [{ part: 'level', competency: 't0', put: { level: 2, sign: 0 } }];
  Object.assign(odd, { marks: { 's1/a0': { parts: {}, returned: { given } } }, set: {} });
  const trendWithSet = async at => {
    odd.set = at ? { 's1/t0': { level: 4, day: at.slice(0, 10) } } : {};
    const held = heldOf(CID, ['s1'], odd);
    if (at) held.things.find(({ thing }) => thing === 'progress').fields.level.at = at;
    const { overall, trend } = gradesOnPage(
      pageReply(await openClass(CID, held), { classId: CID, student: 's1' }),
    ).learning;
    return [overall.text, trend];
  };
  expect(await trendWithSet(null)).toEqual(['Developing', null]);
  expect(await trendWithSet('2026-11-16T02:00:00.000Z')).toEqual(['Extending', null]);
  expect(await trendWithSet('2026-11-16T20:00:00.000Z')).toEqual(['Extending', { dir: 1, from: 'Developing' }]);
});

/* Worked by hand. On this scale Extending counts as 100% and Developing as 63%: two rows alike are (100 + 63) ÷ 2, 81.5, so
   82%. Both at Developing are 63%. */
it('a piece reads the same way given another grade: a first version’s, or the one from before; one not back, or Missing, has none', async () => {
  const odd = oddClass(dice(3), 5);
  Object.assign(odd.settings, { style: 'letter', categories: [] });
  odd.scale.percents = { 4: 100, '4-': 92, '3+': 86, 3: 80, '3-': 73, '2+': 67, 2: 63, '2-': 55, '1+': 50, 1: 45 };
  const rows = ['r1', 'r2'].map(key => ({ key, weight: 1, points: [1, 2, 3, 4], competencies: [] }));
  const piece = { id: 'a0', made: 1, date: '2026-12-01', isDraft: false, scoring: 'levels', outOf: null, dropped: 0 };
  odd.pieces = [{ ...piece, factor: 1, category: null, competencies: [], rubric: { rows, competencies: [] } }];
  const at = (criterion, level) => ({ part: 'level', criterion, put: { level, sign: 0 } });
  Object.assign(odd, { marks: { 's1/a0': { parts: {}, returned: { given: [at('r1', 2), at('r2', 2)] } } }, set: {} });
  const reply = pageReply(await openClass(CID, heldOf(CID, ['s1'], odd)), { classId: CID, student: 's1' });
  const page = gradesOnPage(reply);
  const first = { v: 1, value: null, criteria: { r1: { value: 4, modifier: 0 }, r2: { value: 2, modifier: 0 } } };
  expect(page.result('a0').text).toBe('63%');
  expect(page.result('a0', first).text).toBe('82%');
  expect(page.result('a0').text).toBe('63%');

  const [sent] = reply.assessments;
  const early = gradesOnPage({ ...reply, assessments: [{ ...sent, returned_at: null }] });
  expect(sent.grade).toBeTruthy();
  expect([early.result('a0').kind, early.learning.overall.text]).toEqual(['none', '']);
  // A level nobody priced is worth itself.
  const unpriced = Object.fromEntries([1, 2, 3, 4].map(level => [`level_${level}_value`, null]));
  const [rubric] = reply.rubrics;
  const bare = { ...rubric, criteria: rubric.criteria.map(row => ({ ...row, ...unpriced })) };
  expect(gradesOnPage({ ...reply, rubrics: [bare] }).result('a0', first).text).toBe('82%');
  // A grade sent under Missing by mistake is never shown, nor one from before. Excused keeps its own (Dec 16).
  const marked = status => gradesOnPage({ ...reply, assessments: [{ ...sent, status }] });
  expect([marked('NS').result('a0').kind, marked('NS').result('a0', first).kind]).toEqual(['none', 'none']);
  expect([marked('EXC').result('a0').text, marked('LATE').result('a0').text]).toEqual(['63%', '63%']);
});

it('a day or a time zone that can’t be read leaves the page its grades', async () => {
  const reply = pageReply((await openOdd(dice(9))).parts, { classId: CID, student: 's1' });
  const [{ id }] = reply.learning.subjects[0].sections;
  const course = { ...reply.learning.course, timezone: 'Nowhere/None' };
  const learning = { ...reply.learning, course, section_overrides: { [id]: { level: 3, date: 'soon' } } };
  const page = gradesOnPage({ ...reply, learning });
  expect(page.today).toBe(TODAY);
  expect(page.learning.competencies.find(each => each.id === id)).toMatchObject({ value: 3, level: 3 });
  expect(page.result(reply.assessments[0].id)).toEqual(gradesOnPage(reply).result(reply.assessments[0].id));
});

it('a fault in My Learning leaves each piece of work its grade', async () => {
  const reply = pageReply((await openOdd(dice(9))).parts, { classId: CID, student: 's1' });
  const [{ id }] = reply.learning.subjects[0].sections;
  const broken = {
    level: 3,
    get date() {
      throw new Error('broken');
    },
  };
  const learning = { ...reply.learning, section_overrides: { [id]: broken } };
  const { StudentData, StudentView } = await packedMath({ now: `${TODAY}T12:00:00-08:00` });
  const page = StudentData.fromServer(reply);
  StudentData.use(page);
  const [whole, hurt] = [reply, { ...reply, learning }].map(each => StudentView.fromPage(each, page, null, null, null));
  expect(whole.learning).toBeTruthy();
  expect(hurt.learning ?? null).toBeNull();
  expect(hurt.work.map(({ result }) => result)).toEqual(whole.work.map(({ result }) => result));
});

/** What a student's phone is sent of a class of one, its work all given back. */
async function phoneOf(pieces, given) {
  const odd = oddClass(dice(3), 5);
  Object.assign(odd.settings, { style: 'both', coursesEqual: false, categories: [], method: 'average' });
  odd.settings.competencies = ['t0', 't1'].map(id => ({ id, folder: null, course: 'c1' }));
  const usual = { made: 1, date: '2026-12-01', isDraft: false, scoring: 'levels', outOf: null, dropped: 0, factor: 1 };
  odd.pieces = pieces.map(piece => ({ ...usual, category: null, competencies: [], rubric: null, ...piece }));
  const marks = Object.entries(given).map(([id, parts]) => [`s1/${id}`, { parts: {}, returned: { given: parts } }]);
  Object.assign(odd, { marks: Object.fromEntries(marks), set: {} });
  const reply = pageReply(await openClass(CID, heldOf(CID, ['s1'], odd)), { classId: CID, student: 's1' });
  return pageResults(await packedMath({ now: `${TODAY}T12:00:00-08:00` }), reply);
}

// The Gradebook heads the column "/ 100", and the teacher's own page for the student says 51 / 100 and 51%, with no colour.
it('points work with no total is out of 100 to the student too, and counts in nothing', async () => {
  const score = [{ part: 'score', put: { points: 51, outOf: null } }];
  const { pieces, learning } = await phoneOf([{ id: 'a0', scoring: 'points' }], { a0: score });
  expect(pieces.a0.result).toMatchObject({ text: '51 / 100', percent: '51%', bar: 51, level: 0 });
  expect(learning.overall.text).toBe('');
});

// features/student/model/strongest.ts, the teacher's: "A tie goes to the one with more scores, then the first in the class's order."
it('of two competencies as strong as each other, the student is told the one their teacher is', async () => {
  const on = (...ids) => ids.map(competency => ({ part: 'level', competency, put: { level: 3, sign: 0 } }));
  const work = [
    { id: 'a0', competencies: ['t0', 't1'] },
    { id: 'a1', competencies: ['t1'], made: 2 },
  ];
  const strongest = async given => (await phoneOf(work, given)).learning.strongest.id;
  expect(await strongest({ a0: on('t0', 't1'), a1: on('t1') })).toBe('t1');
  expect(await strongest({ a0: on('t0', 't1') })).toBe('t0');
});
