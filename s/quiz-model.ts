// @ts-check
/* A quiz on the student's page: the model (docs/plans/quizzes-plan.md, slice
   Q3b; the contract is migrations/local-test/quizzes-contract.md, "The
   student's side (MQ2)"). No page, no network and no clock of its own here:
   s/quiz.js asks the routes, s/quiz-view.js draws, and this file knows what a
   reply means, what an answer is, what is left, and how answers are saved.

   A model is the `quiz` route's answer read key by key; anything else in a
   reply is left where it is. The questions are in the student's own order
   (the server made it once and keeps it) and are never reordered here. The
   answer key is not on the device: a reply holds no hint of it, and nothing
   here asks for one.

   Saving (createSaver): each answer is saved as it changes, one `quiz-save`
   per question at a time, the latest value winning, after a short pause so a
   box being typed in is not saved on every key. A save that does not land
   (no connection, a busy server) is kept and sent again, quietly, and
   when the browser says it is online; what is waiting is also kept in this
   tab's sessionStorage, under the student's enrolment and the piece, so a
   page opened again finds it. Everything kept goes at every sign-out
   (wipeKept). A save that waits shows only as the quiet line the screen draws from `status`; an answer the server
   refuses (bad_answer) never shows as saved: `notSaved` names it until it is changed (s/quiz-changed.ts). */
import { StudentQuizBlanks } from './quiz-blanks.ts';
import { StudentQuizLevel } from './quiz-level.ts';
import { StudentQuizMatch } from './quiz-match.ts';
import { StudentQuizNumber } from './quiz-number.ts';
import { StudentQuizPassage } from './quiz-passage.ts';
import { StudentQuizPicture } from './quiz-picture.ts';
import { quizAnswerText, quizKeepPassages } from '../shared/quiz-try-rules.ts';

export type SaveStatus = { kind: 'idle' | 'saving' | 'saved' | 'offline' | 'refused'; at: number; notSaved?: string[] };
/** The answers of a try: a question's id to what the student answered (its kind says what that is). */
export type QzAnswers = Record<string, unknown>;
/** The answers waiting to be saved, each as it would be sent. */
export type QzPending = Record<string, { value: unknown }>;
/** What the kinds with a body of their own (and Number and Text) each offer to read and to say an answer. */
interface BodiedKit {
  bodyFrom?(raw: unknown): QzBody | null;
  kept(q: QzQuestion, v: unknown): unknown;
  describe(q: QzQuestion, a: unknown): string;
}
export type SaverEnv = {
  send: (qid: string, answer: unknown) => Promise<StudentRouteReply | null>;
  onStatus?: (s: SaveStatus) => void;
  onStop?: (code: string, res: StudentRouteReply) => void;
  onSessionOver?: (res: StudentRouteReply) => void;
  persist?: (pending: QzPending) => void;
  set?: (fn: () => void, ms: number) => number;
  clear?: (id: number) => void;
  now?: () => number;
  pause?: number;
  pauseNow?: number;
};

/** Fill in the Blanks' body: text pieces and { id } blanks, and the Word Bank if there is one. */
export interface QzBlanksBody {
  parts: (string | { id: string })[];
  bank: string[] | null;
}
/** Matching's body: the items, and whether one match may be used twice. */
export interface QzMatchBody {
  items: { id: string; text: string }[];
  reuse: boolean;
}
/** Number With a Unit's body. */
export interface QzNumberBody {
  unit?: string;
  unit_hidden?: boolean;
  fractions?: boolean;
}
/** A Text question's body: Long Answer, and the four level descriptors when it is assessed by level. */
export interface QzLevelBody {
  long: boolean;
  levels: string[] | null;
}
export type QzBody = QzBlanksBody | QzMatchBody | QzNumberBody | QzLevelBody;

/** One question of a quiz, as the page reads it from the `quiz` route. `B` is the body of the kind that reads it. */
export interface QzQuestion<B extends QzBody | null = QzBody | null> {
  id: string;
  number: number;
  kind: string;
  prompt: string;
  points: number;
  multiple: boolean;
  choices: { id: string; text: string }[] | null;
  body: B;
  passage: { id: string; title: string; text: string } | null;
  picture: string | null;
}

/** A quiz try as the page keeps it: the `quiz` route's answer, read key by key. */
export interface QzModel {
  tries: number;
  triesLeft: number | null;
  closed: boolean;
  closesOn: string;
  tryNumber: number;
  sent: boolean;
  sentAt: string;
  startedAt: string;
  reopened: boolean;
  sentTries: number;
  canAnswer: boolean;
  canTryAgain: boolean;
  questions: QzQuestion[];
  answers: QzAnswers;
}

/** A fix being written under Fix It (s/quiz-fix.ts). */
export interface QzFixDraft {
  answer: unknown;
  why: string;
  typed?: string;
}
/** One question of a returned quiz: the question, the student's answer, and how it was marked. */
export interface QzReturnedQuestion extends QzQuestion {
  yours: unknown;
  result: string | null;
  level: number;
  answer: unknown;
  accepted: unknown[];
  note: string;
  why: string;
  /** Corrections (s/quiz-fix.ts): whether it can be fixed, the fix sent, the fix being written. */
  canFix?: boolean;
  fix?: { answer: unknown; why: string } | null;
  fixDraft?: QzFixDraft;
}
/** A returned quiz as the page keeps it: the `quiz-result` route's answer read key by key, with Corrections on it. */
export interface QzBack {
  shows: string;
  total: { earned: number; possible: number } | null;
  questions: QzReturnedQuestion[];
  wait: boolean;
  corrections?: { back: string; sent: boolean; closed: boolean };
  fixState?: { busy?: boolean; message?: string };
}

/** The quiz open (or last open) on the page (s/quiz.ts). */
export interface QzOpen {
  aid: string;
  student: string;
  title: string;
  course: string;
  due: string;
  mode: string;
  m: QzModel | null;
  answers: QzAnswers;
  status: SaveStatus;
  message: string;
  note: string;
  busy: boolean;
  noRetry: boolean;
  saver: ReturnType<typeof StudentQuizModel.createSaver> | null;
  scroll: number;
  back: QzBack | null;
  /** A question changed while the student writes (s/quiz-changed.ts): each question's version, the changed ones, the
   * version each answer was given at, and the words not yet drawn. */
  versions?: Record<string, number>;
  changed?: Record<string, true>;
  answeredAt?: Record<string, number>;
  nextVersions?: Record<string, number> | null;
  asking?: boolean;
  askAgain?: boolean;
}

/** What s/quiz.ts hands the Corrections screen file (s/quiz-fix.ts): the quiz open, the routes, a redraw, and the
 *  returned view asked for again, kept. */
export interface QzHost {
  open: () => QzOpen | null;
  ask: (route: string, body: StudentRouteBody, student?: string) => Promise<StudentRouteReply>;
  paint: (focus?: string) => void;
  keep: (aid: string, got: QzBack) => void;
}

export const StudentQuizModel = (function () {
  'use strict';

  const KINDS = { choice: 1, true_false: 1, number: 1, text: 1, short: 1, blanks: 1, match: 1, order: 1 };
  const BODIED: () => Record<string, BodiedKit> = () => ({
    blanks: StudentQuizBlanks,
    match: StudentQuizMatch,
    order: StudentQuizOrder,
  });
  const NUMBER_MAX = 1e12;
  const TEXT_MAX = 5000;
  const CHOICES_MAX = 20;
  const KEPT = 'fv-s-quiz-';
  // The server says these on a save: the quiz stopped taking answers (sent here or elsewhere, closed).
  const STOPS = { sent: 1, quiz_closed: 1, no_tries_left: 1 };
  const SESSION_OVER: Record<string, number> = { signed_out: 1, card_stopped: 1, card_expired: 1, closed: 1 };

  function str(v: unknown): string {
    return typeof v === 'string' ? v : '';
  }
  function has(map: Record<string, unknown>, key: unknown): key is string {
    return typeof key === 'string' && Object.prototype.hasOwnProperty.call(map, key);
  }
  function whole(n: unknown) {
    return typeof n === 'number' && isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  }

  /* ── A reply ─────────────────────────────────────────────── */

  function questionFrom(raw: StudentQuizRawQuestion | null | undefined): QzQuestion | null {
    if (!raw || typeof raw !== 'object' || !str(raw.id) || !has(KINDS, raw.kind) || !str(raw.prompt).trim())
      return null;
    let choices = null;
    if (raw.kind === 'choice' || raw.kind === 'match' || raw.kind === 'order') {
      const list = (Array.isArray(raw.choices) ? raw.choices : [])
        .filter(function (c) {
          return c && str(c.id) && typeof c.text === 'string';
        })
        .map(function (c) {
          return { id: String(c.id), text: String(c.text) };
        })
        .slice(0, CHOICES_MAX);
      if (list.length < 2) return null;
      choices = list;
    }
    const own = BODIED()[raw.kind];
    const kit = raw.kind === 'number' ? StudentQuizNumber : raw.kind === 'text' ? StudentQuizLevel : own;
    const body = kit?.bodyFrom?.(raw.body) || null;
    if (own && own.bodyFrom && !body) return null;
    return {
      id: String(raw.id),
      number: whole(raw.number),
      kind: String(raw.kind),
      prompt: String(raw.prompt),
      points: whole(raw.points),
      multiple: raw.kind === 'choice' && raw.multiple === true,
      choices: choices,
      body: body,
      passage: StudentQuizPassage.from(raw.passage),
      picture: StudentQuizPicture.from(raw), // a picture under its words (T6)
    };
  }

  function answerKept(q: QzQuestion, v: unknown) {
    if (q.kind === 'choice') {
      if (!Array.isArray(v)) return undefined;
      const ids = (q.choices || []).map(function (c) {
        return c.id;
      });
      const keep = v.filter(function (x, i) {
        return typeof x === 'string' && ids.indexOf(x) >= 0 && v.indexOf(x) === i;
      });
      return keep.length ? keep : undefined;
    }
    if (q.kind === 'true_false') return typeof v === 'boolean' ? v : undefined;
    if (q.kind === 'number') return StudentQuizNumber.kept(q, v);
    if (q.kind === 'text' || q.kind === 'short') return quizAnswerText(v) !== '' ? v : undefined;
    return BODIED()[q.kind] ? BODIED()[q.kind].kept(q, v) : undefined;
  }

  /**
   * The `quiz` route's answer, or null when it is not one this screen can draw (it says what the
   * contract says, with every question one the page knows how to draw).
   **/
  function fromReply(res: StudentRouteReply): QzModel | null {
    if (!res || res.ok !== true || !Array.isArray(res.questions)) return null;
    let questions = [];
    for (let i = 0; i < res.questions.length; i++) {
      const q = questionFrom(res.questions[i]);
      if (!q) return null;
      questions.push(q);
    }
    questions = quizKeepPassages(questions);
    const quiz: Partial<NonNullable<StudentRouteReply['quiz']>> =
      res.quiz && typeof res.quiz === 'object' ? res.quiz : {};
    const t = res.try && typeof res.try === 'object' ? res.try : null;
    const given = res.answers && typeof res.answers === 'object' && !Array.isArray(res.answers) ? res.answers : {};
    const answers: QzAnswers = {};
    questions.forEach(function (q) {
      const kept = has(given, q.id) ? answerKept(q, given[q.id]) : undefined;
      if (kept !== undefined) answers[q.id] = kept;
    });
    return {
      tries: whole(quiz.tries),
      triesLeft: typeof quiz.tries_left === 'number' && isFinite(quiz.tries_left) ? whole(quiz.tries_left) : null,
      closed: quiz.closed === true,
      closesOn: str(quiz.closes_on).slice(0, 10),
      tryNumber: t ? whole(t.number) : 0,
      sent: !!t && t.sent === true,
      sentAt: t ? str(t.sent_at) : '',
      startedAt: t ? str(t.started_at) : '',
      reopened: !!t && t.reopened === true,
      sentTries: whole(res.sent_tries),
      canAnswer: res.can_answer === true && !!t && t.sent !== true,
      canTryAgain: res.can_try_again === true,
      questions: questions,
      answers: answers,
    };
  }

  /* ── What is answered, what is left ──────────────────────── */

  function isAnswered(q: QzQuestion, a: unknown) {
    return answerKept(q, a) !== undefined;
  }

  function counts(
    m: { questions: QzQuestion[] },
    answers: QzAnswers,
  ): { total: number; done: number; left: number; next: number; unanswered: number[] } {
    const unanswered: number[] = [];
    m.questions.forEach(function (q, i) {
      if (!isAnswered(q, answers[q.id])) unanswered.push(i + 1);
    });
    return {
      total: m.questions.length,
      done: m.questions.length - unanswered.length,
      left: unanswered.length,
      next: unanswered.length ? unanswered[0] : 0,
      unanswered: unanswered,
    };
  }

  /* ── What a press or a key makes of an answer ────────────── */

  /**
   * A number as typed: nothing (cleared), a number, or not a number. A comma is a decimal comma
   * when it is the only one ("3,5").
   **/
  function parseNumber(text: string): { ok: true; value: number | null } | { ok: false } {
    let t = String(text == null ? '' : text).trim();
    if (t === '') return { ok: true, value: null };
    if (/^[-+]?\d+,\d+$/.test(t)) t = t.replace(',', '.');
    if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return { ok: false };
    const n = Number(t);
    return isFinite(n) && Math.abs(n) <= NUMBER_MAX ? { ok: true, value: n } : { ok: false };
  }

  /** A text answer as it is saved: trimmed as the server trims it (shared/quiz-try-rules.js), nothing when that is
     empty, cut at TEXT_MAX code points as Postgres counts them, never in the middle of an emoji.*/
  function textValue(s: string): string | null {
    const t = Array.from(quizAnswerText(String(s == null ? '' : s)))
      .slice(0, TEXT_MAX)
      .join('');
    return t === '' ? null : t;
  }

  /**
   * The answer after one choice is pressed: one answer replaces, several toggle (at most 20).
   **/
  function choiceNext(q: { multiple: boolean }, current: unknown, id: string): string[] | null {
    if (!q.multiple) return [id];
    const now = Array.isArray(current) ? current.filter(Boolean) : [];
    const at = now.indexOf(id);
    if (at >= 0) now.splice(at, 1);
    else if (now.length < CHOICES_MAX) now.push(id);
    return now.length ? now : null;
  }

  /**
   * The words for an answer that is shown, not drawn as a control.
   **/
  function describe(q: QzQuestion, a: unknown) {
    if (q.kind === 'short' && Array.isArray(a)) return a.join('; ');
    if (BODIED()[q.kind] || q.kind === 'number') return (BODIED()[q.kind] || StudentQuizNumber).describe(q, a);
    const v = answerKept(q, a);
    if (v === undefined) return '';
    if (q.kind === 'choice') {
      return (v as string[])
        .map(function (id) {
          const c = (q.choices || []).filter(function (x) {
            return x.id === id;
          })[0];
          return c ? c.text : '';
        })
        .filter(Boolean)
        .join(', ');
    }
    if (q.kind === 'true_false') return v ? 'True' : 'False';
    return String(v);
  }

  /* ── Saving as the student goes ──────────────────────────── */

  /**
   * The saver of one try's answers. `send(qid, answer)` is the route, `set`/`clear` the timers
   * (tests give their own), `persist(pending)` keeps what is waiting.
   **/
  function createSaver(env: SaverEnv) {
    const set = env.set || ((fn, ms) => setTimeout(fn, ms));
    const clear = env.clear || (id => clearTimeout(id));
    const now = env.now || (() => Date.now());
    const PAUSE = env.pause == null ? 700 : env.pause;
    const PAUSE_NOW = env.pauseNow == null ? 150 : env.pauseNow;
    let pending: QzPending = {};
    const flying: Record<string, Promise<void> | undefined> = {};
    let timers: Record<string, number> = {};
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let backoff = 0;
    let stopped = false;
    let lastAt = 0;
    let offline = false;
    let shown: SaveStatus = { kind: 'idle', at: 0 };
    const refused: Record<string, true> = {}; // the server refused their answer, and the student hasn't changed it

    function status(): SaveStatus {
      const notSaved = Object.keys(refused);
      const kind: SaveStatus['kind'] = Object.keys(pending).length
        ? offline
          ? 'offline'
          : 'saving'
        : notSaved.length
          ? 'refused'
          : lastAt
            ? 'saved'
            : 'idle';
      return { kind: kind, at: lastAt, notSaved: notSaved };
    }
    function tell() {
      const s = status();
      if (s.kind === shown.kind && s.at === shown.at && String(s.notSaved) === String(shown.notSaved)) return;
      shown = s;
      if (env.onStatus) env.onStatus(s);
    }
    function keep() {
      if (env.persist) env.persist(JSON.parse(JSON.stringify(pending)));
    }
    function same(qid: string, snap: string) {
      return !!pending[qid] && JSON.stringify(pending[qid].value) === snap;
    }

    function run(qid: string): Promise<void> {
      if (stopped || !pending[qid]) return Promise.resolve();
      const inFlight = flying[qid];
      if (inFlight) return inFlight;
      if (timers[qid]) {
        clear(timers[qid]);
        delete timers[qid];
      }
      const value = pending[qid].value;
      const snap = JSON.stringify(value);
      const p = Promise.resolve()
        .then(function () {
          return env.send(qid, value);
        })
        .then(null, (): StudentRouteReply => ({ ok: false, error: 'network' }))
        .then(function (res) {
          delete flying[qid];
          if (stopped) return;
          const e = res && res.ok !== true ? String((res && res.error) || 'network') : '';
          if (!e) {
            offline = false;
            backoff = 0;
            const at = res && typeof res.saved_at === 'string' ? Date.parse(res.saved_at) : NaN;
            lastAt = isNaN(at) ? now() : at;
            if (same(qid, snap)) {
              delete pending[qid];
              keep();
            } else if (pending[qid] && !timers[qid]) {
              timers[qid] = set(function () {
                delete timers[qid];
                run(qid);
              }, PAUSE_NOW);
            }
            tell();
            return;
          }
          if (has(SESSION_OVER, e)) {
            stop();
            if (env.onSessionOver) env.onSessionOver(res!);
            return;
          }
          if (has(STOPS, e)) {
            // The try is over (sent on another phone, or the quiz closed): nothing more can be saved.
            pending = {};
            keep();
            stop();
            if (env.onStop) env.onStop(e, res!);
            return;
          }
          if (e === 'bad_answer' || e === 'not_found') {
            // This one answer can never be saved as it is: let it go, and the student is told it isn't saved.
            if (same(qid, snap)) delete pending[qid];
            if (e === 'bad_answer' && !pending[qid]) refused[qid] = true;
            keep();
            tell();
            if (env.onStop && e === 'not_found') env.onStop(e, res!);
            return;
          }
          // No connection, a busy server, the hourly limit, a server error: kept, sent again later.
          if (e === 'network') offline = true;
          again(e === 'too_many' ? Math.min(Math.max(whole(res && res.retry_after_s), 1), 120) * 1000 : 0);
          tell();
        });
      flying[qid] = p;
      return p;
    }

    function again(wait: number) {
      if (retryTimer || stopped) return;
      const ms = wait || Math.min(3000 * Math.pow(2, backoff), 30000);
      backoff += 1;
      retryTimer = set(function () {
        retryTimer = null;
        Object.keys(pending).forEach(run);
      }, ms);
    }

    function soon(qid: string, ms: number) {
      if (timers[qid]) clear(timers[qid]);
      timers[qid] = set(function () {
        delete timers[qid];
        run(qid);
      }, ms);
    }

    function stop() {
      stopped = true;
      Object.keys(timers).forEach(function (k) {
        clear(timers[k]);
      });
      timers = {};
      if (retryTimer) clear(retryTimer);
      retryTimer = null;
    }

    return {
      /**
       * An answer changed: `value` is what would be saved (null clears). `quick` for a press (a
       * choice), which waits less than typing does.
       *
       */
      queue: function (qid: string, value: unknown, quick: boolean) {
        if (stopped) return;
        delete refused[qid];
        pending[qid] = { value: value === undefined ? null : value };
        keep();
        if (!flying[qid]) soon(qid, quick ? PAUSE_NOW : PAUSE);
        tell();
      },
      /** What an earlier page left waiting, sent now.*/
      load: function (kept: QzPending) {
        Object.keys(kept || {}).forEach(function (qid) {
          if (stopped) return;
          pending[qid] = { value: kept[qid].value };
          soon(qid, PAUSE_NOW);
        });
        keep();
        tell();
      },
      /** Everything waiting is sent now; a Promise of true when none is left waiting.*/
      flush: function (): Promise<boolean> {
        function loop(n: number): Promise<boolean> {
          const ids = Object.keys(pending);
          if (!ids.length) return Promise.resolve(true);
          if (stopped || n > 3) return Promise.resolve(false);
          return Promise.all(ids.map(run)).then(function () {
            return Object.keys(pending).length && !offline ? loop(n + 1) : !Object.keys(pending).length;
          });
        }
        if (retryTimer) {
          clear(retryTimer);
          retryTimer = null;
        }
        return loop(0);
      },
      /** The browser is back online: what is waiting goes now. */
      online: function () {
        if (stopped) return;
        offline = false;
        if (retryTimer) {
          clear(retryTimer);
          retryTimer = null;
        }
        backoff = 0;
        Object.keys(pending).forEach(run);
        tell();
      },
      status: status,
      /** The questions whose answer the server refused, not changed since: Send goes back to the first. */
      refused: (): string[] => (stopped ? [] : Object.keys(refused)),
      waiting: function () {
        return stopped ? 0 : Object.keys(pending).length;
      },
      stop: stop,
    };
  }

  /* ── What comes back (quiz-result, slice Q5b) ────────────────
     The `quiz-result` route's answer read key by key
     (migrations/local-test/quizzes-contract.md, "MQ3, the returned view"). Only
     `returned: true` with a `shows` this page knows is a result; anything else
     (a missing route, `returned: false`, a reply of another shape) is null and
     the screen shows what it did before. With `grade` no question is read even
     if one was sent; a question's right answer, other accepted answers and
     "why" line are read only with `answers`. Nothing here is kept: s/quiz.js holds a result in memory
     and lets it go at every way out. */
  const SHOWS = { grade: 1, right: 1, answers: 1 };
  const RESULTS = { right: 1, partly: 1, wrong: 1, waiting: 1, out: 1, level: 1 };
  const WHY_MAX = 500;
  const NOTE_MAX = 1000;

  /**
   * The key's answer for a question, or undefined.
   **/
  function keyKept(q: QzQuestion, v: unknown) {
    if (q.kind === 'choice') {
      if (!Array.isArray(v)) return undefined;
      const ids = (q.choices || []).map(function (c) {
        return c.id;
      });
      const keep = v.filter(function (x, i) {
        return typeof x === 'string' && ids.indexOf(x) >= 0 && v.indexOf(x) === i;
      });
      return keep.length ? keep : undefined;
    }
    if (q.kind === 'true_false') return typeof v === 'boolean' ? v : undefined;
    if (q.kind === 'number') return StudentQuizNumber.kept(q, v);
    if (q.kind === 'blanks') return StudentQuizBlanks.keyKept(q as QzQuestion<QzBlanksBody>, v);
    if (q.kind === 'match' || q.kind === 'order') return BODIED()[q.kind].kept(q, v);
    if (q.kind !== 'short') return undefined;
    // A Short Answer's key is its accepted answers; one counted right by the teacher is a single answer.
    const words = typeof v === 'string' ? [v] : v;
    return Array.isArray(words) && words.length && words.every(x => typeof x === 'string') ? words : undefined;
  }

  function points(n: unknown) {
    return typeof n === 'number' && isFinite(n) && n >= 0 && n <= 1e9 ? n : null;
  }

  function resultFrom(res: StudentRouteReply): QzBack | null {
    if (!res || typeof res !== 'object' || res.ok !== true || res.returned !== true) return null;
    const shows = typeof res.shows === 'string' && has(SHOWS, res.shows) ? res.shows : '';
    if (!shows) return null;
    let total: { earned: number; possible: number } | null = null;
    if (res.total && typeof res.total === 'object') {
      const earned = points(res.total.earned);
      const possible = points(res.total.possible);
      if (earned !== null && possible !== null) total = { earned: earned, possible: possible };
    }
    let questions: QzReturnedQuestion[] = [];
    if (shows !== 'grade') {
      if (!Array.isArray(res.questions)) return null;
      for (let i = 0; i < res.questions.length; i++) {
        const raw = res.questions[i];
        const q = questionFrom(raw);
        if (!q) return null;
        const key = shows === 'answers' ? keyKept(q, raw.answer) : undefined;
        const also =
          shows === 'answers' && Array.isArray(raw.accepted)
            ? raw.accepted.map(function (a: unknown) {
                return keyKept(q!, a);
              })
            : [];
        questions.push({
          // number: set below, once the passages' questions are together
          id: q.id,
          kind: q.kind,
          prompt: q.prompt,
          points: q.points,
          multiple: q.multiple,
          choices: q.choices,
          body: q.body,
          passage: q.passage,
          picture: q.picture,
          yours: answerKept(q, raw.your_answer),
          result: typeof raw.result === 'string' && has(RESULTS, raw.result) ? raw.result : null,
          level: StudentQuizLevel.levelFrom(q, raw.level), // assessed by level (T8): 1 to 4, or 0
          answer: key,
          accepted: also.filter(function (a: unknown) {
            return a !== undefined;
          }),
          note: typeof raw.note === 'string' ? raw.note.trim().slice(0, NOTE_MAX) : '',
          why: shows === 'answers' && typeof raw.why === 'string' ? raw.why.trim().slice(0, WHY_MAX) : '',
        } as QzReturnedQuestion);
      }
    }
    // A passage's questions together, numbered as shown.
    questions = quizKeepPassages(questions).map((x, n) => Object.assign(x, { number: n + 1 }));
    const out = { shows: shows, total: total, questions: questions, wait: res.wait === true }; // wait: Writes Later
    return window.StudentQuizFix ? window.StudentQuizFix.from(res, out) : out; // Corrections (s/quiz-fix.js)
  }

  /** A quiz total's number as words ("7", "7.5"): as constants.js's formatPoints writes it.*/
  function figure(n: number) {
    return typeof formatPoints === 'function' ? formatPoints(n) : String(n);
  }

  /* ── What is kept on this tab ────────────────────────────── */

  function keptKey(enrollment: string, aid: string) {
    return KEPT + enrollment + '-' + aid;
  }
  const written: Record<string, boolean> = {}; // what this page wrote, so a sign-out removes it even where storage cannot be listed
  function keepPending(enrollment: string, aid: string, pending: QzPending) {
    try {
      const k = keptKey(enrollment, aid);
      if (Object.keys(pending).length) {
        sessionStorage.setItem(k, JSON.stringify(pending));
        written[k] = true;
      } else {
        sessionStorage.removeItem(k);
        delete written[k];
      }
    } catch (e) {
      /* private mode: the answers stay on the page */
    }
  }
  function keptPending(enrollment: string, aid: string): QzPending {
    try {
      const all = JSON.parse(sessionStorage.getItem(keptKey(enrollment, aid)) || 'null');
      return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    } catch (e) {
      return {};
    }
  }
  // Every quiz answer kept on this tab, at every sign-out and when no one is signed in; or only those `mine` says yes to.
  function wipeKept(mine: (enrollment: string) => boolean = () => true) {
    try {
      const names = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.indexOf(KEPT) === 0) names.push(k);
      }
      names.concat(Object.keys(written)).forEach(function (k) {
        if (!mine(k.slice(KEPT.length, KEPT.length + 36))) return; // the enrollment, a UUID
        delete written[k];
        sessionStorage.removeItem(k);
      });
    } catch (e) {
      /* nothing kept */
    }
  }

  return {
    SESSION_OVER: SESSION_OVER,
    fromReply: fromReply,
    resultFrom: resultFrom,
    figure: figure,
    answerKept: answerKept,
    isAnswered: isAnswered,
    counts: counts,
    parseNumber: parseNumber,
    textValue: textValue,
    choiceNext: choiceNext,
    describe: describe,
    createSaver: createSaver,
    keepPending: keepPending,
    keptPending: keptPending,
    wipeKept: wipeKept,
  };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { StudentQuizModel });
