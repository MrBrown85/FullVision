// Where a student stands with a quiz: the days it is open to them, whether they may still answer it, and the try that came
// back. The rules are the database's (database/functions/student-quiz.sql, student-quizzed.sql).
import type { Held, Json } from '../change.ts';
import { words, whole } from '../reads.ts';
import { fieldIn } from '../view.ts';
import type { AssessmentId, TryId } from '../ids.ts';
import type { Listed, Parts, Whose } from './listed.ts';
import { PageOf } from './listed.ts';
import { gradeGiven } from './grade.ts';

interface Stands {
  /** The day of their own they write it on, and the same while it is still to come. */
  readonly writesOn: string | null;
  readonly opensOn: string | null;
  readonly hasOpenTry: boolean;
  readonly mayAnswer: boolean;
}

function dayOf(page: PageOf, { id, quiz, due, ...work }: Listed) {
  if (!quiz || work.scoring === 'reading' || work.way !== 'alone') return null;
  const own = page.isWithheld(id) ? null : words(page.mark(id).parts['writeOn/']?.put);
  const from = own ?? due;
  const isPast = quiz.afterDue === 'until' && quiz.openUntil !== null && from !== null && quiz.openUntil < from;
  const window = page.window({ due: from, after: isPast ? 'keep' : quiz.afterDue, until: quiz.openUntil });
  const isToCome = own !== null && page.today < own;
  return { own, isToCome, isOpen: window.isOpen && !isToCome, tries: quiz.tries };
}

const onPage = (parts: Parts, whose: Whose, id: AssessmentId) => {
  const page = PageOf.open(parts, whose);
  const work = page?.work.find(each => each.id === id);
  return page && work ? { page, work } : null;
};

/** Null: it has no quiz they could open. */
export function quizStands(parts: Parts, whose: Whose, id: AssessmentId): Stands | null {
  const at = onPage(parts, whose, id);
  const day = at && dayOf(at.page, at.work);
  if (!day) return null;
  const tries = parts.tries.of(whose.classId, { student: whose.student, work: id });
  const open = tries.filter(({ sentAt }) => !sentAt).at(-1);
  const used = tries.filter(({ isReopened }) => !isReopened).length;
  const hasLeft = !day.tries || used < day.tries;
  return {
    writesOn: day.own,
    opensOn: day.isToCome ? day.own : null,
    hasOpenTry: open !== undefined,
    mayAnswer: open ? open.isReopened || day.isOpen : day.isOpen && hasLeft,
  };
}

interface Back {
  readonly try: TryId;
  readonly marked: Readonly<Record<string, Json>>;
  /** The teacher's words to the student, by question. */
  readonly notes: Readonly<Record<string, string>>;
}

const noteOf = ({ question, put }: Held) => [question ?? '', words(fieldIn(put, 'text')) ?? ''] as const;

/** The try their grade was returned with. Null: none is back. */
export function quizBack(parts: Parts, whose: Whose, id: AssessmentId): Back | null {
  const at = onPage(parts, whose, id);
  const given = at?.page.mark(id).returned.given ?? [];
  const marked = whole(given.find(({ part }) => part === 'quiz')?.put);
  if (!at || !marked || !gradeGiven(at.page, at.work)['grade']) return null;
  const notes = Object.fromEntries(given.filter(({ part }) => part === 'remark').map(noteOf));
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the try Confirm named (layer/tries.ts)
  return { try: marked['try'] as TryId, marked, notes };
}
