// A quiz given to a copy of its piece: its settings, its questions and their pictures, with ids of their own.
import type { Json } from '../layer/change.ts';
import { whole } from '../layer/reads.ts';
import type { AssessmentId, ClassId, CompetencyId, LinkedTagId } from './ids.ts';
import { toCompetencyId, toLinkedTagId } from './ids.ts';
import { matchTags } from './matching.ts';
import { layer } from './parts.ts';

interface Place {
  readonly classId: ClassId;
  readonly id: AssessmentId;
}
type Questions = ReturnType<ReturnType<typeof layer>['work']['questions']>;
type Question = Questions['questions'][number];

/** Another id for the same kind of thing. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for what the old one was for
const newId = <T extends string>(_old: T): T => crypto.randomUUID() as string as T;

function pictureOf({ body }: Question): Json {
  return whole(body)?.['picture'] ?? null;
}

/** Copies a question's picture. Null when it has none, or it can't be had. */
async function copyPicture(from: Place, to: Place, question: Question): Promise<string | null> {
  const { changes, handouts, things } = layer();
  const asked = pictureOf(question);
  const file = things.list(from.classId, 'file').find(({ id }) => id === asked);
  if (!file) return null;
  const copy = await handouts.copied(from.classId, [file], { classId: to.classId, work: to.id }).catch(() => null);
  if (!copy) return null;
  changes.add(to.classId, copy.edits);
  return copy.ids.get(file.id) ?? null;
}

/** Answers with how many questions count toward no competency there, or null for work with no quiz. `tagIds`: those the
    copy is about. */
export async function copyQuiz(from: Place, to: Place, tagIds: readonly LinkedTagId[]): Promise<number | null> {
  const { work } = layer();
  const quiz = work.read(from.classId, from.id)?.quiz;
  if (!quiz || !layer().things.read(to.classId, 'class', to.classId)?.studentPage) return null;
  const { questions, passages } = work.questions(from.classId, from.id);
  const passageIds = new Map(passages.map(({ id }) => [id, newId(id)]));
  const there = (competency: CompetencyId): CompetencyId | null => {
    const id = toLinkedTagId(competency);
    const [match] = from.classId === to.classId ? [id] : matchTags(from.classId, to.classId, [id]).ids;
    return match && tagIds.includes(match) ? toCompetencyId(match) : null;
  };
  const copied: Question[] = [];
  for (const question of questions) {
    const picture = pictureOf(question) === null ? null : await copyPicture(from, to, question);
    copied.push({
      ...question,
      id: newId(question.id),
      passage: question.passage && (passageIds.get(question.passage) ?? null),
      competency: question.competency && there(question.competency),
      body: question.body && { ...question.body, ...(pictureOf(question) !== null && { picture }) },
    });
  }
  const ownPassages = passages.map(passage => ({ ...passage, id: passageIds.get(passage.id) ?? passage.id }));
  work.set(to.classId, to.id, { quiz }, { questions: copied, passages: ownPassages });
  return questions.filter(({ competency }, at) => competency && !copied[at]?.competency).length;
}
