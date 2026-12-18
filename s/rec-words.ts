// @ts-check
/* rec-words.js — a plain sentence for every refusal the recording seam can give (s/rec-shape.js, RecShape.REFUSALS),
   for Your Recording, its card on Assignments and Returned for Revision. The screens show it in their own
   message line; nothing here is a toast. */
export const RecWords = (function () {
  'use strict';
  var WORDS: Record<string, string> = {
    locked: 'This recording has already been sent. Unsend it to change it.',
    grading_started: 'Your teacher has started grading this, so it cannot be changed now.',
    closed: 'This assignment is closed, so it cannot be changed or sent now.',
    uploading: 'A part is still uploading. Wait for it to finish, then try again.',
    nothing_to_send: 'Record something first, then send it.',
    bad_link: 'That is not a link. Copy the whole address and try again.',
    https_only: 'Links must start with https://. Copy the whole address and try again.',
    not_yours: 'Only the person who recorded a part can change its sound.',
    not_in_group: 'You are not in that group any more.',
    too_many_parts: 'This recording has as many parts as it can take. Delete one to add another.',
    bad_split: 'Move the playhead into the middle of the part, with some sound on each side, then press Split Here.',
    not_audio: 'That file is not a sound this page can keep. Record it again.',
    class_full: 'Your class has no room for more recordings. Tell your teacher.',
    too_many: 'Too many tries. Wait a minute, then try again.',
    revision_open: 'Your teacher asked for a revision. Open Returned for Revision to send it again.',
    not_found: 'That part is no longer there. Open Your Recording again.',
    signed_out: 'You are signed out. Scan or type your card to open your page again.',
    network: 'That did not work. Check your connection and try again.',
    not_ready: 'Recordings are not ready on this page yet. Try again later.',
    kind_off: 'Your teacher changed how to send this assignment.', // the same as Check and Send's (s/send-ways-held.js)
    // Not a refusal: Send Your Work could not read which recordings the student has started (s/rec.js).
    list_failed: 'Your recordings did not load. Check your internet. The page will try again.',
  };

  /** The sentence for a refusal; `fallback` (else the network one) for a lost connection or anything unknown.
   */
  function say(err: { code?: string; message?: string } | null | undefined, fallback?: string) {
    var code = String((err && (err.code || err.message)) || '');
    return (code !== 'network' && WORDS[code]) || fallback || WORDS.network;
  }

  return { say: say, WORDS: WORDS };
})();

window.RecWords = RecWords; // bridge until the classic files that read it import it
