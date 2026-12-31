// What one student sent in the class's reflections, in the shape the shared rules read (shared/student-voice.ts).
import { StudentVoice } from '../shared/student-voice.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import type { Form } from './reflectionForms.ts';

type Entry = Parameters<typeof StudentVoice.profile>[0][number];
type Item = Entry['items'][number];
type Answers = Readonly<Record<string, NonNullable<Item['v']>>>;

/** Every question asked now, blank ones too, then each taken out since that they had answered. */
function itemsOf({ questions, takenOut }: Form, answers: Answers): Item[] {
  const itemOf = ({ id, words, kind, options, cores, repeated, isPrivate }: Form['questions'][number]): Item => ({
    q: {
      id,
      prompt: words,
      kind,
      options: { ...options },
      core_ids: [...cores],
      repeated_key: repeated,
      teacher_only: isPrivate,
    },
    v: answers[id] && StudentVoice.hasAnswer(answers[id]) ? answers[id] : null,
  });
  return [...questions.map(itemOf), ...takenOut.map(itemOf).filter(({ v }) => v)];
}

/** A Goal Check-In is of its reflection's report. */
const entriesIn = (classId: ClassId, student: StudentId, form: Form, period: number | null): readonly Entry[] => [
  ...layer()
    .forms.replies(classId, form.id)
    .filter(reply => reply.student === student)
    .map(({ id, answers, sentAt }) => ({
      qid: form.id,
      rid: id,
      kind: form.kind,
      title: form.title,
      theme: form.about ?? '',
      report_period: form.report,
      period,
      at: sentAt,
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the server's own functions make this shape
      items: itemsOf(form, (answers ?? {}) as Answers),
    })),
  ...(form.checkIn ? entriesIn(classId, student, form.checkIn, form.checkIn.report ?? period) : []),
];

/** The newest first. */
export const entriesOf = (classId: ClassId, student: StudentId): Entry[] =>
  layer()
    .forms.list(classId)
    .flatMap(form => entriesIn(classId, student, form, form.report))
    .sort((one, other) => String(other.at).localeCompare(String(one.at)));
