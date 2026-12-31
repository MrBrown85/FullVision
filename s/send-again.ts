// @ts-check
/* send-again.ts: the last call of a hand-in, asked again by itself while the phone is online (s/send.ts,
   s/send-kept.ts); what can be changed meanwhile; what an upload's answer means; and what Not Handed In Yet says. */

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

/** Whether this send is on its way, its waits between tries among them: nothing of it can be changed until it settles, so
    what the student sees is what is handed in. `act`: a press that is allowed all the same, leaving the screen. */
export function underWay(send: StudentSendJob | null, act?: string) {
  return !!send && send.step === 'sending' && act !== 'send-back' && act !== 'send-done';
}

/** The parts of Check and Hand In that change the send, switched off while it is on its way. */
export function heldStill(send: StudentSendJob, parts: string) {
  return underWay(send) ? '<fieldset class="sp-send-still" disabled>' + parts + '</fieldset>' : parts;
}

/** An upload's answer: 'up' (the server has the file; one already there is an earlier try that landed), 'refused' or
    'network'. */
export function uploadSaid(res: Response): Promise<string> {
  if (res.ok || res.status === 409) return Promise.resolve('up');
  if (res.status >= 500) return Promise.resolve('network');
  // Storage answers a file that is already there with 400 and a body that says 409.
  return Promise.resolve(res.json()).then(
    b =>
      b && (String(b.statusCode) === '409' || /duplicate|already exists/i.test(String(b.error || '')))
        ? 'up'
        : 'refused',
    () => 'refused',
  );
}

/** Not Handed In Yet's line. `said`: why it did not go in when the phone was online; '' when it was offline. */
export function waitingLine(photos: number, said: string) {
  const kept = (photos === 1 ? 'Your photo is' : 'Your ' + photos + ' photos are') + ' saved on this phone. ';
  if (said) return (photos ? kept : '') + said;
  return kept + 'They’ll send when you’re back online.';
}
