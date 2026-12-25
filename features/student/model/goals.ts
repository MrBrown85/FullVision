// The student's goals: their own from the questionnaires, and on each competency the teacher's goal beside what the student
// says of themselves.
import { kept } from '../../../data-api/changes.ts';
import { dayOfMoment } from '../../../data-api/classClock.ts';
import { readClassDetails } from '../../../data-api/classDetails.ts';
import { readCompetencyStandings } from '../../../data-api/competencyLevels.ts';
import type { CompetencyGoal, Goal } from '../../../data-api/goals.ts';
import { readGoals, setGoal, setReflection, takeOffGoal } from '../../../data-api/goals.ts';
import type { ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import { readVoice } from '../../../data-api/studentVoice.ts';
import type { LevelShown } from './competencies.ts';
import { badgeOf } from './competencies.ts';
import { LABELS } from './labels.ts';
import { counted, shortDay } from './words.ts';

/** How a student rates themselves, and the four steps of a Core Competency. */
export const STEPS = ['Beginning', 'Growing', 'Confident', 'Leading'] as const;
/** "Growing". '' for a step not chosen. */
export const stepName = (step: number): string => STEPS[step - 1] ?? '';

interface OwnGoal {
  /** "Science 8 Goal", or the Core Competency. */
  readonly about: string;
  readonly text: string;
  /** "Working On It", and how many of the four bars that fills. '' when not said. */
  readonly status: string;
  readonly filled: number;
  /** "Set Oct 4". */
  readonly set: string;
}

export interface GoalCard {
  readonly id: CompetencyId;
  readonly name: string;
  readonly level: LevelShown;
  readonly goal: string;
  /** "Oct 4". */
  readonly goalDay: string;
  readonly words: string;
  readonly confidence: number;
  /** "Growing". */
  readonly confident: string;
  readonly hasReflection: boolean;
}

/** set: those with a goal or a reflection. rest: those with none yet. */
export type GoalList = 'set' | 'rest';

export interface GoalsShown {
  readonly own: readonly OwnGoal[];
  /** Every competency, in the class's order: those in `set` and in `rest`. */
  readonly cards: readonly GoalCard[];
  /** Each competency with a goal or a reflection. */
  readonly set: readonly GoalCard[];
  readonly rest: readonly GoalCard[];
  /** "24 competencies with none yet". */
  readonly restCount: string;
  readonly hasCompetencies: boolean;
  /** How many competencies the student has said something of. */
  readonly reflected: number;
}

const FILLED: Readonly<Record<string, number>> = { 'Working On It': 2, 'Mostly There': 3, Done: 4 };

function ownOf(classId: ClassId, studentId: StudentId): readonly OwnGoal[] {
  const { about, checkIn } = readVoice(classId, studentId);
  const setOn = (at: string) => (at ? `Set ${shortDay(dayOfMoment(classId, at))}` : '');
  const goals: OwnGoal[] = [];
  if (about?.goal) {
    const status = checkIn?.status ?? '';
    goals.push({
      about: `${readClassDetails(classId)?.name || 'Course'} Goal`,
      text: about.goal,
      status,
      filled: FILLED[status] ?? 0,
      set: setOn(about.at),
    });
  }
  if (checkIn?.coreGoal) {
    const core = checkIn.core || LABELS.coreGoal;
    goals.push({ about: core, text: checkIn.coreGoal, status: '', filled: 0, set: setOn(checkIn.at) });
  }
  return goals;
}

const hasSaid = ({ words, confidence }: CompetencyGoal): boolean => Boolean(words.trim() || confidence);

export const readGoalsShown = kept((classId: ClassId, studentId: StudentId): GoalsShown => {
  const goals = new Map(readGoals(classId, studentId).map(each => [each.id, each]));
  const cards = readCompetencyStandings(classId, studentId).competencies.flatMap(({ id, name, now }): GoalCard[] => {
    const each = goals.get(id);
    if (!each) return [];
    return [
      {
        id,
        name,
        level: badgeOf(now),
        goal: each.goal?.text ?? '',
        goalDay: each.goal?.at ? shortDay(dayOfMoment(classId, each.goal.at)) : '',
        words: each.words,
        confidence: each.confidence,
        confident: stepName(each.confidence),
        hasReflection: hasSaid(each),
      },
    ];
  });
  const isSet = ({ goal, hasReflection }: GoalCard) => goal !== '' || hasReflection;
  const rest = cards.filter(card => !isSet(card));
  return {
    own: ownOf(classId, studentId),
    cards,
    set: cards.filter(isSet),
    rest,
    restCount: `${counted(rest.length, 'competency', 'competencies')} with none yet`,
    hasCompetencies: cards.length > 0,
    reflected: cards.filter(({ hasReflection }) => hasReflection).length,
  };
});

/** The two lists, with each competency being written about left in the one it was in: a goal that comes from another
 * device would move it to the other, and the words being typed would be lost. */
export function listsOf(
  { cards, set }: Pick<GoalsShown, 'cards' | 'set'>,
  writing: ReadonlyMap<CompetencyId, GoalList>,
): Pick<GoalsShown, 'set' | 'rest'> {
  const isIn = (card: GoalCard) => (writing.get(card.id) ?? (set.includes(card) ? 'set' : 'rest')) === 'set';
  return { set: cards.filter(isIn), rest: cards.filter(card => !isIn(card)) };
}

const goalNow = (classId: ClassId, studentId: StudentId, id: CompetencyId): Goal | null =>
  readGoals(classId, studentId).find(each => each.id === id)?.goal ?? null;

/** Saves the goal, or takes it off when it is blank. `undo` puts back a goal just taken off, with its date, unless there is
 * another by then. It is taken off for good by `sendHeld` (data-api/heldSave.ts), when the message that offers Undo goes. */
export function saveGoal(
  classId: ClassId,
  studentId: StudentId,
  id: CompetencyId,
  typed: string,
): { readonly isSaved: boolean; readonly undo: (() => void) | null } {
  const was = goalNow(classId, studentId, id);
  const text = typed.trim();
  if (text === (was?.text.trim() ?? '')) return { isSaved: true, undo: null };
  if (text) return { isSaved: setGoal(classId, studentId, id, { text, at: '' }), undo: null };
  const undo = takeOffGoal(classId, studentId, id);
  return { isSaved: undo !== null, undo };
}

/** Saves what the student says of a competency. With nothing said and nothing there before, there is nothing to save. */
export function saveReflection(
  classId: ClassId,
  studentId: StudentId,
  id: CompetencyId,
  said: { readonly words: string; readonly confidence: number },
): boolean {
  const was = readGoals(classId, studentId).find(each => each.id === id);
  if (!was) return false;
  const isSame = said.words.trim() === was.words.trim() && said.confidence === was.confidence;
  return isSame || setReflection(classId, studentId, id, said);
}
