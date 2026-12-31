// A student's grades, worked out from their own page and worded as a student reads them: what each piece of work came to, and
// with My Learning each competency, the overall, each category and how the month has gone.
import type { Json } from '../change.ts';
import type { CategoryId, CompetencyId } from '../ids.ts';
import { givenOn } from '../grades/cell.ts';
import type { Piece } from '../grades/graded-class.ts';
import { openGrades } from '../grades/grades.ts';
import type { Grades } from '../grades/grades.ts';
import { readMark } from '../grades/marked.ts';
import { clamp } from '../grades/numbers.ts';
import { gradeOn, groupShown, letterShown, overallForStudents, overallParts } from '../grades/overall.ts';
import { levelsByWork, monthChange } from '../grades/over-time.ts';
import { levelRead, stepNearest, valueOf } from '../grades/scale.ts';
import type { Level } from '../grades/scale.ts';
import * as words from '../grades/words.ts';
import { classOnPage, THEM } from './graded.ts';

/** What a piece came to. `level`: the whole level its colour is. */
interface Result {
  readonly kind: 'none' | 'complete' | 'level' | 'points';
  readonly text: string;
  readonly level?: Level;
  /** Points alone, each as it is written: "8", "9", "89%", and how full a bar of them is, from 0 to 100. */
  readonly points?: string;
  readonly outOf?: string;
  readonly percent?: string;
  readonly bar?: number;
  /** What the points were multiplied by, where students see them so. */
  readonly factor?: number;
}

function pointsResult(
  piece: Piece,
  cell: Extract<ReturnType<typeof givenOn>, { kind: 'points' }>,
  asFactored: boolean,
) {
  const factored = asFactored ? words.factored(piece, cell.points, cell.total) : null;
  const shown = factored ?? { points: cell.points, outOf: cell.total };
  const [points, total] = [words.pointsText(shown.points), words.pointsText(shown.outOf)];
  return {
    ...({ kind: 'points', text: `${points} / ${total}`, level: cell.level, points, outOf: total } as const),
    ...(factored && { factor: piece.factor }),
    percent: words.percentText(cell.percent),
    bar: clamp(cell.percent, 0, 100),
  };
}

/** One piece's level on a competency, as it was given. `value`: its height, no finer than its words, but in a Letter class. */
function markShown({ of }: Grades, value: number) {
  const { level, sign } = stepNearest(value);
  if (of.style === 'letter') return { value, level, text: words.levelText(of, value), code: '' };
  return {
    value: valueOf(level, sign),
    level,
    text: words.stepName(value),
    code: words.codeOf(words.wordLevel(value)),
  };
}

function competencyShown(grades: Grades, id: CompetencyId) {
  const { of } = grades;
  const value = grades.competency(THEM, id);
  const isLetter = of.style === 'letter';
  const text = isLetter ? words.levelText(of, value) : words.classWord(of, value);
  return {
    id,
    /** Out of 4, to put them in order by. 0: none yet. */
    value,
    level: levelRead(value),
    text: value > 0 ? text : '',
    code: value > 0 && !isLetter ? words.codeOf(words.wordLevel(value)) : '',
    /** The level its Next Step is from. 0: none yet. */
    step: value > 0 ? words.wordLevel(value) : 0,
    /** On each piece of work, in the order they were made. */
    on: levelsByWork(grades, THEM, id).map(({ work, value: each }) => ({ work, ...markShown(grades, each) })),
  };
}

function categoryShown(grades: Grades, id: CategoryId, counting: 'points' | 'percent') {
  const work = grades.work.filter(({ category }) => category === id);
  const grade = gradeOn(grades, THEM, work, counting);
  const letter = letterShown(grades, grade.percent === null ? null : grades.shown(grade.percent));
  return letter ? [{ id, text: letter.text, level: groupShown(grades, grade).level }] : [];
}

function overallOf(grades: Grades) {
  const { letter, percent } = grades.course(THEM);
  const parts = overallParts(grades, THEM);
  return {
    ...overallForStudents(grades, THEM),
    word: words.classWord(grades.of, grades.overall(THEM)),
    letter: parts.letter && letter !== null ? { grade: letter, pct: `${percent}%` } : null,
  };
}

/** From 30 days ago, when the word or the letter has changed since. */
function trendOf(grades: Grades) {
  const month = monthChange(grades, THEM);
  return month && month.dir !== 0 ? { dir: month.dir, from: month.from } : null;
}

const STEPS: readonly Level[] = [1, 2, 3, 4];

const learningOf = (grades: Grades) => ({
  mode: grades.of.style,
  overall: overallOf(grades),
  trend: trendOf(grades),
  categories:
    grades.of.style === 'proficiency'
      ? []
      : grades.of.categories.flatMap(({ id, counting }) => categoryShown(grades, id, counting)),
  /** In the learning map's order. */
  competencies: grades.of.competencies.map(({ id }) => competencyShown(grades, id)),
  /** The four steps of a competency's ladder, Emerging to Extending. */
  steps: STEPS.map(level => ({ level, name: words.nameOf(level), code: words.codeOf(level) })),
});

/** From a `page` reply (page.ts), as a student is sent it. */
export function gradesOnPage(reply: Json) {
  const { of, kept, given, showsFactored, hasLearning } = classOnPage(reply);
  const grades = openGrades(of, kept, { which: 'returned', until: null });
  return {
    /** The day it is where the class is. */
    today: of.today,
    /** `instead`: as it would be had the work come back with this grade, one from before or a first version's. */
    result(work: string, instead?: Json): Result {
      const piece = of.work.find(({ id }) => id === work);
      if (!piece) return { kind: 'none', text: '' };
      const mark = () => readMark(piece, given(piece, instead), 'returned', of.today);
      const cell = givenOn(instead === undefined ? grades : { of, mark }, THEM, piece);
      if (cell.kind === 'complete') return { kind: 'complete', text: 'Complete' };
      if (cell.kind === 'incomplete') return { kind: 'complete', text: 'Incomplete' };
      if (cell.kind === 'points') return pointsResult(piece, cell, showsFactored.has(piece.id));
      if (cell.kind !== 'level') return { kind: 'none', text: '' };
      return { kind: 'level', text: words.forStudents.mark(of, cell.value, cell.percent), level: cell.level };
    },
    /** Null: their page doesn't show it. Worked out when it is asked for, so a fault in it takes no piece's grade with it. */
    get learning() {
      return hasLearning ? learningOf(grades) : null;
    },
  };
}
