// @ts-check
/* rec-words.js — a plain sentence for every refusal the recording seam can give (s/rec-shape.js, RecShape.REFUSALS),
   for Your Recording, its card on Assignments and Returned for Revision. The screens show it in their own
   message line; nothing here is a toast. */
export const RecWords = (function () {
  'use strict';
  const WORDS: Record<string, string> = {
    locked: 'This recording is already handed in. Withdraw it to change it.',
    grading_started: 'Grading has started, so this recording cannot be changed now.',
    closed: 'This assignment is closed, so the recording cannot be changed or handed in now.',
    uploading: 'A part is still uploading. Wait for it to finish, then try again.',
    nothing_to_send: 'Add a recording first, then hand it in.',
    bad_link: 'This is not a valid link. Copy the whole address and try again.',
    https_only: 'Links must start with https://. Copy the whole address and try again.',
    not_yours: 'Only the person who recorded a part can change its sound.',
    not_in_group: 'You are no longer in this group.',
    too_many_parts: 'This recording has the maximum number of parts. Delete one to add another.',
    bad_split: 'Move the playhead into the middle of the part, with some sound on each side, then choose Split.',
    not_audio: 'This sound could not be saved. Record it again.',
    class_full: 'The class has no space for more recordings. Tell your teacher.',
    too_many: 'Too many attempts. Wait one minute, then try again.',
    revision_open: 'Your teacher asked for a revision. Open Returned for Revision to hand it in again.',
    not_found: 'This part is no longer available. Close this recording and open it again.',
    signed_out: 'You are signed out. Scan or type your card to open your page again.',
    network: 'The change was not saved. Check the internet connection and try again.',
    not_ready: 'Recordings are not ready on this page yet. Try again later.',
    kind_off: 'Your teacher changed how this assignment is handed in.', // the same as Check and Send's (s/send-ways-held.js)
    // Not a refusal: Send Your Work could not read which recordings the student has started (s/rec.js).
    list_failed: 'The recordings did not load. Check the internet connection. The page will try again.',
  };

  /** The sentence for a refusal; `fallback` (else the network one) for a lost connection or anything unknown.
   */
  function say(err: { code?: string; message?: string } | null | undefined, fallback?: string) {
    const code = String((err && (err.code || err.message)) || '');
    return (code !== 'network' && WORDS[code]) || fallback || WORDS.network;
  }

  return { say: say, WORDS: WORDS };
})();

window.RecWords = RecWords; // bridge until the classic files that read it import it
