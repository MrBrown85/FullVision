/**
 * A row of tests/bc-rules/cases.md as a teacher's screen answers it on the live site: the class as the server holds it, open
 * on this device, and the Gradebook's own Overall (data-api/overall.ts), which layer/grades/ works out. The class comes in as
 * tests/bc-rules.test.js reads the table for shared/calc.ts, so both are asked of the same class.
 */
import { noteChoice } from '../../data-api/changes.ts';
import { classGrades } from '../../data-api/classGrades.ts';
import { showTerm } from '../../data-api/classes.ts';
import { readOverall } from '../../data-api/overall.ts';
import { openFor } from '../../data-api/parts.ts';
import { stepName, levelText, wordOf, codeRead } from '../../layer/grades/words.ts';
import { reportIdOf } from '../../layer/reports.ts';
import { openClass } from './student-beside-teacher.js';

const CID = 'bc-rules-live';
const SID = '5e1f3a52-0c1b-4d2e-9f00-0000000000a1';
const STATUS = { NS: 'missing', EXC: 'excused' };

const thing = (name, id, fields) => ({ thing: name, id, fields });
const LEVELS = 'levels';

/** What the class has chosen, and nothing where the row says nothing of it: the app's usual setting is then the answer's. */
const classFields = ({ course, config, terms }) => ({
  ...{ name: course.name, grade: course.gradeLevel, timeZone: 'America/Vancouver', gradingStyle: course.gradingSystem },
  ...(config.calcMethod && { method: config.calcMethod }),
  ...(config.decayWeight && { decay: config.decayWeight }),
  ...(config.recentScoreLimit && { recentLimit: config.recentScoreLimit }),
  ...(config.gradingScale && { scale: config.gradingScale }),
  ...('roundPercent' in config && { roundPercent: config.roundPercent }),
  terms: terms.map(({ ordinal, label, starts_on, ends_on }) => ({
    ...{ number: ordinal, name: label, starts: starts_on, ends: ends_on },
  })),
});

function pieceThings({ assessment: a, rubric }, position) {
  const rows = rubric?.criteria ?? [];
  const work = thing('assessment', a.id, {
    ...{ title: a.title, assigned: a.date, scoring: a.scoreMode ?? LEVELS, outOf: a.maxPoints ?? null, position },
    ...{ category: a.categoryId, competencies: a.tagIds, rubric: a.rubricId ?? null, factor: a.weight ?? 1 },
  });
  return [
    work,
    ...(rubric
      ? [thing('rubric', rubric.id, { name: rubric.name, style: 'standard', competencies: [], position })]
      : []),
    ...rows.map(({ id, name }, at) =>
      thing('criterion', id, { rubric: rubric.id, name, weight: 1, competencies: [], position: at }),
    ),
  ];
}

function partOf({ assessment: a, rubric }, { tagId, score, mod }) {
  if (a.scoreMode === 'complete') return { part: 'score', put: { complete: score === 1 } };
  if (a.scoreMode === 'points') return { part: 'score', put: { points: score, outOf: null } };
  return { part: 'level', [rubric ? 'criterion' : 'competency']: tagId, put: { level: score, sign: mod } };
}

const markOf = piece => ({
  ...{ student: SID, work: piece.assessment.id },
  parts: [
    ...piece.entries.map(entry => partOf(piece, entry)),
    ...(piece.status ? [{ part: 'status', put: STATUS[piece.status] }] : []),
  ],
});

/** Opens the class. `ieOn`: the report whose letter the teacher set to IE. */
export async function openRow({ course, config, categories, pieces, terms, ieOn }) {
  const names = [...new Set(pieces.map(({ competency }) => competency).filter(Boolean))];
  const held = {
    things: [
      thing('class', CID, classFields({ course, config, terms })),
      ...categories.map(({ id, name, weight, calcMode }, position) =>
        thing('category', id, { name, weight, counting: calcMode, position }),
      ),
      ...names.map((name, position) => thing('competency', `t-${name}`, { name, position })),
      thing('person', 'person', { firstName: 'Sam', lastName: 'Lee' }),
      thing('student', SID, { person: 'person', position: 0 }),
      ...pieces.flatMap(pieceThings),
      ...(ieOn
        ? [thing('report', reportIdOf({ student: SID, report: ieOn }), { student: SID, report: ieOn, basis: 'ie' })]
        : []),
    ],
    marks: pieces.map(markOf).filter(({ parts }) => parts.length),
  };
  openFor({ ...(await openClass(CID, held)), classes: { read: () => [], refresh: async () => {} } });
  noteChoice();
}

/** The Overall as the Gradebook has it, with that report open. Null: the year so far. */
export function overallOn(report) {
  showTerm(CID, report);
  return readOverall(CID, SID)
    .grades.map(({ text }) => text)
    .join(' · ');
}

/** One mark's name: the open class's one competency, as its screens name a step. */
export const markName = () => stepName(classGrades(CID).competency(SID, 't-Skill'));

/** An average as the open class writes it, and in words. */
export const levelOnScreen = value => levelText(classGrades(CID).of, value);
export const levelWords = value => ({
  word: wordOf(value) || '—',
  code: codeRead(value),
  step: stepName(value) || '—',
});

export function closeRow() {
  showTerm(CID, null);
}
