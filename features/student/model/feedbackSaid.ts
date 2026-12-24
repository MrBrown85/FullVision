// Reflections on Feedback: what the student said about each piece that came back, what waits for an answer, and the plan
// they are working on.
import { kept } from '../../../data-api/changes.ts';
import { dayOfMoment } from '../../../data-api/classClock.ts';
import { readClassDetails } from '../../../data-api/classDetails.ts';
import type { FeedbackSaid, FeedbackSaids } from '../../../data-api/feedbackSaid.ts';
import { readFeedbackSaid } from '../../../data-api/feedbackSaid.ts';
import type { Shown } from '../../../data-api/grades.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { LABELS } from './labels.ts';
import { counted, shortDay } from './words.ts';

export type SaidFilter = 'all' | 'questions' | 'plans';
export const SAID_FILTERS: readonly { readonly id: SaidFilter; readonly name: string }[] = [
  { id: 'all', name: LABELS.all },
  { id: 'questions', name: LABELS.questions },
  { id: 'plans', name: LABELS.plans },
];

/** One thing on a card: what the student said, what the teacher answered, or a line about them. waits: no answer yet. */
interface SaidLine {
  readonly kind: 'student' | 'teacher' | 'line' | 'waits';
  /** "Asked:". '' for a line. */
  readonly label: string;
  readonly words: string;
}

const lineSaying = (words: string): SaidLine => ({ kind: 'line', label: '', words });

export interface SaidCard {
  readonly id: AssessmentId;
  readonly title: string;
  readonly grade: Shown | null;
  readonly makesSense: boolean;
  readonly day: string;
  readonly lines: readonly SaidLine[];
}

interface PlanNow {
  readonly plan: string;
  readonly from: string;
}

export interface FeedbackShown {
  /** A question waits, so this section comes first. */
  readonly isWaiting: boolean;
  readonly workingOn: PlanNow | null;
  /** "3 reflections on 5 returned pieces". */
  readonly soFar: readonly string[];
  /** "2 questions waiting for you". '' for none. */
  readonly waiting: string;
  readonly hasAny: boolean;
  readonly cards: readonly SaidCard[];
  /** "No questions from Ana yet." '' when there are some. */
  readonly empty: string;
}

const FOLLOWED = { yes: 'Yes', partly: 'Partly', no: 'Not This Time' } as const;

function questionLines(said: FeedbackSaid, name: string, dayOf: (at: string) => string): readonly SaidLine[] {
  const { question, followUp, makesSenseNow } = said;
  if (!question) return [];
  const answer = ({ answer: words, answeredAt }: NonNullable<FeedbackSaid['question']>): SaidLine =>
    words
      ? { kind: 'teacher', label: `You answered${answeredAt && ` ${dayOf(answeredAt)}`}:`, words }
      : { kind: 'waits', label: '', words: '' };
  const first: SaidLine = { kind: 'student', label: 'Asked:', words: question.words };
  const now: SaidLine[] = question.answer && makesSenseNow ? [lineSaying(`${name} says it makes sense now.`)] : [];
  const again: SaidLine[] =
    question.answer && followUp
      ? [{ kind: 'student', label: `${name} is still not sure and asks:`, words: followUp.words }, answer(followUp)]
      : [];
  return [first, answer(question), ...now, ...again];
}

function planLines({ plan }: FeedbackSaid, name: string): readonly SaidLine[] {
  if (!plan) return [];
  const { words, isShown, followed } = plan;
  const next = followed ? `Did it on the next one? ${name} says: ${FOLLOWED[followed]}` : LABELS.didntSay;
  return [{ kind: 'student', label: 'Plan:', words }, lineSaying(isShown ? next : LABELS.notYetShown)];
}

function cardOf(said: FeedbackSaid, name: string, dayOf: (at: string) => string): SaidCard {
  const proud: SaidLine[] = said.proudOf ? [{ kind: 'student', label: 'Proud of:', words: said.proudOf }] : [];
  return {
    id: said.assessmentId,
    title: said.title,
    grade: said.grade,
    makesSense: said.makesSense,
    day: dayOf(said.at),
    lines: [...questionLines(said, name, dayOf), ...planLines(said, name), ...proud],
  };
}

function soFarOf({ said, returned }: FeedbackSaids): readonly string[] {
  const shown = said.flatMap(({ plan }) => (plan?.isShown ? [plan] : []));
  const followed = shown.filter(plan => plan.followed === 'yes').length;
  return [
    `${counted(said.length, 'reflection')} on ${counted(returned, 'returned piece')}`,
    ...(shown.length ? [`${followed} of ${shown.length} plans followed on the next piece`] : []),
  ];
}

function workingOnOf(all: FeedbackSaids, name: string, course: string, dayOf: (at: string) => string) {
  const { workingOn, said } = all;
  if (!workingOn) return null;
  const from = said.find(({ assessmentId }) => assessmentId === workingOn.assessmentId);
  const day = workingOn.at && `, ${dayOf(workingOn.at)}`;
  const next = from && !from.plan?.isShown ? ` It shows on ${name}’s next ${course} assignment.` : '';
  return { plan: workingOn.plan, from: `From the reflection on ${from?.title ?? ''}${day}.${next}` };
}

const passes = (filter: SaidFilter) => (said: FeedbackSaid) =>
  filter === 'all' || (filter === 'questions' ? said.question !== null : said.plan !== null);

/** Null while the class has it off. `name`: "Ana". `sent`: '' unless what they sent has come. */
export const readFeedbackShown = kept(
  (
    classId: ClassId,
    studentId: StudentId,
    name: string,
    filter: SaidFilter,
    sent: 'here' | '',
  ): FeedbackShown | null => {
    const all = readFeedbackSaid(classId, studentId);
    if (!all) return null;
    const dayOf = (at: string) => shortDay(dayOfMoment(classId, at));
    const cards = all.said.filter(passes(filter)).map(said => cardOf(said, name, dayOf));
    const what = { all: 'reflections on feedback', questions: 'questions', plans: 'plans' }[filter];
    return {
      isWaiting: all.waiting > 0,
      workingOn: workingOnOf(all, name, readClassDetails(classId)?.name || 'Course', dayOf),
      soFar: soFarOf(all),
      waiting: all.waiting ? `${counted(all.waiting, 'question')} waiting for you` : '',
      hasAny: all.said.length > 0,
      cards,
      empty: cards.length || !sent ? '' : `No ${what} from ${name} yet.`,
    };
  },
);
