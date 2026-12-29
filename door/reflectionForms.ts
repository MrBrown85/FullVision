// A reflection as the layer keeps it, and as the screens have it.
import { oneOf, textOf } from '../data-api/check.ts';
import type { ReflectQuestion } from '../data-api/reflectQuestions.ts';
import { questionOf, toRow } from '../data-api/reflectQuestions.ts';
import type { AskId } from '../layer/ids.ts';
import { Questionnaires } from '../shared/questionnaires.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

type Forms = ReturnType<typeof layer>['forms'];
export type Form = ReturnType<Forms['list']>[number];
export type NewQuestion = Parameters<Forms['setQuestions']>[2][number];

export const formIn = (classId: ClassId, id: string): Form | null =>
  layer()
    .forms.list(classId)
    .flatMap(form => [form, ...(form.checkIn ? [form.checkIn] : [])])
    .find(form => form.id === id) ?? null;

/** What a teacher reads of when students have it, on the class's own day. */
export const statusOf = (classId: ClassId, { isOn, opens, closes }: Pick<Form, 'isOn' | 'opens' | 'closes'>) =>
  Questionnaires.status({ is_on: isOn, opens_on: opens, closes_on: closes }, layer().today(classId));

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a question
const newAskId = (): AskId => crypto.randomUUID() as string as AskId;
type Kind = NewQuestion['kind'];
const KINDS = [
  'text',
  'short_set',
  'scale4',
  'choice',
  'goal_status',
  'core_pick',
  'rating',
  'date',
  'ranking',
  'likert',
  'section',
] as const satisfies readonly Kind[];

/** A question as it is told of outside the layer: a ready-made one's, or the builder's. */
interface Told {
  readonly id?: string;
  readonly prompt?: string;
  readonly kind?: string;
  readonly core_ids?: readonly string[] | null;
  readonly repeated_key?: string | null;
  readonly teacher_only?: boolean;
  readonly options?: unknown;
  readonly prompt_translations?: unknown;
}
/** Plain data, as it goes to the server. */
const plain = (value: unknown): NonNullable<NewQuestion['options']> =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- JSON.parse of what JSON.stringify wrote is plain data
  JSON.parse(JSON.stringify(value ?? {})) as NonNullable<NewQuestion['options']>;

const toKept = ({
  id,
  prompt,
  kind,
  core_ids: cores,
  repeated_key: repeated,
  teacher_only: isPrivate,
  ...more
}: Told): NewQuestion => ({
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the id the layer gave it
  id: id ? (id as string as AskId) : newAskId(),
  words: textOf(prompt),
  kind: oneOf(kind, KINDS) ?? 'text',
  options: plain(more.options),
  cores: [...(cores ?? [])],
  repeated: repeated ?? null,
  isPrivate: isPrivate === true,
  translations: plain(more.prompt_translations),
});

export const questionShown = ({
  id,
  words,
  kind,
  options,
  cores,
  isPrivate,
}: Form['questions'][number]): ReflectQuestion =>
  questionOf({ id, prompt: words, kind, options, core_ids: cores, teacher_only: isPrivate });

/** One the builder made. One it had already keeps its translations. */
export function questionKept(question: ReflectQuestion, had: Form | null): NewQuestion {
  const was = had?.questions.find(({ id }) => id === question.id);
  const kept = toKept(toRow(question));
  return was ? { ...kept, translations: was.translations } : kept;
}

/** The same questions, for another form. */
export const copied = ({ questions }: Form): readonly NewQuestion[] =>
  questions.map(question => ({ ...question, id: newAskId() }));

/** A ready-made reflection, whole. */
export function fromTemplate(id: string) {
  const ready = Questionnaires.template(id);
  if (!ready) return null;
  return {
    title: ready.title || 'Reflection',
    about: ready.theme ?? null,
    familyWords: ready.myed_comment ?? null,
    template: id,
    questions: ready.questions.map((question: Told) => toKept({ ...question, id: '' })),
  };
}
