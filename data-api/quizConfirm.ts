// Confirm: the only thing that turns a quiz's suggestions into scores. And Update, for a score Confirm wrote whose
// suggestion has moved since: a new key, a drop, other points, a better try. What each writes, and never writes, is
// shared/grader.ts's (quizConfirmPlan, confirmQuiz). A level or score the teacher gave by hand is never replaced.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from './ids.ts';
import { toCompetencyId, toStudentId } from './ids.ts';
import { formatPoints, scoreLevelText } from '../shared/constants.ts';
import type { Moved } from './quizModel.ts';
import { modelOf as modelFor, pointsRead, scoringOf, standsAt } from './quizModel.ts';
import { draftsToReturn, keepPlan, planFor, undoPlan } from './quizSaves.ts';
import { returnGrades } from './returns.ts';
import { holdsGrades } from './waiting.ts';

/** A suggested level the teacher moved before confirming it. */
export interface QuizStep {
  readonly studentId: StudentId;
  readonly competencyId: CompetencyId;
  /** 0 to 9, Emerging to Extending with + and −. */
  readonly at: number;
}

const STEPS = [
  [1, 0],
  [1, 1],
  [2, -1],
  [2, 0],
  [2, 1],
  [3, -1],
  [3, 0],
  [3, 1],
  [4, -1],
  [4, 0],
] as const;

export const LAST_STEP = STEPS.length - 1;

/** Where a plain level is among the steps, and what a step reads as. */
export const stepOf = (level: number): number => STEPS.findIndex(([each, mod]) => each === level && mod === 0);
export const stepRead = (at: number) => {
  const [level, mod] = STEPS[at] ?? STEPS[0];
  return { level, words: scoreLevelText(level, mod) };
};

const keyOf = ({ studentId, competencyId, at }: QuizStep): string => [studentId, competencyId, at].join('|');

/** The quiz's model with those levels in place of their suggestions. */
function modelOf(classId: ClassId, assessmentId: AssessmentId, steps: readonly string[]): Fields | null {
  const moved: Moved = Object.fromEntries(
    steps.map(step => {
      const [studentId = '', competencyId = '', at] = step.split('|');
      const [level, mod] = STEPS[Number(at)] ?? STEPS[0];
      return [`${studentId}|${competencyId}`, { level, mod }];
    }),
  );
  return modelFor(classId, assessmentId, moved);
}

/** A confirmed score, and what its answers come to now. */
export interface QuizMove {
  readonly studentId: StudentId;
  readonly first: string;
  /** Null for a score on the whole quiz. */
  readonly competencyId: CompetencyId | null;
  /** '' for the whole quiz. */
  readonly competency: string;
  readonly from: string;
  readonly to: string;
  /** "8 / 10", on a quiz scored by points. */
  readonly toFigure: string;
}

interface ConfirmAsk {
  readonly students: number;
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

export interface QuizPlan {
  /** What Confirm would write. Null for nothing. */
  readonly confirm: ConfirmAsk | null;
  readonly moves: readonly QuizMove[];
  /** Whose confirmed score has moved, or whose marks have. */
  readonly changed: readonly StudentId[];
  /** Who an Update and Return would return: every draft waiting on this quiz too. */
  readonly returning: number;
  /** Students see a grade only once it is returned. */
  readonly holds: boolean;
}

/** What Confirm would confirm: a row for each student who sent it. A changed level goes in its place. A student with an
    answer still waiting is left out whole. */
const confirmRows = (model: Fields): Fields[] =>
  listOf(model['students']).flatMap(each => {
    const { sid, sug, cells, confirmed } = fieldsOf(each);
    const { tries, waiting, counted, marked, score, outOf } = fieldsOf(sug);
    if (!listOf(tries).length) return [];
    const isWaiting = (numberOf(waiting) ?? 0) > 0;
    const levels = listOf(cells)
      .map(fieldsOf)
      .filter(({ state }) => state === 'level' && !isWaiting)
      .map(({ tagId, level, shown }) => ({
        tagId,
        suggested: level,
        level: fieldsOf(shown)['level'],
        mod: fieldsOf(shown)['mod'] || 0,
      }));
    const prior = confirmed ? { attempt_id: fieldsOf(confirmed)['attempt_id'], marked: fieldsOf(confirmed)['marked'] } : null; // prettier-ignore
    return {
      sid,
      attemptId: counted ? fieldsOf(counted)['attempt_id'] : null,
      marked,
      prior,
      levels,
      points: model['points'] ? score : null,
      outOf: model['points'] ? outOf : null,
      waiting: isWaiting ? 1 : 0,
    };
  });

/** Without the cells named, "student|competency" and "student|points". */
const without = (rows: readonly Fields[], cells: ReadonlySet<string>): Fields[] =>
  rows.map(row => {
    const student = textOf(row['sid']);
    const levels = listOf(row['levels']).filter(each => !cells.has(`${student}|${textOf(fieldsOf(each)['tagId'])}`));
    return { ...row, levels, points: cells.has(`${student}|points`) ? null : row['points'] };
  });

const cellsOf = (plan: Fields): readonly Fields[] => listOf(plan['cells']).map(fieldsOf);
const cellKey = ({ sid, key }: Fields): string => `${textOf(sid)}|${textOf(key)}`;

/** What Confirm would write, apart from what Update would: cells with no score yet, and those whose suggestion has moved
    since Confirm. Someone whose every score stands, but whose try that counts isn't the one confirmed, or is marked
    differently now, has changed too (teacher/quiz-card-update.ts, quizPlan). */
function splitOf(classId: ClassId, assessmentId: AssessmentId, model: Fields) {
  const rows = confirmRows(model);
  const cells = cellsOf(planFor(classId, assessmentId, rows));
  const [moved, fresh] = [cells.filter(cell => cell['replaces']), cells.filter(cell => !cell['replaces'])];
  const whose = (some: readonly Fields[]) => new Set(some.map(({ sid }) => sid));
  const [movedOn, freshOn] = [whose(moved), whose(fresh)];
  const changed = listOf(model['students'])
    .map(fieldsOf)
    .filter(({ sid, sug, locked, confirmed, changedSince }) => {
      const hasSent = listOf(fieldsOf(sug)['tries']).length > 0;
      return hasSent && !locked && (Boolean(confirmed && changedSince) || movedOn.has(sid));
    })
    .map(({ sid }) => sid);
  const toConfirm = rows.filter(({ sid, prior }) => !(prior || movedOn.has(sid)) || freshOn.has(sid));
  const toUpdate = rows.filter(({ sid }) => changed.includes(sid));
  return {
    changed,
    confirm: planFor(classId, assessmentId, without(toConfirm, new Set(moved.map(cellKey)))),
    update: planFor(classId, assessmentId, without(toUpdate, new Set(fresh.map(cellKey)))),
  };
}

type Split = ReturnType<typeof splitOf>;

/** The drafts waiting among those who sent it, and with them the returned students an update would make drafts again. */
function returningOf(classId: ClassId, assessmentId: AssessmentId, model: Fields, { update }: Split): number {
  const drafts = draftsOf(classId, assessmentId, model);
  const isReturned = (id: unknown) => standsAt({ classId, assessmentId, studentId: toStudentId(id) }) === 'returned';
  const remarked = listOf(update['marks'])
    .map(mark => fieldsOf(mark)['sid'])
    .filter(isReturned);
  return new Set([...drafts, ...cellsOf(update).map(({ sid }) => sid), ...remarked]).size;
}

function draftsOf(classId: ClassId, assessmentId: AssessmentId, model: Fields): readonly StudentId[] {
  const sent = listOf(model['students'])
    .map(fieldsOf)
    .filter(({ sug, locked }) => listOf(fieldsOf(sug)['tries']).length > 0 && !locked)
    .map(({ sid }) => toStudentId(sid));
  return draftsToReturn(classId, assessmentId, sent);
}

function moveOf(model: Fields, cell: Fields): QuizMove {
  const { sid, key, replaces, level, mod, points, want } = cell;
  const was = fieldsOf(replaces);
  const student = listOf(model['students'])
    .map(fieldsOf)
    .find(each => each['sid'] === sid);
  const base = { studentId: toStudentId(sid), first: textOf(student?.['first']), toFigure: '' };
  if (!model['points']) {
    const tag = listOf(model['tags'])
      .map(fieldsOf)
      .find(({ id }) => id === key);
    return {
      ...base,
      competencyId: toCompetencyId(key),
      competency: textOf(tag?.['name']),
      from: scoreLevelText(was['score'], was['mod']),
      to: scoreLevelText(level, mod),
    };
  }
  const isCompletion = scoringOf(model) === 'complete';
  const says = (value: unknown) =>
    isCompletion ? (Number(value) > 0 ? 'Complete' : 'Incomplete') : textOf(formatPoints(numberOf(value) ?? 0));
  const own = numberOf(fieldsOf(want)['outOf']);
  const toFigure = isCompletion ? '' : pointsRead(model, sid, numberOf(points) ?? 0, own).text;
  const [from, to] = [says(was['score']), says(points)];
  return { ...base, competencyId: null, competency: '', from, to, toFigure };
}

/** `steps`: levels moved before confirming (`stepKeys`). Null until the answers are here. */
export const readQuizPlan = kept(
  (classId: ClassId, assessmentId: AssessmentId, steps: readonly string[]): QuizPlan | null => {
    const model = modelOf(classId, assessmentId, steps);
    if (!model) return null;
    const split = splitOf(classId, assessmentId, model);
    const { students, ask } = split.confirm;
    const { title, message, button } = fieldsOf(ask);
    const holds = holdsGrades(classId);
    return {
      confirm: Number(students)
        ? { students: Number(students), title: textOf(title), message: textOf(message), yes: textOf(button) }
        : null,
      moves: cellsOf(split.update).map(cell => moveOf(model, cell)),
      changed: split.changed.map(toStudentId),
      returning: holds ? returningOf(classId, assessmentId, model, split) : 0,
      holds,
    };
  },
);

/** The steps as `readQuizPlan` and `confirmQuiz` take them. */
export const stepKeys = (steps: readonly QuizStep[]): readonly string[] => steps.map(keyOf);

/* ── What was done last, and its Undo ─────────────────────────── */

/** marks: only how the answers are marked was kept. */
type Deed = 'confirmed' | 'updated' | 'marks';
export interface LastConfirm {
  readonly deed: Deed;
  /** Scores set, or with `marks` students. */
  readonly count: number;
}
const done = new Map<string, LastConfirm & { readonly work: unknown; readonly drafts: readonly StudentId[] }>();
const quizKey = (classId: ClassId, assessmentId: AssessmentId): string => `${classId}|${assessmentId}`;

function keep(classId: ClassId, assessmentId: AssessmentId, model: Fields, plan: Fields, deed: Deed, count?: number) {
  const { count: set, work } = keepPlan(classId, assessmentId, plan, deed === 'confirmed' ? 'confirm' : 'update');
  const students = listOf(model['students']).map(each => toStudentId(fieldsOf(each)['sid']));
  const drafts = students.filter(studentId => standsAt({ classId, assessmentId, studentId }) === 'draft');
  done.set(quizKey(classId, assessmentId), { deed, count: count ?? set, work, drafts });
  noteChoice();
}

/** What Confirm or an Update did last, while it can still be taken back: not once one of the drafts it left is returned. */
export const readLastConfirm = kept((classId: ClassId, assessmentId: AssessmentId): LastConfirm | null => {
  const last = done.get(quizKey(classId, assessmentId));
  const isDraft = (studentId: StudentId) => standsAt({ classId, assessmentId, studentId }) === 'draft';
  return last?.drafts.every(isDraft) ? { deed: last.deed, count: last.count } : null;
});

/** Puts every score back exactly as it was. One scored again since stays. */
export function undoConfirm(classId: ClassId, assessmentId: AssessmentId): void {
  const last = done.get(quizKey(classId, assessmentId));
  if (!last || !readLastConfirm(classId, assessmentId)) return;
  undoPlan(classId, assessmentId, last.work);
  done.delete(quizKey(classId, assessmentId));
  noteChoice();
}

/* ── Doing it ─────────────────────────────────────────────────── */

export function confirmQuiz(classId: ClassId, assessmentId: AssessmentId, steps: readonly string[]): void {
  const model = may(classId, 'edit') && modelOf(classId, assessmentId, steps);
  if (!model) return;
  const { confirm } = splitOf(classId, assessmentId, model);
  if (cellsOf(confirm).length) keep(classId, assessmentId, model, confirm, 'confirmed');
}

/** Takes what one student's answers come to now: every score of theirs that moved, or one competency's. */
export function updateStudent(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentId: StudentId,
  competencyId: CompetencyId | null,
): void {
  const model = may(classId, 'edit') && modelOf(classId, assessmentId, []);
  if (!model) return;
  const { update } = splitOf(classId, assessmentId, model);
  const cells = cellsOf(update).filter(({ sid, key }) => sid === studentId && (!competencyId || key === competencyId));
  const marks = listOf(update['marks']).filter(mark => fieldsOf(mark)['sid'] === studentId);
  if (cells.length) keep(classId, assessmentId, model, { ...update, cells, marks }, 'updated');
}

/** What an Update did. */
export interface QuizUpdated {
  /** Whose scores moved, or with none moved whose marks did. */
  readonly students: number;
  readonly returned: number;
  /** False when only the marks changed. That can be taken back; a moved score that was returned can't. */
  readonly hasMoved: boolean;
}

/** Updates every score that moved. Where grades wait for Return it returns them, with every other draft of those who sent
    it. */
export function updateQuiz(classId: ClassId, assessmentId: AssessmentId): QuizUpdated | null {
  const model = may(classId, 'edit') && modelOf(classId, assessmentId, []);
  if (!model) return null;
  const { update, changed } = splitOf(classId, assessmentId, model);
  const moved = new Set(cellsOf(update).map(({ sid }) => sid)).size;
  if (!moved) {
    keep(classId, assessmentId, model, update, 'marks', changed.length);
    return { students: changed.length, returned: 0, hasMoved: false };
  }
  keepPlan(classId, assessmentId, update, 'update');
  done.delete(quizKey(classId, assessmentId));
  const drafts = holdsGrades(classId) ? draftsOf(classId, assessmentId, model) : [];
  if (drafts.length) returnGrades(classId, assessmentId, drafts);
  noteChoice();
  return { students: moved, returned: drafts.length, hasMoved: true };
}
