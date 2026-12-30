// A class's grades, from what the layer keeps of it. The rest of this folder works on plain data: this is where it comes
// from, and where a setting nobody has chosen gets its usual value.
import type { Assessments } from '../assessments.ts';
import { markKey } from '../change.ts';
import type { Changes } from '../changes.ts';
import type { Fields } from '../fields.ts';
import type { GradingSettings } from '../grading-fields.ts';
import type { AssessmentId, ClassId } from '../ids.ts';
import type { Progress } from '../progress.ts';
import { number } from '../reads.ts';
import type { Rubrics } from '../rubrics.ts';
import type { Things } from '../things.ts';
import type { GradedClass, Piece, Row } from './graded-class.ts';
import { NOW, openGrades } from './grades.ts';
import type { Grades, View } from './grades.ts';
import { droppedPoints, totalLess } from './quiz.ts';
import type { Quiz } from './quiz.ts';
import { scaleFrom } from './scale.ts';

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly rubrics: Rubrics;
  readonly work: Assessments;
  readonly progress: Progress;
  /** The day it is where the class is, as YYYY-MM-DD. */
  readonly today: (classId: ClassId) => string;
}
type Work = ReturnType<Assessments['list']>[number];

/** 65%, where the class has chosen none. */
const DECAY = 0.65;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The day it was where the class is, at this moment. */
export function dayAt(moment: string, timeZone: string): string {
  if (DAY.test(moment)) return moment;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(moment))
    .map(({ type, value }): [string, string] => [type, value]);
  const { year, month, day } = Object.fromEntries(parts);
  return `${year}-${month}-${day}`;
}

/** BC's report cards show a whole % from Grade 10. */
function isWholePercent({ roundPercent, grade }: GradingSettings): boolean {
  const year = Number(/\d+/.exec(grade ?? '')?.[0]);
  return roundPercent ?? (year >= 10 && year <= 12);
}

/** What the grades need of a class beside what it has in it, as its teacher set it up. */
export const settingsOf = (
  own: GradingSettings,
): Omit<GradedClass, 'today' | 'categories' | 'folders' | 'competencies' | 'work'> => ({
  style: own.gradingStyle,
  method: own.method,
  decay: own.decay || DECAY,
  recentLimit: own.recentLimit,
  typeWeights: own.typeWeights
    ? { summative: number(own.typeWeights['summative']), formative: number(own.typeWeights['formative']) }
    : { summative: 1, formative: 0 },
  foldersAsOne: own.foldersAsOne,
  coursesEqual: own.coursesEqual,
  isWholePercent: isWholePercent(own),
  scale: scaleFrom(own.scale ?? undefined),
  terms: own.terms ?? [],
});

interface Made {
  readonly id: string;
  readonly madeAt: string | null;
}
/** By the server's clock. Those not sent yet are the last made, in the order they are listed. */
export const madeFirst = (one: Made, other: Made): number => {
  const at = ({ madeAt }: Made): number => (madeAt === null ? Infinity : Date.parse(madeAt));
  return at(one) === at(other) ? one.id.localeCompare(other.id) : at(one) - at(other);
};

type RowTold = Pick<
  ReturnType<Rubrics['list']>[number]['rows'][number],
  'origin' | 'weight' | 'points' | 'competencies'
>;

function rowOf({ origin, weight, points, competencies }: RowTold): Row {
  const worth = (level: number): number => points?.[level] ?? level;
  return { key: origin, weight, points: [worth(1), worth(2), worth(3), worth(4)], competencies };
}

/** What a quiz's questions dropped for everyone take off its total, unless they are all of it. */
function outOfFor({ work }: Needs, classId: ClassId, { id, scoring, outOf, quiz }: Told): number {
  if (scoring === 'complete') return 1;
  return totalLess(outOf ?? 0, quiz ? droppedPoints(work.questions(classId, id).questions) : 0);
}

/** What the grades need of a piece, saved or still being filled in. */
type Told = Omit<Fields<'assessment'>, 'groups'> & Pick<Work, 'id'>;
type RubricTold = {
  readonly rows: readonly Parameters<typeof rowOf>[0][];
  readonly competencies: Piece['competencies'];
};

/** A piece as the grades see it. `rubric`: its own, unless it is one not saved yet. */
export function pieceOf(
  needs: Needs,
  classId: ClassId,
  each: Told,
  rubric: RubricTold | null = each.rubric && needs.rubrics.read(classId, each.rubric),
): Piece {
  const { id, assigned, isDraft, scoring, factor, category, competencies } = each;
  return {
    id,
    isDraft,
    scoring,
    category,
    competencies,
    date: assigned,
    outOf: outOfFor(needs, classId, each),
    factor: factor > 0 ? factor : 1,
    rubric: rubric && rubric.rows.length ? { rows: rubric.rows.map(rowOf), competencies: rubric.competencies } : null,
  };
}

function classOf(needs: Needs, classId: ClassId, own: GradingSettings): GradedClass {
  const { things, work } = needs;
  const folders = things.list(classId, 'folder');
  const courses = things.list(classId, 'course');
  return {
    ...settingsOf(own),
    today: needs.today(classId),
    categories: things.list(classId, 'category'),
    folders,
    competencies: things.list(classId, 'competency').map(({ id, folder, course }) => ({
      id,
      folder: folders.some(each => each.id === folder) ? folder : null,
      course: courses.some(each => each.id === course) ? course : null,
    })),
    work: [...work.list(classId)].sort(madeFirst).map(each => pieceOf(needs, classId, each)),
  };
}

/** Its grades as they are now. When anything of the class changes, ask again. Null: there is no such class. */
export function gradesOf(needs: Needs, classId: ClassId, view: View = NOW): Grades | null {
  const { changes, things, progress } = needs;
  const own = things.read(classId, 'class', classId);
  if (!own) return null;
  return openGrades(
    classOf(needs, classId, own),
    {
      mark: (student, work) => changes.read(classId, markKey({ student, work })),
      setLevel(student, competency) {
        const { level } = progress.read(classId, { student, competency });
        return level && { level: level.level, day: level.at && dayAt(level.at, own.timeZone) };
      },
    },
    view,
  );
}

/** A quiz as its answers are marked (`quiz-scores.ts`). Null: it isn't one. */
export function quizFor({ of }: Grades, work: Assessments, classId: ClassId, id: AssessmentId): Quiz | null {
  const settings = work.read(classId, id)?.quiz;
  const piece = of.work.find(each => each.id === id);
  if (!settings || !piece) return null;
  return { settings, piece, scale: of.scale, questions: work.questions(classId, id).questions };
}
