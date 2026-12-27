// The questions and passages of a quiz, read and saved whole. Its settings are the work's own (`quiz` in fields.ts).
import type { ThingEdit } from './change.ts';
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { AssessmentId, ClassId, CompetencyId, PassageId, QuestionId } from './ids.ts';
import type { Things } from './things.ts';
import { editsTo } from './whole.ts';

interface Question extends Omit<Fields<'question'>, 'work' | 'position'> {
  readonly id: QuestionId;
}
interface Passage extends Omit<Fields<'passage'>, 'work'> {
  readonly id: PassageId;
}

export interface Questions {
  readonly questions: readonly Question[];
  readonly passages: readonly Passage[];
}

/** In the quiz's order. */
export function questionsOf(things: Things, classId: ClassId, id: AssessmentId): Questions {
  const questions = things.list(classId, 'question').filter(({ work }) => work === id);
  const passages = things.list(classId, 'passage').filter(({ work }) => work === id);
  return {
    questions: questions.map(({ work: _work, position: _position, ...question }) => question),
    passages: passages.map(({ work: _work, ...passage }) => passage),
  };
}

/** The edits that make these the quiz's questions. One on a competency the work isn't about counts toward none. */
export function questionEdits(
  { changes, things }: { readonly changes: Changes; readonly things: Things },
  classId: ClassId,
  work: AssessmentId,
  { questions, passages }: Questions,
  competencies: readonly CompetencyId[],
): readonly ThingEdit[] {
  const had = questionsOf(things, classId, work);
  const isAbout = (id: CompetencyId | null): boolean => id !== null && competencies.includes(id);
  return editsTo(
    changes,
    classId,
    [
      ...passages.map(({ id, ...fields }) => ({ thing: 'passage' as const, id, fields: { work, ...fields } })),
      ...questions.map(({ id, competency, ...fields }, position) => ({
        thing: 'question' as const,
        id,
        fields: { work, ...fields, competency: isAbout(competency) ? competency : null, position },
      })),
    ],
    [
      ...had.passages.map(({ id }) => ({ thing: 'passage' as const, id })),
      ...had.questions.map(({ id }) => ({ thing: 'question' as const, id })),
    ],
  );
}
