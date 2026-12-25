// The eleven boxes, in the order they stand and their sentences go in the comment, and which box a sentence is in.
import type { Row } from './rows.ts';

export const BOXES = [
  { key: 'grade', name: 'Grade' },
  { key: 'best', name: 'Best Piece' },
  { key: 'strength', name: 'Strength' },
  { key: 'habits', name: 'Work Habits' },
  { key: 'attendance', name: 'Attendance' },
  { key: 'voice', name: 'Voice' },
  { key: 'observations', name: 'Observations' },
  { key: 'missing', name: 'Missing Work' },
  { key: 'next', name: 'Next Step' },
  { key: 'class', name: 'For the Class' },
  { key: 'yours', name: 'Your Sentences' },
] as const;
export type BoxKey =
  | 'grade'
  | 'best'
  | 'strength'
  | 'habits'
  | 'attendance'
  | 'voice'
  | 'observations'
  | 'missing'
  | 'next'
  | 'class'
  | 'yours';

const IN_BOX: Readonly<Record<string, BoxKey>> = {
  grade: 'grade',
  ieProblem: 'grade',
  example: 'best',
  spread: 'strength',
  growth: 'strength',
  overall: 'strength',
  opening: 'strength',
  habits: 'habits',
  habitsMore: 'habits',
  habitsBuild: 'habits',
  strongHabits: 'habits',
  attendance: 'attendance',
  notHandedIn: 'missing',
  nextStep: 'next',
  goWords: 'next',
  home: 'next',
  iePlan: 'next',
  ieDeadline: 'next',
  ieMeeting: 'next',
  support: 'class',
  closer: 'class',
  lateWork: 'class',
  languageGoals: 'class',
};

/** The steps Say This may fill in each box, in the order they are tried. */
export const BOX_STEPS: Readonly<Partial<Record<BoxKey, readonly string[]>>> = {
  grade: ['grade'],
  best: ['example'],
  strength: ['overall', 'growth', 'spread'],
  habits: ['habits', 'habitsMore', 'habitsBuild'],
  attendance: ['attendance'],
  missing: ['notHandedIn'],
  next: ['nextStep', 'home'],
};

/** A sentence that quotes the student from the bank's own group stands with their Voice. */
const QUOTES = "In the Student's Words";

export function boxOf(row: Row): BoxKey {
  if (row.words) return 'voice';
  if (!row.step) return row.box ?? 'yours';
  if (row.step === 'example' && row.sentence?.group === QUOTES) return 'voice';
  return IN_BOX[row.step] ?? 'yours';
}

/** Whether it names the best piece. */
export const isBestPiece = (row: Row): boolean =>
  row.step === 'example' && (row.sentence?.claims ?? []).includes('bestPiece');

/** What the sentence rests on: "comp:", "work:" and "habit:" with an id. The skill it was filled with comes before the one
    the bank would pick today. */
export function factKeysOf({ rests }: Row): readonly string[] {
  if (!rests) return [];
  const filled = Object.values(rests.sources ?? {}).flat();
  const hasSkill = filled.some(key => key.startsWith('comp:'));
  return [...new Set([...filled, ...rests.factKeys.filter(key => !(hasSkill && key.startsWith('comp:')))])];
}
export const restsOn = (row: Row, key: string): boolean => factKeysOf(row).includes(key);

const rankOf = (key: BoxKey): number => BOXES.findIndex(box => box.key === key);

/** Where a new sentence of a box goes: after its box's last, or the last of a box before it. It takes no other's place. */
export const placeFor = (rows: readonly Row[], key: BoxKey): number =>
  rows.map(row => rankOf(boxOf(row)) <= rankOf(key)).lastIndexOf(true) + 1;

export const insertAt = (rows: readonly Row[], at: number, row: Row): readonly Row[] => [
  ...rows.slice(0, at),
  row,
  ...rows.slice(at),
];
