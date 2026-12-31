// What every quiz screen asks of a class: the quiz with each student's tries, how they are marked and what they suggest.
// layer/grades/ marks them. The screens read a quiz as today's shared/quiz-model.ts lays one out, so one set of files
// (data-api/quizzes.ts and those beside it) serves both layers.
import type { Fields } from '../data-api/check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from '../data-api/check.ts';
import type { Held, Json, MarkState } from '../layer/change.ts';
import { isSame, markKey, partKey } from '../layer/change.ts';
import { quizFor } from '../layer/grades/for-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import type { Quiz, Try, TryMark } from '../layer/grades/quiz.ts';
import { markTry } from '../layer/grades/quiz.ts';
import { scoreIn } from '../layer/grades/marked.ts';
import { suggest } from '../layer/grades/quiz-scores.ts';
import { pointsPercent } from '../layer/grades/scale.ts';
import { percentText, pointsText } from '../layer/grades/words.ts';
import type { TryId } from '../layer/ids.ts';
import { isWithheld } from '../layer/limits.ts';
import { amount, text } from '../layer/reads.ts';
import { fieldIn } from '../layer/view.ts';
import { displayNameFirst, displayNameWithLast, formatShortDate } from '../shared/data-utilities.ts';
import { classGrades } from './classGrades.ts';
import { readToday } from './classObservations.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId, toClassId, toStudentId } from './ids.ts';
import type { Cell } from './marks.ts';
import { layer } from './parts.ts';
import { readQuizCompetencies } from './quizMaking.ts';
import { answersWaitFor } from './returnWords.ts';
import { markOn } from './separate.ts';
import { standOf } from './standing.ts';
import { rowsByName } from './students.ts';

export type QuizScoring = 'levels' | 'points' | 'complete';

/** A level the teacher moved before confirming, by "student|competency". */
export type Moved = Readonly<Record<string, { readonly level: number; readonly mod: number }>>;

type Student = ReturnType<typeof rowsByName>[number];

type Asked = ReturnType<ReturnType<typeof layer>['work']['questions']>['questions'][number];

type Sent = ReturnType<ReturnType<typeof layer>['tries']['of']>[number];

/* ── A question and a try, as the screens read them ───────────── */

export const questionOf = ({ id, competency, passage, isMultiple, answer, forEveryone, ...rest }: Asked) => ({
  ...rest,
  id,
  tag_id: competency,
  passage_id: passage,
  multiple: isMultiple,
  key: answer ?? {},
  for_everyone: forEveryone,
});

const ofTry = ({ parts }: Pick<MarkState, 'parts'>, id: TryId): readonly Held[] =>
  Object.values(parts).filter(held => held.try === id);

const putOn = (held: readonly Held[], part: Held['part'], question: string): Json | undefined =>
  held.find(each => each.part === part && each.question === question)?.put;

export function tryRow(sent: Sent, mark: MarkState): Fields {
  const held = ofTry(mark, sent.id);
  const reviewed = new Set(held.flatMap(({ part, question }) => (part === 'assessed' || !question ? [] : [question])));
  return {
    attempt_id: sent.id,
    try: sent.place,
    started_at: sent.startedAt,
    sent_at: sent.sentAt,
    answers: Object.entries(sent.answers ?? {}).map(([id, answer]) => ({
      question_id: id,
      answer,
      given_points: amount(fieldIn(putOn(held, 'assessed', id), 'points')),
      given_level: amount(fieldIn(putOn(held, 'assessed', id), 'level')),
      before_change: sent.changed.includes(id),
    })),
    fixes: Object.entries(sent.fixes ?? {}).map(([id, fix]) => ({ ...fieldsOf(fix), question_id: id })),
    reviews: [...reviewed].map(id => {
      const [review, remark] = [putOn(held, 'review', id), putOn(held, 'remark', id)];
      return {
        question_id: id,
        reason: fieldIn(review, 'reason') ?? null,
        points: amount(fieldIn(review, 'points')),
        note: text(fieldIn(remark, 'text')),
        note_only_me: fieldIn(remark, 'onlyMe') === true,
      };
    }),
  };
}

const marksOf = ({ earned, possible, questions }: Pick<TryMark, 'earned' | 'possible' | 'questions'>) => ({
  earned,
  possible,
  questions,
});

/** One try as it is marked. */
const markedOf = (marked: TryMark, all: readonly Sent[]) => ({
  attempt_id: marked.try,
  try: all.find(({ id }) => id === marked.try)?.place,
  ...marksOf(marked),
  fixed: Object.fromEntries(Object.entries(marked.fixed).map(([id, isBack]) => [id, isBack ? 'back' : 'not_right'])),
  waiting: marked.waiting,
  blank: marked.blank,
});

/* ── What the tries suggest ───────────────────────────────────── */

type Suggestion = ReturnType<typeof suggest>;

const STATES = { not_sent: 'not_sent', waiting: 'waiting', none: 'none', too_few: 'too_few', scored: 'level' } as const;

const competencyRow = ({ competency, state, level, points, levels }: Suggestion['competencies'][number]) => ({
  tagId: competency,
  state: STATES[state],
  level,
  earned: points?.earned ?? 0,
  possible: points?.possible ?? 0,
  levels,
  fromPoints: points !== null,
});

function suggestedOf(suggestion: Suggestion, all: readonly Sent[]) {
  const { counted, state, scores } = suggestion;
  const tries = suggestion.tries.map(marked => markedOf(marked, all));
  const put = scores.find(({ part }) => part === 'score')?.put;
  const complete = fieldIn(put, 'complete');
  return {
    tries,
    counted: tries.find(({ attempt_id: id }) => id === counted?.try) ?? null,
    waiting: suggestion.waiting,
    marked: counted && marksOf(counted),
    score: typeof complete === 'boolean' ? Number(complete) : amount(fieldIn(put, 'points')),
    outOf: amount(fieldIn(put, 'outOf')),
    complete: typeof complete === 'boolean' ? complete : null,
    total: { earned: counted?.earned ?? 0, possible: counted?.possible ?? 0, state: STATES[state] },
  };
}

/* ── A student ────────────────────────────────────────────────── */

const STATUSES = { missing: 'NS', excused: 'EXC', late: 'LATE' } as const;

/** A level given on a competency, or null. */
function levelHeld({ parts }: MarkState, competency: string) {
  const put = parts[partKey({ part: 'level', competency })]?.put;
  const level = amount(fieldIn(put, 'level'));
  return level ? { level, mod: amount(fieldIn(put, 'sign')) ?? 0 } : null;
}

function scoreHeld({ parts }: MarkState, { piece }: Quiz) {
  const { score: value, ownOutOf: outOf } = scoreIn(piece, Object.values(parts));
  return value === null ? null : { value, outOf };
}

function studentRow(classId: ClassId, assessmentId: AssessmentId, quiz: Quiz, moved: Moved | null, student: Student) {
  const { changes, tries } = layer();
  const cell = { student: student.id, work: assessmentId };
  const mark = changes.read(classId, markKey(cell));
  const all = tries.of(classId, cell);
  const suggestion = suggest(quiz, all, mark);
  const sug = suggestedOf(suggestion, all);
  const open = all.find(({ sentAt }) => !sentAt);
  const confirmed = mark.parts['quiz/']?.put;
  const status = oneOf(mark.parts['status/']?.put, ['missing', 'excused', 'late']);
  return {
    sid: student.id,
    name: displayNameWithLast(student),
    first: displayNameFirst(student),
    status: status && STATUSES[status],
    locked: isWithheld(mark),
    row: {
      tries: all.filter(({ sentAt }) => sentAt).map(each => tryRow(each, mark)),
      in_progress: Boolean(open?.startedAt),
      reopened: open?.isReopened === true,
    },
    sug,
    cells: suggestion.competencies.map(competencyRow).map(row => {
      const suggested = row.state === 'level' ? { level: row.level, mod: 0 } : null;
      const shown = moved?.[`${student.id}|${row.tagId}`] ?? suggested;
      return { ...row, held: levelHeld(mark, row.tagId), suggested, shown };
    }),
    heldPoints: scoreHeld(mark, quiz),
    confirmed: confirmed ? { attempt_id: fieldIn(confirmed, 'try'), marked: confirmed } : null,
    changedSince:
      confirmed !== undefined &&
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- plain data, as Confirm keeps it (layer/tries.ts)
      !isSame(confirmed, { try: suggestion.counted?.try, ...sug.marked } as unknown as Json),
  };
}

/* ── The quiz ─────────────────────────────────────────────────── */

export const settingsOf = (
  { corrections, ...quiz }: NonNullable<ReturnType<typeof settingsIn>>,
  fixesClosed: string | null,
) => ({
  tries: quiz.tries,
  counts: quiz.counts,
  shows: quiz.shows,
  corrections: corrections === 'nothing' ? 'none' : corrections,
  fixes_closed_at: fixesClosed,
});

const settingsIn = (classId: ClassId, id: AssessmentId) => layer().work.read(classId, id)?.quiz;

function quizOn(classId: ClassId, id: AssessmentId): { readonly grades: Grades; readonly quiz: Quiz } | null {
  const grades = classGrades(classId);
  const quiz = grades && quizFor(grades, layer().work, classId, id);
  return quiz ? { grades, quiz } : null;
}

/** Null for an assessment with no quiz, or not given out yet. `moved`: levels the teacher moved before confirming. */
export function modelOf(classId: ClassId, assessmentId: AssessmentId, moved: Moved | null = null): Fields | null {
  const work = layer().work.read(classId, assessmentId);
  const on = work?.quiz && !work.isDraft ? quizOn(classId, assessmentId) : null;
  if (!work?.quiz || !on) return null;
  const { quiz } = on;
  const students = rowsByName(classId, 'lastName').map(student =>
    studentRow(classId, assessmentId, quiz, moved, student),
  );
  const { questions } = layer().work.questions(classId, assessmentId);
  const isSent = ({ status, sug }: (typeof students)[number]) => status !== 'EXC' && sug.tries.length > 0;
  return {
    cid: classId,
    aid: assessmentId,
    a: { title: work.title, scoring: work.scoring },
    points: work.scoring !== 'levels',
    quiz: settingsOf(work.quiz, work.fixesClosed),
    questions: questions.map(questionOf),
    tags: readQuizCompetencies(classId, work.competencies),
    students,
    sent: students.filter(isSent).length,
    toAssess: students
      .filter(isSent)
      .flatMap(({ sug }) => sug.tries)
      .reduce((sum, { waiting }) => sum + waiting, 0),
  };
}

export const scoringOf = (model: Fields): 'levels' | 'points' | 'complete' =>
  oneOf(fieldsOf(model['a'])['scoring'], ['levels', 'points', 'complete']) ?? 'points';

const placeOf = (model: Fields) => [toClassId(model['cid']), toAssessmentId(model['aid'])] as const;

export const passagesOf = (model: Fields): readonly Fields[] =>
  layer()
    .work.questions(...placeOf(model))
    .passages.map(({ id, title, words }) => ({ id, title, text: words }));

/* ── One try by itself ────────────────────────────────────────── */

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- it came from the layer, or is plain data made on the page
const toJson = (put: unknown): Json => put as Json;

/** A try as `tryRow` has it, for layer/grades/ to mark. */
function backOf(sent: Fields): { readonly sent: Try; readonly parts: MarkState['parts'] } {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the id tryRow gave it, or none
  const id = textOf(sent['attempt_id']) as TryId;
  const answers = listOf(sent['answers']).map(fieldsOf);
  const about = (each: Fields) => ({ try: id, question: textOf(each['question_id']) });
  const held: Held[] = [
    ...answers.flatMap(each => {
      const [points, level] = [numberOf(each['given_points']), numberOf(each['given_level'])];
      const put = points !== null ? { points } : level === null ? null : { level };
      return put ? [{ part: 'assessed' as const, ...about(each), put }] : [];
    }),
    ...listOf(sent['reviews'])
      .map(fieldsOf)
      .filter(({ reason }) => reason)
      .map(each => ({
        part: 'review' as const,
        ...about(each),
        put: { reason: textOf(each['reason']), ...(each['points'] !== null && { points: toJson(each['points']) }) },
      })),
  ];
  const by = (rows: readonly Fields[], put: (row: Fields) => unknown) =>
    Object.fromEntries(rows.map(row => [textOf(row['question_id']), toJson(put(row))]));
  const fixes = listOf(sent['fixes']).map(fieldsOf);
  return {
    sent: {
      id,
      place: 1,
      answers: by(answers, ({ answer }) => answer),
      fixes: by(fixes, ({ answer, why }) => ({ answer, why })),
      sentAt: 'now',
    },
    parts: Object.fromEntries(held.map(each => [partKey(each), each])),
  };
}

/** One answer's points say no level. */
const NO_SCALE: Quiz['scale'] = { starts: [], percents: [] };

/** How a question marks an answer when it isn't dropped or given to everyone. */
export function plainMark(question: Fields, given: Fields): Fields {
  const { sent, parts } = backOf(given);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- questionOf's own, back as it was
  const { key: answer, ...asked } = question as unknown as Asked & { readonly key: Asked['answer'] };
  const quiz: Quiz = {
    settings: { tries: 1, counts: 'latest', corrections: null },
    questions: [{ ...asked, competency: null, answer, forEveryone: null }],
    piece: { scoring: 'points', outOf: 0, competencies: [] },
    scale: NO_SCALE,
  };
  return fieldsOf(markTry(quiz, sent, { parts }).questions[asked.id]);
}

/** What each competency comes to on one try, as if it were the only one sent. */
export function aloneOn(model: Fields, given: Fields): readonly Fields[] {
  const on = quizOn(...placeOf(model));
  if (!on) return [];
  const { sent, parts } = backOf(given);
  const quiz: Quiz = { ...on.quiz, settings: { ...on.quiz.settings, tries: 1 } };
  return suggest(quiz, [sent], { parts }).competencies.map(competencyRow);
}

/* ── Points, and where a grade stands ─────────────────────────── */

/** "8", "10", "80%" and "8 / 10 · 80%", out of the student's own total, or of `total`. */
export function pointsRead(model: Fields, studentId: unknown, points: number, total?: number | null) {
  const on = quizOn(...placeOf(model));
  const student = toStudentId(studentId);
  const piece = on?.grades.of.work.find(({ id }) => id === model['aid']);
  const own = total === undefined && piece ? on?.grades.pointsOn(student, piece)?.possible : total;
  const all = own || piece?.outOf || 100;
  const percent = percentText(pointsPercent(points, all));
  const [score, outOf] = [pointsText(points), pointsText(all)];
  return { score, outOf, percent, text: `${score} / ${outOf} · ${percent}` };
}

export const standsAt = (cell: Cell): 'draft' | 'returned' | null => standOf(cell);

/* ── A day of their own to write it ───────────────────────────── */

export const takesLater = (_classId: ClassId): boolean => true;

/** '' for none, and for one marked Missing or Excused. */
export function laterDayOf(cell: Cell): string {
  const mark = markOn(cell);
  return isWithheld(mark) ? '' : text(mark.parts['writeOn/']?.put);
}

/** "Writes Dec 9" */
export const laterWord = (classId: ClassId, day: string): string =>
  `Writes ${formatShortDate(day, readToday(classId))}`;

/** Who the right answers wait for. */
export const waitsForIn = (classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] =>
  answersWaitFor(classId, assessmentId);
