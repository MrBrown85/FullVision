// @ts-check
/* A question changed while the student writes, in Demo Mode (s/quiz-changed.js; migration 2026120901 on the server).
   The sample's versions (st.versions, by question), the words the demo teacher gave a question (st.reworded) and each
   open try's first-shown versions (last.shown) are kept with the rest of the sample's progress, each answer's version
   in its try (last.seen), so the `quiz` and `quiz-save` routes answer as the server does. */
import { StudentQuizChanged } from './quiz-changed.js';

export const StudentQuizChangedDemo = (function () {
  'use strict';

  const whole = StudentQuizChanged.whole; // a version: a whole number from 1, else 0

  /** The sample's words for one question as the demo teacher left them. @param {any} st @param {any} qu */
  function demoQuestion(st, qu) {
    const w = st.reworded && st.reworded[qu.id];
    return w ? Object.assign({}, qu, { prompt: w }) : qu;
  }
  /** @param {any} st @param {string} id */
  function demoVersion(st, id) {
    return (st.versions && whole(st.versions[id])) || 1;
  }
  /** @param {any} st @param {any} last */
  function demoChanged(st, last) {
    if (!last || last.sentAt) return [];
    return Object.keys(last.answers || {})
      .filter(id => ((last.seen && whole(last.seen[id])) || 1) < demoVersion(st, id))
      .sort();
  }
  /** The `quiz` reply with the sample's words, versions and changed. @param {any} st @param {any} last @param {any} reply */
  function demoReply(st, last, reply) {
    reply.questions = reply.questions.map((/** @type {any} */ x) => demoQuestion(st, x));
    reply.versions = {};
    reply.questions.forEach((/** @type {any} */ x) => (reply.versions[x.id] = demoVersion(st, x.id)));
    // As the server keeps versions_shown: each question's version when this open try was first shown it.
    if (last && !last.sentAt) last.shown = Object.assign({}, reply.versions, last.shown || {});
    reply.changed = demoChanged(st, last);
    return reply;
  }
  /** A save in Demo Mode keeps the version shown, as quiz_save does. @param {any} st @param {any} last @param {any} body @param {any} reply */
  function demoSave(st, last, body, reply) {
    const now = demoVersion(st, body.question_id);
    last.seen = last.seen || {};
    if (body.answer == null) delete last.seen[body.question_id];
    else {
      const floor = Math.min((last.shown && whole(last.shown[body.question_id])) || now, now);
      const v = whole(body.version);
      last.seen[body.question_id] = v && v >= floor && v <= now ? v : now;
    }
    return Object.assign(reply, { version: now, changed: demoChanged(st, last) });
  }
  /** The demo teacher changes a question's words while the student writes. @param {any} st @param {string} id @param {string} words */
  function demoChange(st, id, words) {
    st.versions = st.versions || {};
    st.reworded = st.reworded || {};
    st.versions[id] = demoVersion(st, id) + 1;
    st.reworded[id] = String(words || '').trim() || st.reworded[id] || '';
    if (!st.reworded[id]) delete st.reworded[id];
    return true;
  }

  /** The test hook StudentPage._test.quizDemoChange(id, words): the sample loaded, changed and kept on the device.
   * @param {() => any} load @param {() => void} keep */
  function demoChanger(load, keep) {
    return (/** @type {string} */ id, /** @type {string} */ words) => {
      demoChange(load(), id, words);
      keep();
      return true;
    };
  }

  return { reply: demoReply, save: demoSave, change: demoChange, changer: demoChanger };
})();

window.StudentQuizChangedDemo = StudentQuizChangedDemo; // bridge until the classic files that read it import it
