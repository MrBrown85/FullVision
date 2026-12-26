// The pairs and groups being made on the form: dealt, or filled by hand, and the last move, which can be taken back.
import type { WorkTogether } from '../../../data-api/assessmentFields.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import { LABELS } from '../model/labels.ts';
import { changeHeld, heldForm } from '../model/page.ts';
import { byHand, dealt, listsOf, moved, teamCards, withGroupCount } from '../model/together.ts';

interface Hand {
  /** Whose: the form's work, and whether pairs or groups. */
  readonly of: string;
  readonly isByHand: boolean;
  readonly said: string;
  readonly before: WorkTogether | null;
}

let hand: Hand | null = null;

const nameOf = (together: WorkTogether): string => `${heldForm()?.form.first.id ?? ''}|${together.way}`;

/** Groups that were there when the form opened were made by someone, so a new number keeps them. */
export const teamsNow = (together: WorkTogether): Pick<Hand, 'isByHand' | 'said' | 'before'> =>
  hand?.of === nameOf(together) ? hand : { isByHand: listsOf(together).length > 0, said: '', before: null };

function put(together: WorkTogether, to: Pick<Hand, 'isByHand' | 'said' | 'before'>): void {
  hand = { of: nameOf(together), ...to };
  changeHeld(() => ({ together }));
}

export type TeamDoes = 'deal' | 'byHand' | 'fewer' | 'more' | 'move' | 'undo';

/** `student` and `to` are for a move: a team's place, or null for Unassigned. */
export function teamDid(does: TeamDoes, student: string, to: number | null): void {
  const form = heldForm()?.form;
  if (!form) return;
  const { together } = form.draft;
  const students = readStudents(form.classId, 'lastName');
  const { isByHand, before } = teamsNow(together);
  const quiet = { said: '', before: null };
  if (does === 'deal') put(dealt(together, students), { isByHand: false, ...quiet });
  if (does === 'byHand') put(byHand(together, students), { isByHand: true, ...quiet });
  if (does === 'fewer' || does === 'more')
    put(withGroupCount(together, does === 'more' ? 1 : -1, students, isByHand), { isByHand, ...quiet });
  if (does === 'undo' && before) put(before, { isByHand, ...quiet });
  if (does !== 'move') return;
  const cards = teamCards(together, students);
  const one = students.find(({ id }) => id === student);
  const from = cards.find(card => card.students.some(({ id }) => id === student));
  if (!one || from?.at === to) return;
  const said = `${one.name} moved to ${cards.find(({ at }) => at === to)?.name ?? LABELS.unassigned}.`;
  put(moved(together, toStudentId(student), to), { isByHand: true, said, before: together });
}
