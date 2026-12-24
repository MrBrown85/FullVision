// The Core Competencies by reporting term, as the student rates themselves. Never a grade. Where the teacher has entered
// something too, both show: the student's own answer, and the teacher's beside it.
import { kept } from '../../../data-api/changes.ts';
import { dayOfMoment } from '../../../data-api/classClock.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { CoreSelf, CoreSelves, SelfAssessment } from '../../../data-api/selfAssessments.ts';
import { readCoreSelves } from '../../../data-api/selfAssessments.ts';
import { counted } from './counted.ts';
import { shortDay } from './days.ts';
import { LABELS } from './labels.ts';

interface CoreAnswer extends SelfAssessment {
  /** student: as they sent it. teacher: as the teacher entered it for them. */
  readonly by: 'student' | 'teacher';
  readonly day: string;
}

export interface CoreRow {
  readonly id: string;
  readonly name: string;
  readonly group: string;
  readonly answers: readonly CoreAnswer[];
  /** What the boxes start with. */
  readonly start: Pick<SelfAssessment, 'step' | 'words' | 'goal'>;
  /** The teacher entered something, which Clear takes off. */
  readonly canClear: boolean;
  /** "3 assessments", or "None tagged yet". */
  readonly tagged: string;
}

export interface CoreSelfShown {
  readonly term: number | null;
  readonly terms: CoreSelves['terms'];
  /** "Term 2: 3 of 6 answered." '' in a class with no terms. */
  readonly status: string;
  readonly rows: readonly CoreRow[];
}

const BLANK = { step: 0, words: '', goal: '' };

function statusOf({ term, cores }: CoreSelves, isKnown: boolean): string {
  if (!term) return '';
  const answered = cores.filter(({ entered, sent }) => (entered ?? sent)?.step).length;
  if (answered === cores.length) return `${term.name}: all ${answered} answered.`;
  if (answered) return `${term.name}: ${answered} of ${cores.length} answered.`;
  if (!isKnown) return `${term.name}.`;
  return `${term.name}: not answered yet.${term.ends && ` Due with reports on ${shortDay(term.ends)}.`}`;
}

function rowOf(classId: ClassId, { id, name, group, entered, sent, tagged }: CoreSelf): CoreRow {
  const answer = (by: CoreAnswer['by'], said: SelfAssessment | null): readonly CoreAnswer[] =>
    said ? [{ ...said, by, day: shortDay(dayOfMoment(classId, said.at)) }] : [];
  return {
    id,
    name,
    group,
    answers: [...answer('student', sent), ...answer('teacher', entered)],
    start: entered ?? sent ?? BLANK,
    canClear: entered !== null,
    tagged: tagged ? counted(tagged, 'assessment') : LABELS.noneTagged,
  };
}

/** `term`: its number, or '' for today's. `answers`: '' unless their answers have come. */
export const readCoreSelf = kept(
  (classId: ClassId, studentId: StudentId, term: string, answers: 'here' | ''): CoreSelfShown => {
    const selves = readCoreSelves(classId, studentId, term);
    return {
      term: selves.term?.number ?? null,
      terms: selves.terms,
      status: statusOf(selves, Boolean(answers)),
      rows: selves.cores.map(core => rowOf(classId, core)),
    };
  },
);
