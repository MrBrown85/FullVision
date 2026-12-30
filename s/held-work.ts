// @ts-check
/* held-work.ts: work not handed in yet, when a student's sign-in ends by itself (live-faults.md, G40).

   A sign-out lets go of everything the student left in this tab. A sign-in that the server or the clock ended is not
   a sign-out: the student is most likely still here. Their note and photos (s/send-note.ts) and their words
   (s/writing-drafts.ts) then wait in this tab's memory, never on the device, until somebody signs in here. The same
   student finds them where they were. Anybody else's sign-in lets them go before that student's page asks for
   anything. s/app.ts says which end it was; s/send.ts and s/writing.ts keep or let go. */

import { endedByItself } from './kept-sign-in.ts';
import type { StudentAppSession } from './app.ts';

let waitsFor = '';

/** `mine` is over: its student's work waits here, unless they, or somebody, signed out. Null for a sign-out. */
export function holdWork(mine: StudentAppSession | null): void {
  waitsFor = mine && endedByItself(mine) ? mine.enrollment : '';
}

/** Whether work waits here, for whoever left it. */
export function workHeld(): boolean {
  return !!waitsFor;
}

/** `enrollment` has signed in, so nothing waits any longer: 'mine' when it was theirs, 'another' when it was somebody
    else's, '' when nothing was waiting. */
export function heldWorkOf(enrollment: string): 'mine' | 'another' | '' {
  const was = waitsFor;
  waitsFor = '';
  return !was ? '' : was === enrollment ? 'mine' : 'another';
}
