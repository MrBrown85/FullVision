// A class's grades, from what the layer keeps of it. The rest of this folder works on plain data: this is where it comes
// from.
import type { Assessments } from '../assessments.ts';
import { markKey } from '../change.ts';
import type { Changes } from '../changes.ts';
import type { Fields } from '../fields.ts';
import type { GradingSettings } from '../grading-fields.ts';
import type { AssessmentId, ClassId } from '../ids.ts';
import type { Progress } from '../progress.ts';
import type { Rubrics } from '../rubrics.ts';
import type { Things } from '../things.ts';
import type { GradedClass, Piece } from './graded-class.ts';
import { NOW, openGrades } from './grades.ts';
import type { Grades, View } from './grades.ts';
import { droppedPoints } from './quiz.ts';
import type { Quiz } from './quiz.ts';
import { dayAt, madeFirst, pieceFrom, settingsOf } from './set-up.ts';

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

/** What the grades need of a piece, saved or still being filled in. */
type Told = Omit<Fields<'assessment'>, 'groups'> & Pick<Work, 'id'>;
type RubricTold = {
  readonly rows: readonly Pick<
    ReturnType<Rubrics['list']>[number]['rows'][number],
    'origin' | 'weight' | 'points' | 'competencies'
  >[];
  readonly competencies: Piece['competencies'];
};

/** A piece as the grades see it. `rubric`: its own, unless it is one not saved yet. */
export function pieceOf(
  needs: Needs,
  classId: ClassId,
  each: Told,
  rubric: RubricTold | null = each.rubric && needs.rubrics.read(classId, each.rubric),
): Piece {
  const { id, assigned, isDraft, scoring, outOf, factor, category, competencies, quiz } = each;
  const dropped = quiz ? droppedPoints(needs.work.questions(classId, id).questions) : 0;
  const rows = (rubric?.rows ?? []).map(({ origin: key, weight, points, competencies: of }) => ({
    key,
    weight,
    points,
    competencies: of,
  }));
  const own = rubric && { rows, competencies: rubric.competencies };
  return pieceFrom({
    id,
    date: assigned,
    isDraft,
    scoring,
    outOf,
    dropped,
    factor,
    category,
    competencies,
    rubric: own,
  });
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
