/**
 * One made-up class, with everything in it given back, read both ways: what the teacher's screens show now
 * (layer/grades/, every mark, up to today) and what student-submit answers that student. Each entry of ODD adds one thing a
 * real class can have to the plain class, so a difference has a name.
 */
import { givenOn } from '../../layer/grades/cell.ts';
import { gradesOf } from '../../layer/grades/for-class.ts';
import { NOW } from '../../layer/grades/grades.ts';
import { levelsByWork, monthChange } from '../../layer/grades/over-time.ts';
import { gradeOn, groupShown, overallForStudents } from '../../layer/grades/overall.ts';
import { levelRead } from '../../layer/grades/scale.ts';
import { classWord, forStudents, levelText, pointsText, stepName } from '../../layer/grades/words.ts';
import { CID, oddClass, STUDENTS, TODAY } from './odd-graded-class.js';
import { heldOf, openClass } from './student-beside-teacher.js';

const PAST = ['2026-10-01', '2026-10-15', '2026-11-27', '2026-11-28', '2026-11-30', '2026-12-10', '2026-12-15'];

/** The class as odd-graded-class.js makes it, all of it returned. */
export function plain(d) {
  const odd = oddClass(d, 5);
  for (const piece of odd.pieces) if (piece.date > TODAY) piece.date = d.of(PAST);
  for (const mark of Object.values(odd.marks)) giveBack(mark);
  return odd;
}
const giveBack = mark => {
  mark.returned = { given: Object.values(mark.parts).filter(({ part }) => part !== 'status' && part !== 'reading') };
};
const fields = (held, thing) => held.things.filter(each => each.thing === thing).map(each => each.fields);
const own = held => fields(held, 'class')[0];

/** `odd` changes the class as told, `held` the class as the server holds it. */
export const ODD = {
  plain: {},
  firstDay: {
    odd(d, odd) {
      for (const piece of odd.pieces) if (d.chance(60)) piece.date = '';
      for (const [key, mark] of Object.entries(odd.marks))
        if (!odd.pieces.find(({ id }) => id === key.split('/')[1]).date) mark.firstDay = d.of(PAST);
    },
  },
  ownTotalUnderMissing: {
    odd(d, odd) {
      for (const [key, mark] of Object.entries(odd.marks)) {
        const piece = odd.pieces.find(({ id }) => id === key.split('/')[1]);
        const score = mark.parts['score/'];
        if (piece.scoring !== 'points' || !score || !d.chance(50)) continue;
        score.put = { points: score.put.points, outOf: d.of([5, 12, 30]) };
        mark.parts['status/'] = { part: 'status', put: 'missing' };
        giveBack(mark);
      }
    },
  },
  future: {
    odd(d, odd) {
      for (const piece of odd.pieces) if (d.chance(40)) piece.date = '2027-01-10';
    },
  },
  leftOut: {
    held(d, held) {
      for (const work of fields(held, 'assessment')) if (d.chance(50)) work.leftOut = ['s1'];
    },
  },
  noCourse: {
    held(d, held) {
      own(held).coursesEqual = true;
      for (const each of fields(held, 'competency')) each.course = d.of(['c1', 'c2', null, null]);
    },
  },
  courseGone: {
    held(d, held) {
      own(held).coursesEqual = true;
      for (const each of fields(held, 'competency')) each.course = d.of(['c1', 'c2', 'c9']);
    },
  },
  folderGone: {
    held(d, held) {
      own(held).foldersAsOne = true;
      for (const each of fields(held, 'competency')) each.folder = d.of(['f1', 'f9', 'f9']);
    },
  },
  emptyRubric: {
    held(d, held) {
      for (const { thing, id, fields: each } of [...held.things]) {
        if (thing !== 'assessment' || each.scoring !== 'levels' || each.rubric || !d.chance(60)) continue;
        each.rubric = `empty-${id}`;
        held.things.push({
          ...{ thing: 'rubric', id: each.rubric },
          fields: { name: 'Empty', style: 'standard', competencies: [], position: 0 },
        });
      }
    },
  },
  categoryGone: {
    held(d, held) {
      for (const work of fields(held, 'assessment')) if (d.chance(40)) work.category = 'k9';
    },
  },
  noDecay: {
    held(d, held) {
      Object.assign(own(held), { method: 'decayingAvg', decay: d.of([null, 0, 1]) });
    },
  },
  year: {
    held(d, held) {
      Object.assign(own(held), {
        roundPercent: null,
        grade: d.of(['11', '10-12', '9/10', 'Grade 12', 'K', '', '8', '012']),
      });
    },
  },
  terms: {
    held(d, held) {
      const term = (number, starts, ends) => ({ number, name: `Report ${number}`, starts, ends });
      own(held).terms = d.of([
        null,
        [],
        [term(1, '2026-09-02', TODAY)],
        [term(1, '2026-09-02', '2026-12-14')],
        [term(1, '2026-09-02', '')],
        [term(2, '2026-11-30', '2027-01-29'), term(1, '2026-09-02', '2026-11-27')],
        [term(1, '2026-09-02', '2026-11-27'), term(2, '', '')],
      ]);
    },
  },
  typeWeights: {
    held(d, held) {
      own(held).typeWeights = d.of([
        null,
        {},
        { summative: 0, formative: 1 },
        { summative: 0.7 },
        { formative: 0.5 },
        { summative: 70, formative: 30 },
      ]);
    },
  },
  made: {
    held(d, held) {
      for (const each of held.things) if (each.thing === 'assessment') each.madeAt = '2026-10-01T10:00:00.000Z';
      for (const work of fields(held, 'assessment')) if (work.assigned && d.chance(80)) work.assigned = '2026-10-15';
    },
  },
  scale: {
    held(d, held) {
      own(held).scale = d.of([null, {}, { boundaries: [{ min: 86, proficiency: 4 }] }, { percents: { 3: 80 } }]);
    },
  },
  allDropped: {
    odd(d, odd) {
      for (const piece of odd.pieces)
        if (piece.scoring === 'points' && d.chance(70)) piece.dropped = d.of([piece.outOf, piece.outOf + 1, 1.5]);
    },
  },
  factor: {
    held(d, held) {
      for (const work of fields(held, 'assessment')) if (d.chance(60)) work.factor = d.of([0, -1, 0.25, 1.15, 10]);
    },
  },
  switched: {
    // Marked one way, then scored another way: what was given before stays under it.
    held(d, held) {
      for (const work of fields(held, 'assessment')) {
        if (work.scoring === 'reading' || work.rubric || !d.chance(60)) continue;
        work.scoring = d.of(['levels', 'points', 'complete']);
        work.outOf = work.scoring === 'points' ? d.of([10, 20, null]) : null;
      }
    },
  },
  both: {
    odd(d, odd) {
      for (const [key, mark] of Object.entries(odd.marks)) {
        if (odd.pieces.find(({ id }) => id === key.split('/')[1]).scoring === 'reading') continue;
        if (d.chance(40))
          mark.parts['score/'] ??= {
            part: 'score',
            put: d.of([{ points: 3, outOf: null }, { points: 3, outOf: 5 }, { complete: true }, { complete: false }]),
          };
        if (d.chance(40)) mark.parts['level/'] ??= { part: 'level', put: { level: 2, sign: 1 } };
        giveBack(mark);
      }
    },
  },
  setLevels: {
    held(d, held) {
      for (const each of held.things)
        if (each.thing === 'progress')
          each.fields.level = {
            ...each.fields.level,
            level: d.of([1, 4, 2.5, 3.33]),
            at: d.of([null, '2026-12-16T07:30:00.000Z', '2026-10-20']),
          };
    },
  },
  zone: {
    held(d, held) {
      own(held).timeZone = d.of(['America/Toronto', 'UTC', 'Asia/Tokyo', '', 'Nowhere/None']);
    },
  },
  // Terms as the database allows them: numbered once each, a start and an end.
  termsOrdered: {
    held(d, held) {
      const term = (number, starts, ends) => ({ number, name: `Report ${number}`, starts, ends });
      own(held).terms = d.of([
        null,
        [],
        [term(1, '2026-09-02', TODAY)],
        [term(1, '2026-09-02', '2026-12-14')],
        [term(1, '2026-09-02', '2026-12-16')],
      ]);
    },
  },
  termsUnordered: {
    held(d, held) {
      const term = (number, starts, ends) => ({ number, name: `Report ${number}`, starts, ends });
      own(held).terms = [term(2, '2026-11-30', '2027-01-29'), term(1, '2026-09-02', '2026-11-27')];
    },
  },
  scaleEmpty: { held: (d, held) => void (own(held).scale = {}) },
  scaleOld: { held: (d, held) => void (own(held).scale = { A: 86 }) },
  scaleNoPercents: {
    held: (d, held) =>
      void (own(held).scale = {
        boundaries: [90, 70, 50, 0].map((min, i) => ({ min, proficiency: 4 - i })),
        labels: null,
      }),
  },
  scaleSomePercents: {
    held: (d, held) =>
      void (own(held).scale = {
        boundaries: [90, 70, 50, 0].map((min, i) => ({ min, proficiency: 4 - i })),
        percents: { 3: 80, 2: 60 },
      }),
  },
  scaleOnlyPercents: { held: (d, held) => void (own(held).scale = { percents: { 4: 100, 3: 82, 2: 65, 1: 48 } }) },
  scaleWords: {
    held: (d, held) =>
      void (own(held).scale = {
        boundaries: [90, 70, 50, 0].map((min, i) => ({ min: `${min}`, proficiency: `${4 - i}` })),
        percents: { 4: '100', 3: '82', 2: '65', 1: '48' },
      }),
  },
  scaleThree: {
    held: (d, held) =>
      void (own(held).scale = {
        boundaries: [
          { min: 80, proficiency: 4 },
          { min: 60, proficiency: 3 },
          { min: 40, proficiency: 2 },
        ],
        percents: { 4: 100, 3: 75, 2: 50, 1: 25 },
      }),
  },
  scaleUpsideDown: {
    held: (d, held) =>
      void (own(held).scale = {
        boundaries: [0, 50, 70, 90].map((min, i) => ({ min, proficiency: 1 + i })),
        percents: { 4: 100, 3: 75, 2: 50, 1: 25 },
      }),
  },
  noTotal: {
    held(d, held) {
      for (const work of fields(held, 'assessment'))
        if (work.scoring === 'points' && d.chance(60)) Object.assign(work, { outOf: null, quiz: null });
    },
  },
  switchedWithTotal: {
    held(d, held) {
      for (const work of fields(held, 'assessment')) {
        if (work.scoring === 'reading' || !d.chance(60)) continue;
        work.scoring = d.of(['levels', 'points', 'complete']);
        work.outOf = work.scoring === 'points' ? d.of([10, 20, 5]) : null;
        if (d.chance(50)) work.rubric = null;
      }
    },
  },
  // A comment left on a competency the work is no longer about, and one level for the whole of it.
  lineLeft: {
    odd(d, odd) {
      for (const [key, mark] of Object.entries(odd.marks)) {
        const piece = odd.pieces.find(({ id }) => id === key.split('/')[1]);
        if (piece.scoring !== 'levels' || piece.rubric || !d.chance(60)) continue;
        piece.competencies = [];
        mark.parts = {
          'level/': { part: 'level', put: { level: 1 + d.below(4), sign: 0 } },
          'line/t0': { part: 'line', competency: 't0', put: 'Good start.' },
        };
        giveBack(mark);
      }
    },
  },
  // The same, and the work made about another competency since. A level for the whole of it counts for nothing then.
  aboutAnother: {
    odd(d, odd) {
      odd.settings.competencies.push({ id: 't8', folder: null, course: 'c1' });
      for (const [key, mark] of Object.entries(odd.marks)) {
        const piece = odd.pieces.find(({ id }) => id === key.split('/')[1]);
        if (piece.scoring !== 'levels' || piece.rubric || !d.chance(60)) continue;
        piece.competencies = ['t8'];
        const line = { part: 'line', competency: 't0', put: 'Good start.' };
        mark.parts = {
          'level/': { part: 'level', put: { level: 1 + d.below(4), sign: 0 } },
          'comment/': { part: 'comment', put: 'Well done.' },
          ...(d.chance(60) && { 'line/t0': line }),
        };
        giveBack(mark);
      }
    },
  },
  levelLeft: {
    odd(d, odd) {
      for (const [key, mark] of Object.entries(odd.marks)) {
        const piece = odd.pieces.find(({ id }) => id === key.split('/')[1]);
        if (piece.scoring !== 'levels' || piece.rubric || !d.chance(60)) continue;
        piece.competencies = [];
        mark.parts = {
          'level/': { part: 'level', put: { level: 1 + d.below(4), sign: 0 } },
          'level/t0': { part: 'level', competency: 't0', put: { level: 1 + d.below(4), sign: 0 } },
        };
        giveBack(mark);
      }
    },
  },
  rowCompetencyGone: {
    held(d, held) {
      for (const row of fields(held, 'criterion')) if (d.chance(50)) row.competencies = [...row.competencies, 't99'];
      for (const row of fields(held, 'rubric')) if (d.chance(50)) row.competencies = ['t99'];
      for (const work of fields(held, 'assessment'))
        if (d.chance(50)) work.competencies = ['t99', ...work.competencies];
    },
  },
  copiedRows: {
    // Work moved to a copy of its rubric: the marks stay under the first row.
    held(d, held) {
      const first = new Map();
      for (const each of held.things) if (each.thing === 'criterion') first.set(each.id, each);
      for (const [id, each] of first) {
        held.things.push({
          thing: 'rubric',
          id: `was-${each.fields.rubric}`,
          fields: { name: 'Was', style: 'standard', competencies: [], position: 9 },
        });
        held.things.push({ thing: 'criterion', id: `copy-${id}`, fields: { ...each.fields, copyOf: id } });
        each.fields = { ...each.fields, rubric: `was-${each.fields.rubric}` };
      }
    },
  },
  rowPoints: {
    held(d, held) {
      for (const row of fields(held, 'criterion')) {
        row.points = d.of([
          null,
          { 1: 0, 2: 0, 3: 0, 4: 4 },
          { 1: 1.5, 2: 3, 3: 4.5, 4: 6 },
          { 1: 4, 2: 3, 3: 2, 4: 1 },
          { 3: 9 },
          { 1: 1, 2: 2, 3: 3, 4: 5 },
        ]);
        row.weight = d.of([0, 0, 1, 33.3, 0.1]);
      }
    },
  },
  factored: {
    held(d, held) {
      for (const work of fields(held, 'assessment'))
        Object.assign(work, { showsFactored: true, factor: d.of([2, 0.5, 1.15]) });
    },
  },
  weights: {
    held(d, held) {
      for (const each of fields(held, 'category')) each.weight = d.of([0, 0, 12.5, 33.33, 100, 250]);
    },
  },
  bothMissingExcused: {
    odd(d, odd) {
      for (const mark of Object.values(odd.marks))
        if (d.chance(60)) mark.parts['status/'] = { part: 'status', put: d.of(['missing', 'excused', 'late']) };
      for (const mark of Object.values(odd.marks))
        if (mark.parts['status/']?.put === 'missing' && mark.parts['score/']) mark.parts['score/'].put.outOf = null;
      for (const mark of Object.values(odd.marks)) giveBack(mark);
    },
  },
  manyOnOneDay: {
    odd(d, odd) {
      odd.settings.method = d.of(['mostRecent', 'decayingAvg', 'mode']);
      for (const piece of odd.pieces) Object.assign(piece, { date: '2026-10-15', made: 5000 });
    },
    held(d, held) {
      // Ids as the database has them, in no order.
      const rename = new Map();
      held.things
        .filter(({ thing }) => thing === 'assessment')
        .forEach(({ id }) =>
          rename.set(id, `${'0123456789abcdef'.charAt(d.below(16))}${'0123456789abcdef'.charAt(d.below(16))}-${id}`),
        );
      for (const each of held.things) {
        if (each.thing === 'assessment') each.id = rename.get(each.id);
        if (each.thing === 'question') each.fields.work = rename.get(each.fields.work);
      }
      for (const mark of held.marks) mark.work = rename.get(mark.work);
    },
  },
  finerTimes: {
    // Made in one save: the server's times differ by less than a thousandth of a second.
    odd(d, odd) {
      odd.settings.method = d.of(['mostRecent', 'decayingAvg', 'mode']);
      for (const piece of odd.pieces) piece.date = '2026-10-15';
    },
    held(d, held) {
      let n = 900;
      for (const each of held.things)
        if (each.thing === 'assessment') {
          n -= 1 + d.below(5);
          for (const at of [each, each.fields]) at.madeAt = `2026-10-01T10:00:00.123${n}+00:00`;
        }
    },
  },
};

/** Each mark with the day it was first given, as the server sends it. */
export function withFirstDay(parts, odd) {
  // The server tells the day a mark on undated work was first given (fv.mark_first_day); Demo Mode's works it out from changes.
  const read = (classId, key) => {
    const mark = parts.changes.read(classId, key);
    const firstDay = odd.marks[key]?.firstDay;
    return firstDay ? { ...mark, firstDay } : mark;
  };
  const changes = new Proxy(parts.changes, {
    get: (target, name) => {
      if (name === 'read') return read;
      const value = Reflect.get(target, name);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  return { ...parts, changes };
}

/** The layer with the class open. */
export async function openOdd(d, { odd: change, held: more } = {}) {
  const odd = plain(d);
  change?.(d, odd);
  const held = heldOf(CID, STUDENTS, odd);
  more?.(d, held);
  const parts = await openClass(CID, held);
  return { odd, held, parts: withFirstDay(parts, odd) };
}

function resultOf(grades, student, piece) {
  const { of } = grades;
  const cell = givenOn(grades, student, piece);
  if (cell.kind === 'complete') return ['Complete', null];
  if (cell.kind === 'incomplete') return ['Incomplete', null];
  if (cell.kind === 'points')
    return [`${pointsText(cell.points)} / ${pointsText(cell.outOf ?? piece.outOf)}`, cell.level];
  if (cell.kind === 'level') return [forStudents.mark(of, cell.value, cell.percent), levelRead(cell.value)];
  return ['', null];
}

/** As the teacher's screens have it now, in the words a student reads, in the shape of student-beside-teacher.js's `shownOn`. */
export function teacherNow(parts, student, shown, view = NOW) {
  const isNamed = id => shown.work.some(each => each.id === id && each.kind === 'back' && each.result.text);
  const grades = gradesOf(parts, CID, view);
  const { of } = grades;
  const isLetter = of.style === 'letter';
  const { letter, percent } = grades.course(student);
  const month = monthChange(grades, student);
  return {
    overall: overallForStudents(grades, student),
    letter: of.style === 'proficiency' || percent === null ? null : [letter, `${percent}%`],
    month: month && month.dir ? { dir: month.dir, from: month.from } : null,
    categories: (of.style === 'proficiency' ? [] : of.categories).flatMap(({ id, counting }) => {
      const work = grades.work.filter(({ category }) => category === id);
      const grade = gradeOn(grades, student, work, counting);
      const each = grade.percent === null ? null : grades.shown(grade.percent);
      return each === null ? [] : [[id, `${grades.letter(each)} ${each}%`, groupShown(grades, grade).level]];
    }),
    competencies: Object.fromEntries(
      of.competencies.map(({ id }) => {
        const value = grades.competency(student, id);
        const text = value > 0 ? (isLetter ? levelText(of, value) : classWord(of, value)) : '';
        const on = levelsByWork(grades, student, id)
          .filter(({ work }) => isNamed(work))
          .map(({ work, value: each }) => [work, isLetter ? levelText(of, each) : stepName(each)]);
        return [id, { text, level: value > 0 ? levelRead(value) : 0, on: on.sort() }];
      }),
    ),
    work: Object.fromEntries(
      grades.work.flatMap(piece => {
        const [text, level] = resultOf(grades, student, piece);
        const isMissing = grades.mark(student, piece).status === 'missing';
        return text && !isMissing ? [[piece.id, [text, level]]] : [];
      }),
    ),
  };
}

/** Each place the two say different things: [where, teacher's, student's]. */
export function apart(teacher, student, at = '') {
  if (JSON.stringify(teacher) === JSON.stringify(student)) return [];
  const isPlain = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!isPlain(teacher) || !isPlain(student)) return [[at, JSON.stringify(teacher), JSON.stringify(student)]];
  const keys = [...new Set([...Object.keys(teacher), ...Object.keys(student)])];
  return keys.flatMap(key => apart(teacher[key], student[key], at ? `${at}.${key}` : key));
}
