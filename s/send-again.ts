// @ts-check
/* send-again.ts: the last call of a hand-in, asked again by itself while the phone is online (s/send.ts), and what Not
   Handed In Yet says. */

const WAITS = [2000, 5000, 10000]; // before the second, third and fourth try

/** No answer about the work: a server fault, a lost connection, or an answer that is not the function's own. */
export function unanswered(res: StudentRouteReply | null) {
  if (res && res.ok === true) return false;
  return !res || typeof res.error !== 'string' || res.error === 'network' || res.error === 'server';
}

/**
 * Asks, and asks again after each wait until there is an answer. Only for a call whose repeat is safe: the server gives
 * a repeat the first one's outcome.
 * @param next asked after each wait: 'go' asks again; 'stop' settles with the last answer; 'gone' (the student has left
 *   the class or signed out) never settles, so nothing that waited on it runs.
 */
export function askAgain(
  ask: () => Promise<StudentRouteReply>,
  next: () => 'go' | 'stop' | 'gone',
  tries = 0,
): Promise<StudentRouteReply> {
  return ask().then(function (res) {
    if (!unanswered(res) || tries >= WAITS.length || next() === 'stop') return res;
    return new Promise<StudentRouteReply>(function (settle) {
      setTimeout(function () {
        const then = next();
        if (then === 'go') settle(askAgain(ask, next, tries + 1));
        else if (then === 'stop') settle(res);
      }, WAITS[tries]);
    });
  });
}

/** Not Handed In Yet's line. `said`: why it did not go in when the phone was online; '' when it was offline. */
export function waitingLine(photos: number, said: string) {
  const kept = (photos === 1 ? 'Your photo is' : 'Your ' + photos + ' photos are') + ' saved on this phone. ';
  if (said) return (photos ? kept : '') + said;
  return kept + 'They’ll send when you’re back online.';
}
