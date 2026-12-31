// What a student said about their returned feedback: whether it makes sense, what they asked and were answered, and what
// they plan to do. Only while the class has Reflect on Feedback on.
import { oldestFirst } from '../layer/when.ts';
import { readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import type { Shown } from './grades.ts';
import { readCellShown } from './grades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { standOf } from './standing.ts';

/** A question, and the teacher's answer to it. */
interface Asked {
  readonly words: string;
  /** '' while it waits. */
  readonly answer: string;
  readonly answeredAt: string;
}

interface Planned {
  readonly words: string;
  /** Work has come in since, which could show it. */
  readonly isShown: boolean;
  /** Whether they did it there. Null when they didn't say. */
  readonly followed: 'yes' | 'partly' | 'no' | null;
}

export interface FeedbackSaid {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  /** Null with none. */
  readonly grade: Shown | null;
  readonly at: string;
  readonly makesSense: boolean;
  readonly question: Asked | null;
  /** After the answer: it makes sense now, or another question. */
  readonly makesSenseNow: boolean;
  readonly followUp: Asked | null;
  readonly plan: Planned | null;
  readonly proudOf: string;
}

export interface FeedbackSaids {
  /** The newest first. */
  readonly said: readonly FeedbackSaid[];
  readonly returned: number;
  readonly waiting: number;
  /** Their newest plan, and the piece it came from. */
  readonly workingOn: { readonly plan: string; readonly assessmentId: AssessmentId; readonly at: string } | null;
}

type Said = ReturnType<ReturnType<typeof layer>['feedback']['list']>[number];

interface SaidOn extends Said {
  readonly on: AssessmentId;
}

/** What a student said of the class's work, the newest first. Null while the class has it off. */
export function saidBy(classId: ClassId, student: StudentId): readonly SaidOn[] | null {
  const its = layer().things.read(classId, 'class', classId);
  if (!its?.studentPage || !its.reflect) return null;
  const given = new Set(readAssessments(classId).map(({ id }) => id));
  return layer()
    .feedback.list(classId)
    .flatMap(said => (said.student === student && said.work && given.has(said.work) ? { ...said, on: said.work } : []))
    .sort((one, other) => other.sentAt.localeCompare(one.sentAt));
}

function gradeOf(classId: ClassId, student: StudentId, work: AssessmentId): FeedbackSaid['grade'] {
  const { kind, text, level } = readCellShown(classId, student, work);
  return kind === 'none' ? null : { text, level };
}

const askedIn = (words: string | null, answer: Said['answer']): FeedbackSaid['question'] =>
  words ? { words, answer: answer?.words ?? '', answeredAt: answer?.at ?? '' } : null;

/** The first work they handed in after, which could show what they planned. */
function planIn(classId: ClassId, student: StudentId, { on, plan, sentAt }: SaidOn): FeedbackSaid['plan'] {
  if (!plan) return null;
  const others = readAssessments(classId).filter(({ id }) => id !== on);
  const [next] = others
    .flatMap(({ id }) => layer().handins.of(classId, { student, work: id }))
    .filter(each => each.student === student && each.at !== null && Date.parse(each.at) > Date.parse(sentAt))
    .sort((one, other) => oldestFirst(one.at, other.at));
  return { words: plan, isShown: next !== undefined, followed: next?.followedPlan ?? null };
}

export const readFeedbackSaid = kept((classId: ClassId, studentId: StudentId): FeedbackSaids | null => {
  const all = saidBy(classId, studentId);
  if (!all) return null;
  const pieces = readAssessments(classId);
  const planned = all.find(({ plan }) => plan);
  return {
    said: all.map(each => ({
      assessmentId: each.on,
      title: pieces.find(({ id }) => id === each.on)?.title || 'Untitled',
      grade: gradeOf(classId, studentId, each.on),
      at: each.sentAt,
      makesSense: each.makesSense,
      question: askedIn(each.question, each.answer),
      makesSenseNow: each.makesSenseNow === true,
      followUp: askedIn(each.followUp, each.followUpAnswer),
      plan: planIn(classId, studentId, each),
      proudOf: each.wentWell ?? '',
    })),
    returned: pieces.filter(({ id }) => standOf({ classId, studentId, assessmentId: id }) === 'returned').length,
    waiting: all.filter(({ isWaiting }) => isWaiting).length,
    workingOn: planned ? { plan: planned.plan ?? '', assessmentId: planned.on, at: planned.sentAt } : null,
  };
});
