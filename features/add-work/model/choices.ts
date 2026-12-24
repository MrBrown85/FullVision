// What to do with pages for a student who already has work in: chosen by the teacher for the work they saw, and asked for
// again when that work changes under them.
import type { WorkIn } from '../../../data-api/addWork.ts';
import { MOST_PAGES } from '../../../data-api/addWork.ts';
import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import type { Pile } from './pile.ts';

export type Choice = 'add' | 'replace' | 'skip';
/** usual: the teacher hasn't touched it. */
type ChoiceAsked = 'add' | 'replace' | 'skip' | 'usual';

export interface ChoiceMade {
  readonly studentId: StudentId;
  /** The other assessment, null for the page's own. */
  readonly forId: AssessmentId | null;
  /** The work that was in when it was made (WorkIn's `seen`). Null for none. */
  readonly seen: string | null;
  /** Null: they must choose. */
  readonly choice: ChoiceAsked | null;
}

export interface Standing {
  /** Empty with nothing in. */
  readonly choices: readonly Choice[];
  /** Null with nothing in, or when the teacher must choose. */
  readonly chosen: Choice | null;
  /** The work changed since the files were placed. */
  readonly since: 'came' | 'paper' | 'gone' | null;
}

/** Handed in on paper has no pages to add to. Work with every page it can have can only be replaced. */
function choicesWith({ isOnPaper, photos }: WorkIn): readonly Choice[] {
  return isOnPaper || photos >= MOST_PAGES ? ['replace', 'skip'] : ['add', 'replace', 'skip'];
}

/** The teacher's own work still going up has no `seen` yet, and is no surprise to them. */
const isSameWork = (seen: string | null, now: string): boolean => seen === '' || now === '' || seen === now;

export function standingOf(work: WorkIn | null, pick: ChoiceMade | undefined): Standing {
  if (!work) return { choices: [], chosen: null, since: pick?.seen ? 'gone' : null };
  const choices = choicesWith(work);
  const usual = work.isOnPaper ? 'replace' : 'add';
  if (pick && !isSameWork(pick.seen, work.seen))
    return { choices, chosen: null, since: work.isOnPaper ? 'paper' : 'came' };
  const asked = pick ? pick.choice : 'usual';
  const chosen = choices.find(choice => choice === (asked === 'usual' ? usual : asked)) ?? null;
  return { choices, chosen, since: null };
}

export const pickOf = ({ picks }: Pile, studentId: StudentId, forId: AssessmentId | null): ChoiceMade | undefined =>
  picks.find(pick => pick.studentId === studentId && pick.forId === forId);

/** The teacher's choice, or null to ask for one, about the work that is in now. */
export const picked = (
  pile: Pile,
  { studentId, forId }: ChoiceMade | { readonly studentId: StudentId; readonly forId: AssessmentId | null },
  work: WorkIn | null,
  choice: ChoiceMade['choice'],
): Pile => ({
  ...pile,
  picks: [
    ...pile.picks.filter(pick => pick.studentId !== studentId || pick.forId !== forId),
    { studentId, forId, seen: work && work.seen, choice },
  ],
});
