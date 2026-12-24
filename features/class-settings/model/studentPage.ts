// The Student Page tab: what is asked before drafts are returned, and what each student sees and has done.
import type { GradingStyle } from '../../../data-api/classes.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { OwnGrade, PageStudent, StudentChange } from '../../../data-api/pageStudents.ts';
import type { ReturnWay } from '../../../data-api/pageSwitches.ts';
import { shortDay } from './cards.ts';
import { PAGE_LABELS } from './pageLabels.ts';

export const RETURN_WAYS: readonly { readonly id: ReturnWay; readonly name: string }[] = [
  { id: 'on_return', name: PAGE_LABELS.whenReturned },
  { id: 'on_save', name: PAGE_LABELS.whenSaved },
];

/** Asked before a class stops holding grades back. Null with none waiting. */
export function askReturn(drafts: number) {
  if (!drafts) return null;
  const one = drafts === 1;
  return {
    title: one ? 'Return 1 Grade Now?' : `Return ${drafts} Grades Now?`,
    message: one
      ? '1 grade is waiting as a draft. Changing this returns it to the student now.'
      : `${drafts} grades are waiting as drafts. Changing this returns them to students now.`,
    yes: PAGE_LABELS.returnAndChange,
  };
}

const STYLES: Readonly<Record<GradingStyle, string>> = { proficiency: 'Proficiency', letter: 'Letter', both: 'Both' };
export const wouldSee = (style: GradingStyle): string =>
  `Students would see their grade in this class’s grading style (${STYLES[style]}), only from work you’ve returned.`;

/** "Rowan and Amara", "Rowan, Amara, Priya and 2 more" */
const namesSaid = (names: readonly string[]): string =>
  names.length > 3
    ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
    : [names.slice(0, -1).join(', '), ...names.slice(-1)].filter(Boolean).join(' and ');

/** Who sees otherwise than the class does: "Hidden for Rowan and Amara". '' for none. */
export function exceptionsSaid(students: readonly PageStudent[], classShows: boolean): string {
  const others = students.filter(({ grade }) => grade === (classShows ? 'hide' : 'show'));
  const isShared = (name: string) => students.filter(({ firstName }) => firstName === name).length > 1;
  const names = others.map(({ firstName, name }) => (isShared(firstName) ? name : firstName));
  return names.length ? `${classShows ? 'Hidden' : 'Shown'} for ${namesSaid(names)}` : '';
}

/** The Overall Grade column. A student's own choice wins over the class's. */
export function gradeSaid({ grade, isPaused }: PageStudent, classShows: boolean): string {
  if (isPaused) return 'Page Paused';
  if (grade === 'class') return `${classShows ? 'Shown' : 'Hidden'} · Class`;
  return grade === 'show' ? 'Shown' : 'Hidden';
}

/** "5 · 1 late" */
export const sentSaid = ({ sent, late }: PageStudent): string => `${sent}${late ? ` · ${late} late` : ''}`;

/** Whom a change would change: the rest are left out, and with none nothing is done or said. */
export const changedBy = (students: readonly PageStudent[], change: StudentChange): readonly PageStudent[] =>
  students.filter(student =>
    'grade' in change ? student.grade !== change.grade : student.isPaused !== change.isPaused,
  );

const GRADE_CHANGED: Readonly<Record<OwnGrade, readonly [one: string, many: string]>> = {
  hide: ['’s overall grade is hidden.', 'Overall grade hidden for'],
  show: ['’s overall grade is shown.', 'Overall grade shown for'],
  class: [' follows the class for Show Overall Grade.', 'Class setting for'],
};
export function changeSaid(students: readonly PageStudent[], change: StudentChange): string {
  const [one, many] =
    'grade' in change
      ? GRADE_CHANGED[change.grade]
      : change.isPaused
        ? ['’s page is paused.', 'Pages paused for']
        : ['’s page is open again.', 'Pages open again for'];
  const [first] = students;
  return first && students.length === 1 ? first.firstName + one : `${many} ${students.length} students.`;
}

/** What puts each student back as they were. */
export function backFrom(
  students: readonly PageStudent[],
  change: StudentChange,
): readonly { readonly ids: readonly StudentId[]; readonly change: StudentChange }[] {
  const idsWhere = (was: (student: PageStudent) => boolean) => students.filter(was).map(({ id }) => id);
  const backs =
    'grade' in change
      ? (['class', 'show', 'hide'] as const).map(grade => ({
          ids: idsWhere(student => student.grade === grade),
          change: { grade },
        }))
      : [true, false].map(isPaused => ({
          ids: idsWhere(student => student.isPaused === isPaused),
          change: { isPaused },
        }));
  return backs.filter(({ ids }) => ids.length > 0);
}

export const seesSaid = ({ firstName, seesGrade }: PageStudent): string =>
  seesGrade
    ? `${firstName} sees their overall grade at the top of My Learning.`
    : `${firstName}’s overall grade stays off their page. Each piece’s result and feedback still show.`;
export const pageSaid = ({ firstName, isPaused }: PageStudent): string =>
  isPaused
    ? `${firstName}’s card doesn’t open their page until you choose Open. Nothing is reprinted, and nothing they sent is lost.`
    : `${firstName}’s card opens their page.`;
export const lastOpenedSaid = (card: { readonly opened: string } | null): string => {
  if (!card) return 'No card yet.';
  return card.opened ? `Last opened their page ${shortDay(card.opened)}.` : 'Hasn’t opened their page yet.';
};

export interface Fact {
  readonly name: string;
  readonly says: string;
  readonly about?: string;
}

/** What a student has done on their page. */
export function doneFacts({ sent, late, reflections, questions }: PageStudent): readonly Fact[] {
  const pieces = sent ? `${sent} ${sent === 1 ? 'piece' : 'pieces'}${late ? `, ${late} late` : ''}` : 'None';
  return [
    { name: PAGE_LABELS.workSent, says: pieces },
    ...(reflections?.of
      ? [{ name: PAGE_LABELS.reflections, says: `${reflections.answered} of ${reflections.of} answered` }]
      : []),
    ...questions.map(({ words, piece, sent: at }) => ({
      name: PAGE_LABELS.question,
      says: `“${words || PAGE_LABELS.aQuestion}”`,
      about: [piece ? `On ${piece}` : 'Waiting', shortDay(at)].filter(Boolean).join(' · '),
    })),
  ];
}
