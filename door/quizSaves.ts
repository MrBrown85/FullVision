// What marking a quiz saves, each by itself. None is a score but Confirm's. The rules are the callers' (quizGrading.ts,
// quizQuestions.ts, quizConfirm.ts in data-api/, which serve both layers); this only keeps.
import type { Fields } from '../data-api/check.ts';
import { fieldsOf, listOf, numberOf, textOf } from '../data-api/check.ts';
import type { AnswerNote } from '../data-api/quizMarks.ts';
import type { Json } from '../layer/change.ts';
import { isSame, markKey, partKey } from '../layer/change.ts';
import type { TryId } from '../layer/ids.ts';
import { isWithheld } from '../layer/limits.ts';
import type { Confirmed } from '../layer/tries.ts';
import { confirmOf } from '../layer/tries.ts';
import { fieldIn } from '../layer/view.ts';
import { quizAsk } from '../shared/quiz-ask.ts';
import { noteChoice } from './changes.ts';
import type { AssessmentId, ClassId, StudentId, AttemptId, QuestionId } from './ids.ts';
import { toCompetencyId, toStudentId } from './ids.ts';
import type { Cell, LevelNumber } from './marks.ts';
import { layer } from './parts.ts';
import { turnBack } from './pressed.ts';
import { readToReturn } from './returns.ts';
import { holdsGrades } from './standing.ts';

/** One answer: whose try, and which question. */
export interface AnswerAt {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly attemptId: AttemptId;
  readonly questionId: QuestionId;
}

export interface QuestionAt {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly questionId: QuestionId;
}

/** changed: points of this student's own. answer: points for the answer, whoever gave it. out: it doesn't count for them. */
export type Reason = 'changed' | 'answer' | 'out';

type Tries = ReturnType<typeof layer>['tries'];

type Answer = Parameters<Tries['assess']>[1];

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the id door/quizModel.ts gave the page
const toTryId = (id: unknown): TryId => textOf(id) as TryId;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- it came from the layer, as plain data
const toJson = (put: unknown): Json => put as Json;

/** Null: the try isn't here. */
function answerOf({ classId, attemptId, questionId }: AnswerAt): Answer | null {
  const id = toTryId(attemptId);
  const student = layer().things.read(classId, 'try', id)?.student;
  return student ? { student, try: id, question: questionId } : null;
}

const onAnswer = (at: AnswerAt, keep: (tries: Tries, answer: Answer) => unknown): unknown => {
  const answer = answerOf(at);
  return answer && keep(layer().tries, answer);
};

/** Points for an answer the key can't mark, or null. */
export const keepPoints = (at: AnswerAt, points: number | null): unknown =>
  onAnswer(at, (tries, answer) => tries.assess(at.classId, answer, points === null ? null : { points }));

export const keepLevel = (at: AnswerAt, level: LevelNumber | null): unknown =>
  onAnswer(at, (tries, answer) => tries.assess(at.classId, answer, level === null ? null : { level }));

export function keepReview(at: AnswerAt, reason: Reason | null, points: number | null): unknown {
  const put = reason === 'changed' || reason === 'answer' ? { reason, points: points ?? 0 } : reason && { reason };
  return onAnswer(at, (tries, answer) => tries.review(at.classId, answer, put));
}

export const keepNote = (at: AnswerAt, { text, onlyMe }: AnswerNote): unknown =>
  onAnswer(at, (tries, answer) => tries.remark(at.classId, answer, { text: text.trim(), onlyMe }));

const placeOf = ({ studentId, assessmentId }: Cell) => ({ student: studentId, work: assessmentId });

export const keepReopened = (cell: Cell): unknown => layer().tries.reopen(cell.classId, placeOf(cell));

/** Nobody can send fixes after this. */
export const keepShown = (classId: ClassId, assessmentId: AssessmentId): unknown =>
  layer().work.set(classId, assessmentId, { fixesClosed: layer().today(classId) });

export const keepDay = (cell: Cell, day: string | null): unknown =>
  layer().tries.writeOn(cell.classId, placeOf(cell), day);

const MOST_ACCEPTED = 50;

/** Whether an answer is one of the key's too. */
export function keepAccepted({ classId, questionId }: QuestionAt, form: unknown, isOn: boolean): unknown {
  const { things } = layer();
  const answer = things.read(classId, 'question', questionId)?.answer ?? {};
  const now = toJson(form);
  const others = listOf(answer['accepted'])
    .map(toJson)
    .filter(each => !isSame(each, now));
  if (isOn && others.length >= MOST_ACCEPTED) return null;
  const accepted = isOn ? [...others, now] : others;
  return things.set(classId, 'question', questionId, { answer: { ...answer, accepted } });
}

export const keepForEveryone = ({ classId, questionId }: QuestionAt, to: 'full_points' | 'dropped' | null): unknown =>
  layer().things.set(classId, 'question', questionId, { forEveryone: to });

/* ── Confirm ──────────────────────────────────────────────────── */

/** The scores a row would write. */
function scoresIn(row: Fields, isComplete: boolean): readonly Confirmed[] {
  const points = numberOf(row['points']);
  if (points !== null) {
    const put = isComplete ? { complete: points > 0 } : { points, outOf: numberOf(row['outOf']) };
    return [{ part: 'score', put }];
  }
  return listOf(row['levels'])
    .map(fieldsOf)
    .map(({ tagId, level, mod, suggested }) => ({
      part: 'level',
      competency: toCompetencyId(tagId),
      put: { level: Number(level), sign: Number(mod) },
      from: { level: Number(suggested), sign: 0 },
    }));
}

/** `now`: the score it replaces, if it does. */
function cellOf(row: Fields, score: Confirmed, now: Json | undefined): Fields {
  const isIn = (put: Json | undefined, name: string) => numberOf(fieldIn(put, name));
  const pointsIn = (put: Json | undefined) =>
    typeof fieldIn(put, 'complete') === 'boolean' ? Number(fieldIn(put, 'complete')) : isIn(put, 'points');
  const isLevel = score.part === 'level';
  return {
    sid: row['sid'],
    key: score.competency ?? 'points',
    level: isIn(score.put, 'level'),
    mod: isIn(score.put, 'sign'),
    points: pointsIn(score.put),
    want: { outOf: isIn(score.put, 'outOf') },
    replaces:
      now === undefined
        ? null
        : { score: isLevel ? isIn(now, 'level') : pointsIn(now), mod: isLevel ? isIn(now, 'sign') : 0 },
    put: score,
  };
}

interface Planned {
  readonly cells: readonly Fields[];
  readonly kept: number;
  /** Its marks are to be kept, with a score or without. */
  readonly isDue: boolean;
}

function plannedFor(classId: ClassId, assessmentId: AssessmentId, row: Fields): Planned {
  const mark = layer().changes.read(classId, markKey({ student: toStudentId(row['sid']), work: assessmentId }));
  const isComplete = layer().work.read(classId, assessmentId)?.scoring === 'complete';
  const scores = scoresIn(row, isComplete).map(score => ({ score, would: confirmOf(mark, score) }));
  const cells = scores
    .filter(({ would }) => would === 'new' || would === 'moved')
    .map(({ score, would }) => cellOf(row, score, would === 'moved' ? mark.parts[partKey(score)]?.put : undefined));
  const waits =
    Number(row['waiting']) > 0 ||
    Object.values(fieldsOf(fieldsOf(row['marked'])['questions'])).some(each => fieldsOf(each)['result'] === 'waiting');
  const isSettled = scores.length > 0 && scores.every(({ would }) => would === 'same');
  return {
    cells,
    kept: scores.filter(({ would }) => would === 'own').length,
    isDue: Boolean(row['attemptId'] && row['marked']) && (cells.length > 0 || (!waits && (!row['prior'] || isSettled))),
  };
}

const sum = (numbers: readonly number[]): number => numbers.reduce((all, each) => all + each, 0);

export function planFor(classId: ClassId, assessmentId: AssessmentId, rows: readonly Fields[]): Fields {
  const isLocked = ({ sid }: Fields): boolean =>
    isWithheld(layer().changes.read(classId, markKey({ student: toStudentId(sid), work: assessmentId })));
  const open = rows.filter(row => !isLocked(row));
  const all = open.map(row => ({ row, ...plannedFor(classId, assessmentId, row) }));
  const work = layer().work.read(classId, assessmentId);
  const plan = {
    cells: all.flatMap(({ cells }) => cells),
    points: work?.scoring !== 'levels',
    students: all.filter(({ cells }) => cells.length).length,
    replaced: all.flatMap(({ cells }) => cells).filter(({ replaces }) => replaces).length,
    kept: sum(all.map(({ kept }) => kept)),
    locked: rows.length - open.length,
    waiting: sum(open.map(({ waiting }) => Number(waiting))),
  };
  return {
    ...plan,
    marks: all
      .filter(({ isDue }) => isDue)
      .map(({ row }) => ({ sid: row['sid'], try: row['attemptId'], marked: row['marked'] })),
    ask: quizAsk(work?.title ?? '', plan, holdsGrades(classId)),
  };
}

type Confirming = Parameters<Tries['confirm']>[2][number];

/** Writes a plan in one change. Answers how many scores it wrote, and what `undoPlan` takes back. */
export function keepPlan(classId: ClassId, assessmentId: AssessmentId, plan: Fields, how: 'confirm' | 'update') {
  const cells = listOf(plan['cells']).map(fieldsOf);
  const rows = listOf(plan['marks'])
    .map(fieldsOf)
    .map(({ sid, try: counted, marked }): Confirming => ({
      student: toStudentId(sid),
      try: toTryId(counted),
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- as layer/grades/quiz.ts marked it
      marked: marked as Confirming['marked'],
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- cellOf put it there
      scores: cells.filter(cell => cell['sid'] === sid).map(({ put }) => put as Confirmed),
    }));
  return { count: cells.length, work: layer().tries.confirm(classId, assessmentId, rows, how) };
}

/** Puts every score back as it was. One scored again since stays. */
export function undoPlan(_classId: ClassId, _assessmentId: AssessmentId, work: unknown): void {
  turnBack(typeof work === 'string' ? [work] : []);
  noteChoice();
}

/** Those of these whose grade a Return would give. */
export const draftsToReturn = (
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
): readonly StudentId[] => readToReturn(classId, assessmentId, studentIds)?.students ?? [];
