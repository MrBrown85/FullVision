// The words of withdrawing a student and of the list of those who left.
import type { Withdrawn } from '../../../data-api/enrolment.ts';
import type { SettingsQuestion } from './moves.ts';
import { LABELS } from './labels.ts';
import { daySaid } from './restore.ts';

/** "Withdrawn Nov 3, 2026" */
export function withdrawnOn(student: Withdrawn): string {
  const day = daySaid(student.when);
  return day && `${LABELS.withdrawn} ${day}`;
}

export function askWithdraw(name: string): SettingsQuestion {
  return {
    title: LABELS.withdrawStudent,
    words: [
      `Withdraw ${name} from this class? They leave the roster, gradebook and reports. Their scores, observations and reports are kept, and you can re-enrol them from the Withdrawn list.`,
    ],
    yes: LABELS.withdraw,
  };
}

/** Beside its Undo. */
export const withdrawnSays = (name: string): string => `${name} withdrawn`;
