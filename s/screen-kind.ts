// @ts-check
/* screen-kind.ts: what a student page's screen shows of the signed-in student, so what the end of their sign-in does
   to it (checkSession, s/app.ts).

     page  the signed-in page, or a step to it: the end of the sign-in closes it, whichever end it was.
     work  anything else a student opens from the page. A sign-out in another tab closes it, or another student's
           sign-in. A sign-in that ends by itself doesn't: the student is still here, and keeps what they wrote.
     code  typing or scanning a code: nobody's work is on it, so it stays.

   A new screen is `work`, and closes, unless it is named here (live-faults.md, G29). */
import type { StudentPageState } from './student.ts';

const PAGE = ['assignments', 'quiz'];
const CODE = ['start', 'cardstart', 'cardscan', 'cardcheck', 'cardnotme', 'cardmessage', 'message', 'unreached'];
// The loading screen's heading once it is known to be a card's page that loads.
const CARD_PAGE = 'Student Page';

/** `adding`: a signed-in student is adding a card, so its screens are theirs. */
export function screenKind(S: StudentPageState, adding: boolean): 'page' | 'work' | 'code' {
  if (PAGE.includes(S.screen)) return 'page';
  if (S.screen === 'loading') return adding || S.heading === CARD_PAGE ? 'page' : 'code';
  if (S.screen === 'cardmessage' && S.again) return 'page';
  if (CODE.includes(S.screen)) return adding ? 'page' : 'code';
  return S.screen === 'signedout' ? 'code' : 'work';
}
