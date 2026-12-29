// What a student sent back about the feedback on a piece of work, and the teacher's answers. A question is answered once:
// the student may have read it by the time a second answer comes.
import type { ClassId, FeedbackId } from './ids.ts';
import type { Thing, Things } from './things.ts';
import type { Cell } from './work.ts';

interface Reflection extends Thing<'feedback'> {
  /** It asks something that isn't answered. */
  readonly isWaiting: boolean;
}

interface Feedback {
  list(classId: ClassId): readonly Reflection[];
  /** Null: they sent none. */
  of(classId: ClassId, cell: Cell): Reflection | null;
  /** Answers the question that waits. Null, and nothing is done: none does, or the answer is blank. */
  answer(classId: ClassId, id: FeedbackId, words: string): string | null;
}

interface Needs {
  readonly things: Things;
  readonly now: () => Date;
}

/** Which answer is owed. */
function owed({ question, answer, followUp, followUpAnswer }: Thing<'feedback'>): 'answer' | 'followUpAnswer' | null {
  if (question && !answer) return 'answer';
  return followUp && !followUpAnswer ? 'followUpAnswer' : null;
}

export function openFeedback({ things, now }: Needs): Feedback {
  const list = (classId: ClassId): readonly Reflection[] =>
    things.list(classId, 'feedback').map(each => ({ ...each, isWaiting: owed(each) !== null }));
  return {
    list,
    of: (classId, { student, work }) =>
      list(classId).find(each => each.student === student && each.work === work) ?? null,
    answer(classId, id, words) {
      const reflection = things.read(classId, 'feedback', id);
      const which = reflection && owed(reflection);
      if (!which || !words.trim()) return null;
      return things.set(classId, 'feedback', id, { [which]: { words: words.trim(), at: now().toISOString() } });
    },
  };
}
