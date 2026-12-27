// Reflection forms students answer on their page, and what they sent. A question taken out of a form is only gone: the
// answers given to it can still be read.
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { AskId, ClassId, FormId } from './ids.ts';
import type { Thing, Things } from './things.ts';
import { madeAt } from './view.ts';
import { oldestFirst } from './when.ts';
import { editsTo } from './whole.ts';

type Question = Omit<Thing<'ask'>, 'form' | 'position'>;
type NewQuestion = Partial<Question> & Pick<Question, 'id' | 'words' | 'kind'>;

interface Form extends Omit<Thing<'form'>, 'parent'> {
  /** In their order. */
  readonly questions: readonly Question[];
  /** Those taken out of it. */
  readonly takenOut: readonly Question[];
  /** The Goal Check-In that is answered with it. */
  readonly checkIn: Form | null;
}

type Settings = Partial<Fields<'form'>>;

interface Forms {
  /** The first made first. One that rides on another is in that one. */
  list(classId: ClassId): readonly Form[];
  /** Null, and nothing is done: it has no title. */
  make(
    classId: ClassId,
    form: Settings & { readonly title: string; readonly questions?: readonly NewQuestion[] },
  ): { readonly id: FormId; readonly change: string } | null;
  /** Null, and nothing is done: it would have no title. */
  set(classId: ClassId, id: FormId, settings: Settings): string | null;
  /** These, in this order, in place of those it has. */
  setQuestions(classId: ClassId, id: FormId, questions: readonly NewQuestion[]): string;
  remove(classId: ClassId, id: FormId): string;
  /** What each student sent. */
  replies(classId: ClassId, id: FormId): readonly Thing<'reply'>[];
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly newId: () => string;
}

/** The questions a form has now. */
const askedIn = (things: Things, classId: ClassId, id: FormId): readonly Thing<'ask'>[] =>
  things.list(classId, 'ask').filter(({ form }) => form === id);
const asQuestion = ({ form: _form, position: _position, ...question }: Thing<'ask'>): Question => question;

export function openForms({ changes, things, newId }: Needs): Forms {
  const written = (classId: ClassId, id: FormId): string | null => madeAt(changes.read(classId, `form/${id}`));

  function questionEdits(classId: ClassId, form: FormId, questions: readonly NewQuestion[]) {
    const wanted = questions.map(({ id, ...fields }, position) => ({
      thing: 'ask' as const,
      id,
      fields: { form, ...fields, position },
    }));
    return editsTo(
      changes,
      classId,
      wanted,
      askedIn(things, classId, form).map(({ id }: { id: AskId }) => ({ thing: 'ask' as const, id })),
    );
  }

  function whole(classId: ClassId, { parent: _parent, ...form }: Thing<'form'>): Form {
    const child = things.list(classId, 'form').find(({ parent }) => parent === form.id);
    const gone = things.deleted(classId, 'ask').filter(each => each.form === form.id);
    return {
      ...form,
      questions: askedIn(things, classId, form.id).map(asQuestion),
      takenOut: gone.map(({ goneAt: _goneAt, ...question }) => asQuestion(question)),
      checkIn: child ? whole(classId, child) : null,
    };
  }

  return {
    list: classId =>
      things
        .list(classId, 'form')
        .filter(({ parent }) => parent === null)
        .sort((one, other) => oldestFirst(written(classId, one.id), written(classId, other.id)))
        .map(form => whole(classId, form)),
    make(classId, { questions = [], ...settings }) {
      if (!settings.title.trim()) return null;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a form
      const id = newId() as FormId;
      const form = editsTo(changes, classId, [{ thing: 'form', id, fields: settings }], []);
      return { id, change: changes.add(classId, [...form, ...questionEdits(classId, id, questions)]) };
    },
    set: (classId, id, settings) =>
      settings.title !== undefined && !settings.title.trim() ? null : things.set(classId, 'form', id, settings),
    setQuestions: (classId, id, questions) => changes.add(classId, questionEdits(classId, id, questions)),
    remove: (classId, id) => things.remove(classId, 'form', id),
    replies: (classId, id) => things.list(classId, 'reply').filter(({ form }) => form === id),
  };
}
