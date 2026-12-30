// The scores a student's tries at a quiz suggest. None is a grade until the teacher confirms it (tries.ts).
import type { Held, MarkState } from '../change.ts';
import type { CompetencyId } from '../ids.ts';
import { mean, onPaper, wholeNumber } from './numbers.ts';
import { droppedPoints, isByLevel, markTry, total, worthOf } from './quiz.ts';
import type { Quiz, Try, TryMark } from './quiz.ts';
import { levelOfPoints } from './scale.ts';

/** From so many points questions, a competency has enough for their points to say a level. */
export const ENOUGH = 3;

/** none: every question was left out. too_few: not enough questions on the competency to say. */
type State = 'not_sent' | 'waiting' | 'none' | 'too_few' | 'scored';

interface Suggested {
  readonly competency: CompetencyId;
  /** How many of the quiz's questions on it count. */
  readonly questions: number;
  /** Of its points questions. Null: they are too few to say anything beside the levels given. */
  readonly points: { readonly earned: number; readonly possible: number } | null;
  /** Those the teacher gave its text answers. */
  readonly levels: readonly number[];
  readonly state: State;
  readonly level: number;
}

interface Suggestion {
  /** Every try sent, the first first. */
  readonly tries: readonly TryMark[];
  /** The one that counts. Null: none is sent, or it can't be told yet. */
  readonly counted: TryMark | null;
  /** Answers to mark before there is a score. */
  readonly waiting: number;
  readonly state: State;
  /** The level the whole quiz's points reach. */
  readonly level: number;
  /** On a quiz scored by competency. */
  readonly competencies: readonly Suggested[];
  /** What Confirm would write. Empty while anything waits. */
  readonly scores: readonly (Held & { readonly part: 'score' | 'level' })[];
}

const shareOf = ({ earned, possible }: TryMark): number => onPaper(earned / (possible || 1));

/** The last sent, or the best, the later of two alike: of Complete/Incomplete, the last with nothing left blank. */
function countedOf({ settings, piece }: Quiz, tries: readonly TryMark[]): TryMark | null {
  const last = tries.at(-1) ?? null;
  if (settings.counts === 'latest' || settings.tries === 1 || tries.length < 2) return last;
  // Marking the rest could change which is best.
  if (tries.some(({ waiting }) => waiting > 0)) return null;
  if (piece.scoring === 'complete') return tries.filter(({ blank }) => !blank).at(-1) ?? last;
  return tries.reduce((best, each) => (shareOf(each) >= shareOf(best) ? each : best));
}

/** A student some questions don't count for has a total of their own, never scaled back up: 8 of 9, on a 10-point quiz. */
function scoreOf({ piece, questions }: Quiz, { earned, possible, blank }: TryMark) {
  if (piece.scoring === 'complete') return { put: { complete: !blank }, earned: Number(!blank), outOf: 1 };
  const full = onPaper(total(questions.map(worthOf)) - droppedPoints(questions));
  const less = onPaper(piece.outOf - (full - possible));
  const ownOutOf = less > 0 ? less : possible;
  const isOwn = possible !== full;
  return { put: { points: earned, outOf: isOwn ? ownOutOf : null }, earned, outOf: isOwn ? ownOutOf : piece.outOf };
}

/** One competency's level: each level given its answers, and the one its points reach when there are enough of them,
    averaged to a whole level. */
function competencyOf(quiz: Quiz, competency: CompetencyId, state: State, counted: TryMark | null): Suggested {
  const markOf = (id: string) => counted?.questions[id];
  const asked = quiz.questions.filter(question => {
    const isOut = counted ? markOf(question.id)?.result === 'out' : question.forEveryone === 'dropped';
    // One worth nothing says nothing.
    return question.competency === competency && !isOut && (isByLevel(question) || worthOf(question) > 0);
  });
  const forPoints = asked.filter(question => !isByLevel(question));
  const possible = total(forPoints.map(worthOf));
  const earned = total(forPoints.map(({ id }) => markOf(id)?.earned ?? 0));
  const hasLevels = forPoints.length < asked.length;
  const isEnough = forPoints.length >= ENOUGH;
  const levels = asked.flatMap(({ id }) => markOf(id)?.level ?? []);
  const level = mean([...levels, ...(isEnough ? [levelOfPoints(earned, possible, quiz.scale)] : [])]);
  const isWaiting = !counted || asked.some(({ id }) => markOf(id)?.result === 'waiting');
  const stateNow = (): State => {
    if (state === 'not_sent') return state;
    if (!isEnough && !hasLevels) return 'too_few';
    if (isWaiting) return 'waiting';
    return level === null ? 'too_few' : 'scored';
  };
  const now = stateNow();
  return {
    competency,
    questions: asked.length,
    points: isEnough || !hasLevels ? { earned, possible } : null,
    levels,
    state: now,
    level: now === 'scored' ? wholeNumber(level ?? 0) : 0,
  };
}

/** `tries`: the student's, one under way too, which counts for nothing until it is sent. */
export function suggest(quiz: Quiz, tries: readonly Try[], mark: Pick<MarkState, 'parts'>): Suggestion {
  const { piece } = quiz;
  const sent = tries.filter(({ sentAt }) => sentAt).sort((one, other) => one.place - other.place);
  const marked = sent.map(each => markTry(quiz, each, mark));
  const counted = countedOf(quiz, marked);
  const waiting = counted?.waiting ?? total(marked.map(each => each.waiting));
  const stateNow = (): State => {
    if (!marked.length) return 'not_sent';
    if (!counted || waiting > 0) return 'waiting';
    return piece.scoring === 'complete' || counted.possible > 0 ? 'scored' : 'none';
  };
  const state = stateNow();
  const score = counted && state === 'scored' ? scoreOf(quiz, counted) : null;
  const isLevels = piece.scoring === 'levels';
  const competencies = isLevels ? piece.competencies.map(id => competencyOf(quiz, id, state, counted)) : [];
  const levels = waiting > 0 ? [] : competencies.filter(each => each.state === 'scored');
  return {
    tries: marked,
    counted,
    waiting,
    state,
    level: score ? levelOfPoints(score.earned, score.outOf, quiz.scale) : 0,
    competencies,
    scores: isLevels
      ? levels.map(({ competency, level }) => ({ part: 'level' as const, competency, put: { level, sign: 0 } }))
      : score
        ? [{ part: 'score' as const, put: score.put }]
        : [],
  };
}
