// Students' tries at a quiz, what a teacher does to their answers, and Confirm, the only thing that turns a quiz's
// suggestions into scores. How answers are marked is the grades' (grades/quiz.ts): this keeps what it came to.
import { isSame, markKey, partKey } from './change.ts';
import type { Held, Json, MarkEdit, MarkState } from './change.ts';
import type { Changes } from './changes.ts';
import type { AssessmentId, ClassId, QuestionId, StudentId, TryId } from './ids.ts';
import { scoreIn } from './grades/marked.ts';
import { isWithheld } from './limits.ts';
import { whole } from './reads.ts';
import { editsOf } from './things.ts';
import type { Thing, Things } from './things.ts';
import { fieldIn } from './view.ts';
import type { Cell } from './work.ts';

/** One question of one try. */
interface Answer {
  readonly student: StudentId;
  readonly try: TryId;
  readonly question: QuestionId;
}

/** What a teacher gave an answer only they can mark. */
type Assessed = { readonly points: number } | { readonly level: number };
/** Points of their own in place of the key's, counted as right, or left out of this student's total. */
type Review = { readonly reason: 'changed' | 'answer'; readonly points: number } | { readonly reason: 'right' | 'out' };

/** What one try came to. */
type Marked = {
  readonly earned: number;
  readonly possible: number;
  /** By question. */
  readonly questions: Readonly<
    Record<string, { readonly earned: number; readonly result: string; readonly level?: number }>
  >;
};

/** A score to confirm. `from`: what its answers came to, when the teacher moved it from that first. */
export type Confirmed = Held & { readonly part: 'score' | 'level'; readonly from?: Json };

interface Confirming {
  readonly student: StudentId;
  /** The try that counts. */
  readonly try: TryId;
  readonly marked: Marked;
  /** The scores it suggests. */
  readonly scores: readonly Confirmed[];
}

type Remark = { readonly text: string; readonly onlyMe: boolean };

type How = 'confirm' | 'update';

export interface Tries {
  /** The first try first. One that is under way too: `sentAt` is null. */
  of(classId: ClassId, cell: Cell): readonly Thing<'try'>[];
  assess(classId: ClassId, answer: Answer, put: Assessed | null): string | null;
  review(classId: ClassId, answer: Answer, put: Review | null): string | null;
  remark(classId: ClassId, answer: Answer, put: Remark | null): string | null;
  /** Lets a student write again, though the quiz has closed: the try they haven't sent, or one more, empty. */
  reopen(classId: ClassId, cell: Cell): string;
  /** The day a student writes it, when it isn't the class's. Null: with the class. */
  writeOn(classId: ClassId, cell: Cell, day: string | null): string;
  /** confirm: scores for those with none. update: those Confirm wrote that have moved. Neither replaces one given by hand,
      or gives one to a student who is Missing or Excused. Null: there is nothing to do. */
  confirm(classId: ClassId, work: AssessmentId, rows: readonly Confirming[], how: How): string | null;
}

/** What a score comes to on work scored as the one to confirm is: points above 0 are Complete, and a Complete is no points.
    Null: no score. docs/decisions/2026-12-29-scores-when-the-scoring-changes.md */
function readAs({ part, put: asked }: Confirmed, put: Json | undefined): Json {
  if (part === 'level' || put === undefined || put === null) return put ?? null;
  const scoring = fieldIn(asked, 'complete') === undefined ? 'points' : 'complete';
  const { score, ownOutOf } = scoreIn({ scoring }, [{ part, put }]);
  return score === null ? null : { score, ownOutOf };
}

/** What confirming a score would do to what is there. new: there is none. moved: Confirm wrote the one there, and the answers
    have come to something else since. same: it reads as it would confirmed again, so it isn't written over. own: the teacher
    gave it by hand, and it stays. */
export function confirmOf({ parts }: Pick<MarkState, 'parts'>, score: Confirmed): 'new' | 'moved' | 'same' | 'own' {
  const key = partKey(score);
  const now = parts[key]?.put ?? null;
  const reads = (put: Json | undefined): Json => readAs(score, put);
  if (now === null || reads(now) === null) return 'new';
  const wrote = fieldIn(parts['wrote/']?.put, key);
  if (!isSame(now, fieldIn(wrote, 'put'))) return 'own';
  const isAsWritten = isSame(reads(fieldIn(wrote, 'from')), reads(score.from ?? score.put));
  return isAsWritten || isSame(reads(now), reads(score.put)) ? 'same' : 'moved';
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly newId: () => string;
}

class OpenTries implements Tries {
  readonly #changes: Changes;
  readonly #things: Things;
  readonly #newId: () => string;

  constructor({ changes, things, newId }: Needs) {
    this.#newId = newId;
    this.#changes = changes;
    this.#things = things;
  }

  of = (classId: ClassId, { student, work }: Cell): readonly Thing<'try'>[] =>
    this.#things
      .list(classId, 'try')
      .filter(each => each.student === student && each.work === work)
      .sort((one, other) => one.place - other.place);

  assess = (classId: ClassId, answer: Answer, put: Assessed | null) => this.#put(classId, answer, 'assessed', put);
  review = (classId: ClassId, answer: Answer, put: Review | null) => this.#put(classId, answer, 'review', put);
  remark = (classId: ClassId, answer: Answer, put: Remark | null) =>
    this.#put(classId, answer, 'remark', put?.text.trim() ? put : null);

  reopen(classId: ClassId, cell: Cell): string {
    const all = this.of(classId, cell);
    const open = all.find(({ sentAt }) => !sentAt);
    const place = Math.max(0, ...all.map(each => each.place)) + 1;
    const edits = open
      ? editsOf('try', open.id, { isReopened: true })
      : editsOf('try', this.#newId(), { here: true, ...cell, place, isReopened: true });
    return this.#changes.add(classId, edits);
  }

  writeOn = (classId: ClassId, cell: Cell, day: string | null): string =>
    this.#changes.add(classId, [{ ...cell, part: 'writeOn', put: day }]);

  confirm(classId: ClassId, work: AssessmentId, rows: readonly Confirming[], how: How): string | null {
    const edits = rows.flatMap(row => this.#confirmed(classId, work, row, how));
    return edits.length ? this.#changes.add(classId, edits) : null;
  }

  #put(classId: ClassId, { student, ...about }: Answer, part: 'assessed' | 'review' | 'remark', put: Json) {
    const work = this.#things.read(classId, 'try', about.try)?.work;
    return work ? this.#changes.add(classId, [{ student, work, part, ...about, put }]) : null;
  }

  /** The edits for one student. */
  #confirmed(classId: ClassId, work: AssessmentId, row: Confirming, how: How): readonly MarkEdit[] {
    const { student, scores } = row;
    const { earned, possible, questions } = row.marked;
    const mark = this.#changes.read(classId, markKey({ student, work }));
    if (isWithheld(mark)) return [];
    const wrote = whole(mark.parts['wrote/']?.put) ?? {};
    const takes = scores.filter(score => confirmOf(mark, score) === (how === 'confirm' ? 'new' : 'moved'));
    const had = mark.parts['quiz/']?.put;
    const quiz = { try: row.try, earned, possible, questions };
    const isDue = how === 'update' ? had !== undefined : had === undefined || takes.length > 0;
    const now = Object.fromEntries(
      takes.map(({ from, ...score }) => [partKey(score), { put: score.put, from: from ?? score.put }]),
    );
    const held: readonly Held[] = [
      ...takes.map(({ from: _from, ...score }) => score),
      ...(isDue && !isSame(had, quiz) ? [{ part: 'quiz' as const, put: quiz }] : []),
      ...(takes.length ? [{ part: 'wrote' as const, put: { ...wrote, ...now } }] : []),
    ];
    return held.map(each => ({ ...each, student, work }));
  }
}

export const openTries = (needs: Needs): Tries => new OpenTries(needs);
