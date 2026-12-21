// @ts-check
/* A question the teacher changed while the student writes (Quiz Answers Board, Stage 3, artboard PhoneChanged;
   docs/decisions/2026-12-09-quiz-changed-while-writing.md).

   The server counts what the student sees of each question (its version, migrations/2026120901) and keeps with each
   answer the version the page showed when it was given. The `quiz` route sends `versions` (each question's, by id)
   and `changed` (the questions this open try answered before their latest change); `quiz-save` takes the `version`
   shown and answers the question's version now and the try's `changed` list again.

   What the student sees: on a question in `changed`, "Changed" where Answered stands, and under the question "Your
   teacher changed this question. Check your answer." with Keep My Answer. Their answer stays as it was: nothing here
   clears or resets it. The notice goes when they answer it again or press Keep My Answer (either saves the answer to
   the version shown), or send the quiz. Pick Up Where You Left Off says how many changed, and Carry On goes to the
   first of them.

   How the page learns of a change while it is open: at the next save. A save whose question has moved on, or whose
   `changed` names a question this page has not marked, asks `quiz` again quietly and draws each card whose words
   changed in place, never the one being typed in (that one waits until focus leaves it), with no repaint, no scroll
   and nothing else said. A question the teacher added or took off is left to the next open, as before.

   Demo Mode: s/quiz-changed-demo.js keeps the sample's versions as the server does, and the demo teacher changes a
   question with StudentPage._test.quizDemoChange (a test or a tour), so the same screen shows.

   Behind the build switch quizBlocks (Stage 3). The key never comes this way: a key change moves no version. */
import { BuildFlags } from '../shared/build-flags.ts';
import { StudentQuizModel } from './quiz-model.ts';
import { StudentQuizPicture } from './quiz-picture.ts';
import { esc } from '../shared/html.ts';
import type { QzAnswers, QzModel, QzOpen, QzPending, QzQuestion } from './quiz-model.ts';

export const StudentQuizChanged = (function () {
  'use strict';

  const NOTE = 'Your teacher changed this question. Check your answer.';
  const CHIP = '<span class="sp-quiz-chg">Changed</span>';
  const KEEP = 'Keep Answer';
  const TICK = 'M5 12.5l4.5 4.5L19 7.5';
  /** The note and Keep My Answer under a changed question's words.*/
  const noteHtml = (id: string) =>
    '<div class="sp-quiz-chg-box"><p class="sp-quiz-chg-note">' +
    esc(NOTE) +
    '</p><button type="button" class="sp-quiz-keep" data-act="quiz-keep" data-q="' +
    esc(id) +
    '"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' +
    TICK +
    '"/></svg><span>' +
    KEEP +
    '</span></button></div>';
  let env: {
    ask: (route: string, body: StudentRouteBody, student?: string) => Promise<StudentRouteReply | null>;
    live: (q: QzOpen) => boolean;
    root: () => Element | null;
    paint: () => void;
    free: (run: () => void) => void;
  } = {
    ask: () => Promise.resolve(null),
    live: () => false,
    root: () => null,
    paint: () => {},
    free: run => run(),
  };

  function on() {
    return BuildFlags.on('quizBlocks');
  }
  function whole(n: unknown) {
    return typeof n === 'number' && Number.isInteger(n) && n >= 1 ? n : 0;
  }
  function versionsOf(v: unknown): Record<string, number> {
    const out: Record<string, number> = {};
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
    Object.keys(v).forEach(k => {
      const n = whole((v as Record<string, unknown>)[k]);
      if (n) out[k] = n;
    });
    return out;
  }
  function setOf(v: unknown): Record<string, true> {
    const out: Record<string, true> = {};
    (Array.isArray(v) ? v : []).forEach(id => {
      if (typeof id === 'string' && id) out[id] = true;
    });
    return out;
  }
  function sel(id: string) {
    return '[data-qbox="' + String(id).replace(/["\\]/g, '') + '"]';
  }

  /** The page's own ask and checks, once (s/quiz.js).*/
  function use(e: typeof env) {
    env = e;
  }

  /**
   * A `quiz` reply's versions and changed, onto the quiz open.
   **/
  function adopt(q: QzOpen, res: StudentRouteReply) {
    q.versions = versionsOf(res && res.versions);
    q.changed = on() ? setOf(res && res.changed) : {};
  }

  /**
   * Is this question shown as changed?
   **/
  function is(changed: Record<string, true> | undefined, qu: { id: string }) {
    return on() && !!changed && changed[qu.id] === true;
  }
  /** Where Answered stands on a card (s/quiz-view.js): "Changed" for a changed question.
   **/
  function head(changed: Record<string, true> | undefined, qu: { id: string }, done: boolean) {
    if (is(changed, qu)) return CHIP;
    return '<span class="sp-quiz-st" aria-live="off">' + (done ? 'Answered' : 'Not Answered') + '</span>';
  }
  /** A card's body with its picture under the question's words (s/quiz-picture.js) and, on a changed question, the
   * note just under the words: every kind's card starts with them in an element of class sp-q, whose text is escaped.
   **/
  function body(changed: Record<string, true> | undefined, qu: QzQuestion, html: string) {
    const shown = StudentQuizPicture.under(html, qu.picture);
    if (!is(changed, qu)) return shown;
    const m = /<(label|div) class="sp-q"[^>]*>/.exec(shown);
    const end = m ? shown.indexOf('</' + m[1] + '>', m.index) : -1;
    if (!m || end < 0) return noteHtml(qu.id) + shown;
    const at = end + m[1].length + 3;
    return shown.slice(0, at) + noteHtml(qu.id) + shown.slice(at);
  }

  /** One `quiz-save`, with the version the page showed; what comes back is read here, then handed on.
   **/
  function save(q: QzOpen, qid: string, answer: unknown) {
    const body: StudentRouteBody = { assessment_id: q.aid, question_id: qid, answer: answer };
    // The version the answer was given at: when it was typed or pressed here (queue), or, for one an earlier page of
    // this tab left waiting, the version that page showed (fromKept); never a version whose words the student had not
    // been shown (see fetchAgain).
    const shown = (q.answeredAt && q.answeredAt[qid]) || (q.versions && q.versions[qid]);
    if (shown) body.version = shown;
    return env.ask('quiz-save', body, q.student).then(res => {
      if (res && res.ok === true && on()) heard(q, qid, res);
      return res;
    });
  }

  /** A landed save: a question answered again to the version shown leaves the notice at once; a question moved on, or
   * newly changed, has its words fetched again.*/
  function heard(q: QzOpen, qid: string, res: StudentRouteReply) {
    if (!Array.isArray(res.changed)) return;
    const now = setOf(res.changed);
    const was = q.changed || {};
    const behind = whole(res.version) && q.versions && q.versions[qid] && whole(res.version) !== q.versions[qid];
    q.changed = Object.assign({}, now);
    Object.keys(was).forEach(id => {
      if (!now[id]) unmark(q, id);
    });
    // While new words wait to be drawn (a box being typed in), this page still shows the old ones: no asking again.
    if (q.nextVersions) return;
    if (behind || Object.keys(now).some(id => !was[id])) fetchAgain(q);
  }

  /** The quiz asked again, quietly. Cards whose words changed are drawn again with the rest of the page (the page's
   * own paint, keeping the caret), but not while a box is being typed in: then once focus leaves it. A card whose
   * words are the same is only marked or unmarked.*/
  function fetchAgain(q: QzOpen) {
    if (q.asking) {
      q.askAgain = true;
      return;
    }
    q.asking = true;
    env.ask('quiz', { assessment_id: q.aid }, q.student).then(res => {
      q.asking = false;
      const m = res && res.ok === true && env.live(q) && q.m ? StudentQuizModel.fromReply(res) : null;
      if (m && m.canAnswer && !m.sent) {
        // The versions are this page's only once their words are drawn: until the repaint, each save still names
        // the version the student was shown, so a notice is never cleared on words they have not seen.
        const next = versionsOf(res!.versions);
        q.changed = on() ? setOf(res!.changed) : {};
        const fresh = {} as Record<string, QzQuestion>;
        m.questions.forEach(x => (fresh[x.id] = x));
        let words = false;
        q.m!.questions = q.m!.questions.map(old => {
          const x = fresh[old.id];
          const same =
            !x ||
            JSON.stringify(Object.assign({}, x, { number: 0 })) ===
              JSON.stringify(Object.assign({}, old, { number: 0 }));
          words = words || !same;
          if (is(q.changed, old)) mark(old.id);
          else unmark(q, old.id);
          return same ? old : Object.assign(x, { number: old.number });
        });
        if (words) {
          q.nextVersions = next;
          repaint(q);
        } else q.versions = next;
      }
      if (q.askAgain) {
        q.askAgain = false;
        fetchAgain(q);
      }
    });
  }

  /** The page drawn again for new words (the page's own paint, which keeps a text box's caret), not while a finger is
   * down, nor while a box with no caret kept is being typed in (then once it loses focus); a button pressed keeps its
   * focus.*/
  function repaint(q: QzOpen) {
    const el = document.activeElement as HTMLElement | null;
    const typing = !!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !!el.closest('.sp-quiz-list');
    if (el && typing && !(el.tagName === 'TEXTAREA' && el.id)) {
      el.addEventListener('blur', () => env.live(q) && repaint(q), { once: true });
      return;
    }
    const key = el && !typing ? focusKey(el) : '';
    env.free(() => {
      if (!env.live(q)) return;
      if (q.nextVersions) q.versions = q.nextVersions;
      q.nextVersions = null;
      env.paint();
      const back = key ? (document.querySelector(key) as HTMLElement | null) : null;
      if (back) back.focus({ preventScroll: true });
    });
  }
  /** A selector for a pressed control of the quiz that a repaint draws again.*/
  function focusKey(el: Element) {
    const q = el.getAttribute('data-q');
    const v = el.getAttribute('data-value');
    const act = el.getAttribute('data-act');
    if (!act || !q) return '';
    const attr = (n: string, x: string) => '[' + n + '="' + x.replace(/["\\]/g, '') + '"]';
    return attr('data-act', act) + attr('data-q', q) + (v ? attr('data-value', v) : '');
  }

  /**
   * A card's status, or the Changed chip, as a node.
   **/
  function statusNode(chg: boolean, done: boolean) {
    const span = document.createElement('span');
    span.className = chg ? 'sp-quiz-chg' : 'sp-quiz-st';
    if (!chg) span.setAttribute('aria-live', 'off');
    span.textContent = chg ? 'Changed' : done ? 'Answered' : 'Not Answered';
    return span;
  }
  /** The chip and the note put on a card already drawn.*/
  function mark(id: string) {
    const root = env.root();
    const card = root ? root.querySelector(sel(id)) : null;
    if (!card || card.querySelector('.sp-quiz-chg')) return;
    const st = card.querySelector('.sp-quiz-st');
    if (st) st.replaceWith(statusNode(true, true));
    const words = card.querySelector('.sp-q');
    if (words) words.after(noteNode(id));
  }
  /** noteHtml as nodes, for a card already drawn.*/
  function noteNode(id: string) {
    const box = document.createElement('div');
    box.className = 'sp-quiz-chg-box';
    const p = document.createElement('p');
    p.className = 'sp-quiz-chg-note';
    p.textContent = NOTE;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sp-quiz-keep';
    b.setAttribute('data-act', 'quiz-keep');
    b.setAttribute('data-q', id);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    const attrs = { viewBox: '0 0 24 24', width: '18', height: '18', fill: 'none', stroke: 'currentColor' };
    Object.entries(attrs).forEach(([k, v]) => svg.setAttribute(k, v));
    svg.setAttribute('stroke-width', '2.2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', TICK);
    svg.append(path);
    const span = document.createElement('span');
    span.textContent = KEEP;
    b.append(svg, span);
    box.append(p, b);
    return box;
  }

  /** Keep My Answer pressed: the notice goes, and the same answer is saved again to the version shown, so the server
   * knows the student saw it (an answer saved again is the same answer: safe to repeat). The focus moves to the
   * question's own answer.*/
  function keep(q: QzOpen, el: Element) {
    const id = el.getAttribute('data-q') || '';
    const v = (q.answers || {})[id];
    if (!q.changed || !q.changed[id] || v === undefined || !q.saver) return;
    // New words not yet drawn: draw them first, so what is kept is an answer to the words the student has seen.
    if (q.nextVersions) return repaint(q);
    const card = el.closest('[data-qbox]');
    delete q.changed[id];
    unmark(q, id);
    const to = card
      ? card.querySelector('[aria-checked="true"], input, textarea, select, [role="radio"], button')
      : null;
    if (to) (to as HTMLElement).focus({ preventScroll: true });
    queue(q, id, v, true);
  }

  /** An answer typed or pressed: kept to be saved (the page's saver), with the version shown as it was given, so a
   * save sent later (after a pause, a retry, new words drawn) still names the words it answered.
   * */
  function queue(q: QzOpen, id: string, value: unknown, quick: boolean) {
    q.answeredAt = q.answeredAt || {};
    const v = q.versions && q.versions[id];
    if (v) q.answeredAt[id] = v;
    else delete q.answeredAt[id];
    q.saver!.queue(id, value, quick);
  }

  /** The answers waiting to be saved, as the tab keeps them (sessionStorage), each with the version the student was
   * shown when it was given.*/
  function stamp(q: QzOpen, pending: QzPending) {
    const out: Record<string, { value: unknown; version?: number }> = {};
    Object.keys(pending).forEach(id => {
      const v = (q.answeredAt && q.answeredAt[id]) || (q.versions && q.versions[id]);
      out[id] = v ? { value: pending[id].value, version: v } : pending[id];
    });
    return out;
  }
  /** Answers an earlier page of this tab left waiting: each one sent again (`resent`, those the page still takes) goes
   * with the version that page showed; one left behind (no longer an answer to its question) leaves nothing, so the
   * student's next answer there names the words they see.*/
  function fromKept(q: QzOpen, kept: Record<string, { value?: unknown; version?: unknown }>, resent: QzPending) {
    q.answeredAt = {};
    Object.keys(resent || {}).forEach(id => {
      const v = kept && kept[id] && whole(kept[id].version);
      if (v) q.answeredAt![id] = v;
    });
  }

  /** Pick Up Where You Left Off: how many questions changed, as a chip ('' for none), and where Carry On goes: the
   * first changed question, else the next one not answered.*/
  function resume(m: QzModel, changed: Record<string, true> | undefined, next: number) {
    const at = m.questions.map((x, i) => (is(changed, x) ? i + 1 : 0)).filter(Boolean);
    const n = at.length;
    return {
      to: n ? at[0] : next,
      chip: n
        ? '<p class="sp-quiz-line"><span class="sp-quiz-chg">' +
          n +
          (n === 1 ? ' Question Changed' : ' Questions Changed') +
          '</span></p>'
        : '',
    };
  }
  /**
   * The chip and the note taken off a card, its status back.
   **/
  function unmark(q: QzOpen, id: string) {
    const root = env.root();
    const card = root ? root.querySelector(sel(id)) : null;
    const chip = card ? card.querySelector('.sp-quiz-chg') : null;
    if (!card || !chip) return;
    const qu = (q.m ? q.m.questions : []).filter(x => x.id === id)[0];
    chip.replaceWith(statusNode(false, !!qu && StudentQuizModel.isAnswered(qu, (q.answers || {})[id])));
    const n = card.querySelector('.sp-quiz-chg-box');
    if (n) n.remove();
  }
  /* An answer the server refused (bad_answer: most often a question the teacher changed under it) never reached the
     teacher: never shown as saved, it is named until changed and Send goes back to it (iPhone: TakingQuiz.notSaved). */
  function notSaved(ids: string[] | undefined, m: QzModel | null | undefined): number[] {
    return ((m && m.questions) || []).map((x, i) => ((ids || []).indexOf(x.id) >= 0 ? i + 1 : 0)).filter(Boolean);
  }
  function notSavedLine(ids: string[] | undefined, m: QzModel | null | undefined) {
    const n = notSaved(ids, m);
    if (n.length === 1) return 'Question ' + n[0] + '’s answer was not saved. Change it.';
    return n.length ? 'Questions ' + n.join(', ') + ' were not saved. Change them.' : 'Answers save automatically.';
  }
  /** Send, with an answer the server refused: back to the first such question, saying why. True when it went back. */
  function backToNotSaved(q: QzOpen, go: (pos: number) => void) {
    const pos = notSaved(q.saver ? q.saver.refused() : [], q.m)[0];
    if (!pos) return false;
    q.busy = false;
    q.mode = 'take';
    q.message = 'Question ' + pos + '’s answer was not saved. Change it, then choose Submit Answers again.';
    go(pos);
    return true;
  }

  return {
    whole: whole,
    use: use,
    notSavedLine: notSavedLine,
    backToNotSaved: backToNotSaved,
    adopt: adopt,
    is: is,
    head: head,
    body: body,
    save: save,
    keep: keep,
    resume: resume,
    stamp: stamp,
    fromKept: fromKept,
    queue: queue,
  };
})();

window.StudentQuizChanged = StudentQuizChanged; // bridge until the classic files that read it import it
