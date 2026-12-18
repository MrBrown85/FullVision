// @ts-check
/* A question changed while the student writes, in Demo Mode (s/quiz-changed.js; migration 2026120901 on the server).
   The sample's versions (st.versions, by question), the words the demo teacher gave a question (st.reworded) and each
   open try's first-shown versions (last.shown) are kept with the rest of the sample's progress, each answer's version
   in its try (last.seen), so the `quiz` and `quiz-save` routes answer as the server does. */
import { StudentQuizChanged } from './quiz-changed.ts';
import type { QzAnswers } from './quiz-model.ts';

/** One try of Demo Mode's sample: the order it was shown in, the answers, when it began and was sent, and the
 *  versions each answer was given on (seen) and the open try was first shown (shown). */
export interface QzDemoAttempt {
  number: number;
  order: string[];
  answers: QzAnswers;
  at: string;
  sentAt: string;
  seen?: Record<string, number>;
  shown?: Record<string, number>;
}
/** The sample once the demo teacher returned it (s/quiz.ts demoReturn). */
export interface QzDemoReturned {
  shows: string;
  add_total: boolean;
  level: number;
  marked: {
    earned: number;
    possible: number;
    questions: Record<string, { earned: number; result: string; level?: number }>;
  };
  counted_try: number;
  at: string;
  wait: boolean;
  quizFix: { corrections: unknown; fixes_closed_at: string | null };
  fixes?: { question_id: string; answer: unknown; why?: string | null }[];
  fixedAt?: string;
}
/** Demo Mode's quiz progress, kept on the device. */
export interface QzDemoStore {
  attempts: QzDemoAttempt[];
  closed?: boolean;
  returned?: QzDemoReturned;
  versions?: Record<string, number>;
  reworded?: Record<string, string>;
}

export const StudentQuizChangedDemo = (function () {
  'use strict';

  const whole = StudentQuizChanged.whole; // a version: a whole number from 1, else 0

  /**
   * The sample's words for one question as the demo teacher left them.
   **/
  function demoQuestion(st: QzDemoStore, qu: StudentQuizRawQuestion) {
    const w = st.reworded && st.reworded[qu.id!];
    return w ? Object.assign({}, qu, { prompt: w }) : qu;
  }
  function demoVersion(st: QzDemoStore, id: string) {
    return (st.versions && whole(st.versions[id])) || 1;
  }
  function demoChanged(st: QzDemoStore, last: QzDemoAttempt | undefined) {
    if (!last || last.sentAt) return [];
    return Object.keys(last.answers || {})
      .filter(id => ((last.seen && whole(last.seen[id])) || 1) < demoVersion(st, id))
      .sort();
  }
  /**
   * The `quiz` reply with the sample's words, versions and changed.
   **/
  function demoReply(st: QzDemoStore, last: QzDemoAttempt | undefined, reply: StudentRouteReply) {
    reply.questions = reply.questions!.map(x => demoQuestion(st, x));
    reply.versions = {};
    reply.questions.forEach(x => (reply.versions![x.id!] = demoVersion(st, x.id!)));
    // As the server keeps versions_shown: each question's version when this open try was first shown it.
    if (last && !last.sentAt) last.shown = Object.assign({}, reply.versions, last.shown || {});
    reply.changed = demoChanged(st, last);
    return reply;
  }
  /**
   * A save in Demo Mode keeps the version shown, as quiz_save does.
   **/
  function demoSave(st: QzDemoStore, last: QzDemoAttempt, body: StudentRouteBody, reply: StudentRouteReply) {
    const now = demoVersion(st, body.question_id!);
    last.seen = last.seen || {};
    if (body.answer == null) delete last.seen[body.question_id!];
    else {
      const floor = Math.min((last.shown && whole(last.shown[body.question_id!])) || now, now);
      const v = whole(body.version);
      last.seen[body.question_id!] = v && v >= floor && v <= now ? v : now;
    }
    return Object.assign(reply, { version: now, changed: demoChanged(st, last) });
  }
  /**
   * The demo teacher changes a question's words while the student writes.
   **/
  function demoChange(st: QzDemoStore, id: string, words: string) {
    st.versions = st.versions || {};
    st.reworded = st.reworded || {};
    st.versions[id] = demoVersion(st, id) + 1;
    st.reworded[id] = String(words || '').trim() || st.reworded[id] || '';
    if (!st.reworded[id]) delete st.reworded[id];
    return true;
  }

  /** The test hook StudentPage._test.quizDemoChange(id, words): the sample loaded, changed and kept on the device.
   **/
  function demoChanger(load: () => QzDemoStore, keep: () => void) {
    return (id: string, words: string) => {
      demoChange(load(), id, words);
      keep();
      return true;
    };
  }

  return { reply: demoReply, save: demoSave, change: demoChange, changer: demoChanger };
})();

window.StudentQuizChangedDemo = StudentQuizChangedDemo; // bridge until the classic files that read it import it
