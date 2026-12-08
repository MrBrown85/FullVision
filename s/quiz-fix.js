// @ts-check
/* Corrections on the student's page (Quiz Answers Board, slice H3; the board's PhoneFix; migration 2026120802;
   docs/decisions/2026-12-08-quiz-corrections.md).

   A quiz that comes back with Corrections on (`quiz-result` says corrections { back, sent }) lets the student fix each
   answer marked Not Right that can_fix names: under it, Fix It (the same controls the quiz has: choices, True or
   False, a number, a short answer) and What Went Wrong; at the foot "N of M fixed" and Send Fixes, once. Until the
   fixes are sent the right answers are not on the device (the server holds them back, call 7). Sent, the page asks
   `quiz-result` again and shows each fix, What Went Wrong and, where the quiz shows them, the right answers.

   - from: quiz-result's corrections read onto the returned view (StudentQuizModel.resultFrom calls it).
   - demo, demoSend: what quiz_result and quiz_fix answer, for Demo Mode's sample (s/quiz.js) and the teacher's Preview
     as a Student (teacher/preview-student.js), where no server is asked.
   - lead, item, foot: drawn into the returned view by s/quiz-view.js.
   - The presses and typing are this file's own screen file on the student page; s/quiz.js hands over the quiz open
     (StudentPage.quizHost). A fix being written is kept on the returned view in memory only, and goes with it.

   Nothing here knows a right answer before the server sends it, or works out a grade. Text reaches the HTML only
   through esc. */
window.StudentQuizFix = (function () {
  'use strict';

  const w = /** @type {any} */ (window);
  const KINDS = ['choice', 'true_false', 'number', 'short'];
  const BACKS = ['none', 'half', 'all'];
  const WHY_MAX = 500;
  const SEND =
    '<svg class="sp-quiz-fix-ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/></svg>';
  const DONE =
    '<svg class="sp-quiz-fix-ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  /* ── What came back ─────────────────────────────────────── */

  /** quiz-result's corrections onto the returned view: b.corrections { back, sent }, and on each question canFix and
   * fix ({ answer, why } once sent). Left as it was when the answers wait for a classmate (Writes Later).
   * @param {any} res quiz-result's answer @param {any} out StudentQuizModel.resultFrom's view */
  function from(res, out) {
    const c = res && res.corrections;
    if (!out || out.wait || !c || typeof c !== 'object' || BACKS.indexOf(c.back) < 0) return out;
    const sent = c.sent === true;
    out.corrections = { back: c.back, sent: sent };
    (out.questions || []).forEach((/** @type {any} */ q, /** @type {number} */ i) => {
      const raw = (res.questions || [])[i] || {};
      q.canFix = !sent && raw.can_fix === true && KINDS.indexOf(q.kind) >= 0;
      const f = raw.fix && typeof raw.fix === 'object' ? raw.fix : null;
      const kept = f ? w.StudentQuizModel.answerKept(q, f.answer) : undefined;
      q.fix =
        kept === undefined ? null : { answer: kept, why: typeof f.why === 'string' ? f.why.slice(0, WHY_MAX) : '' };
    });
    return out;
  }

  /** Whether a question as quiz_result marks it may be fixed: Not Right, of a kind the page takes a fix for. @param {any} q */
  const fixable = q => q.result === 'wrong' && KINDS.indexOf(q.kind) >= 0;

  /** What quiz_result answers with Corrections on (2026120802), from a returned view built where no server is asked:
   * corrections, can_fix and fix on each question, and while any can still be fixed, no right answer, why or accepted.
   * @param {any} out quiz_result's shape @param {any} back the quiz's corrections @param {any[]} [fixes] those sent */
  function demo(out, back, fixes) {
    if (!out || out.returned !== true || out.wait || BACKS.indexOf(back) < 0 || !Array.isArray(out.questions))
      return out;
    /** @type {Record<string, any>} */
    const by = {};
    (fixes || []).forEach(f => (by[f.question_id] = f));
    const sent = (fixes || []).length > 0;
    const hide = !sent && out.questions.some(fixable);
    return Object.assign({}, out, {
      corrections: { back: back, sent: sent },
      questions: out.questions.map((/** @type {any} */ q) => {
        const f = by[q.id];
        const one = Object.assign({}, q, {
          can_fix: !sent && fixable(q),
          fix: f ? { answer: f.answer, why: f.why || null } : null,
        });
        if (hide) ['answer', 'why', 'accepted'].forEach(k => delete one[k]);
        return one;
      }),
    });
  }

  /** What quiz_fix answers for Demo Mode's sample: the fixes kept on `kept` (its returned record), once, for the
   * questions the view offers to fix. @param {any} kept @param {any} view quiz_result's answer (demo) @param {any} body */
  function demoSend(kept, view, body) {
    if (!kept || !view || !view.corrections) return { ok: false, error: 'not_fixable' };
    if (view.corrections.sent) return { ok: true, sent_at: kept.fixedAt };
    const open = (view.questions || []).filter((/** @type {any} */ q) => q.can_fix).map((/** @type {any} */ q) => q.id);
    const list = Array.isArray(body && body.fixes) ? body.fixes : [];
    if (!list.length || list.some((/** @type {any} */ f) => !f || open.indexOf(f.question_id) < 0))
      return { ok: false, error: 'not_fixable' };
    kept.fixes = list.map((/** @type {any} */ f) => ({
      question_id: f.question_id,
      answer: f.answer,
      why:
        String(f.why || '')
          .trim()
          .slice(0, WHY_MAX) || null,
    }));
    kept.fixedAt = new Date().toISOString();
    return { ok: true, sent_at: kept.fixedAt };
  }

  /* ── Drawing ───────────────────────────────────────────── */

  /** A question's fix being written. @param {any} q */
  const draft = q => q.fixDraft || (q.fixDraft = { answer: undefined, why: '' });
  /** Whether a fix being written is an answer. @param {any} q */
  const filled = q => {
    const a = draft(q).answer;
    return a !== undefined && a !== null && !(Array.isArray(a) && !a.length) && a !== '';
  };
  /** @param {any} b */
  const toFix = b => ((b && b.corrections && b.questions) || []).filter((/** @type {any} */ q) => q.canFix);

  /** The line under Your Answers. '' with Corrections off. @param {any} b the returned view */
  function lead(b) {
    if (!b || !b.corrections) return '';
    const n = toFix(b).length;
    let words = '';
    if (b.corrections.sent) words = b.shows === 'answers' ? 'Fixes sent. The right answers are below.' : 'Fixes sent.';
    else if (n) {
      const back = b.corrections.back;
      words =
        'Fix the ' +
        (n === 1 ? 'one' : n) +
        ' you got wrong and say what went wrong.' +
        (back === 'half' ? ' A right fix earns half the points back.' : '') +
        (back === 'all' ? ' A right fix earns all the points back.' : '');
    }
    return words ? '<p class="sp-quiz-fix-lead">' + esc(words) + '</p>' : '';
  }

  /** One option of Fix It, as the quiz draws one (s/question-kinds.js optionRow). @param {any} q @param {boolean} single @param {string} value @param {string} label @param {boolean} on */
  function option(q, single, value, label, on) {
    return (
      '<button type="button" class="sp-rq-opt" role="' +
      (single ? 'radio' : 'checkbox') +
      '" aria-checked="' +
      on +
      '" data-act="quiz-fix-pick" data-q="' +
      esc(q.id) +
      '" data-value="' +
      esc(value) +
      '"><span class="sp-rq-' +
      (single ? 'dot' : 'box') +
      '" aria-hidden="true"></span><span>' +
      esc(label) +
      '</span></button>'
    );
  }

  /** Fix It's control for the question's kind. @param {any} q @param {string} id the label's id */
  function control(q, id) {
    const v = draft(q).answer;
    if (q.kind === 'choice' || q.kind === 'true_false') {
      const single = q.kind === 'true_false' || !q.multiple;
      const opts =
        q.kind === 'true_false'
          ? [
              ['true', 'True', v === true],
              ['false', 'False', v === false],
            ]
          : (q.choices || []).map((/** @type {any} */ c) => [c.id, c.text, Array.isArray(v) && v.indexOf(c.id) >= 0]);
      return (
        '<div class="sp-rq-list" role="' +
        (single ? 'radiogroup' : 'group') +
        '" aria-labelledby="' +
        id +
        '">' +
        opts.map((/** @type {any[]} */ o) => option(q, single, o[0], o[1], !!o[2])).join('') +
        '</div>'
      );
    }
    const typed = typeof draft(q).typed === 'string' ? draft(q).typed : '';
    return (
      '<input class="sp-input' +
      (q.kind === 'number' ? ' sp-quiz-number' : '') +
      '" type="text"' +
      (q.kind === 'number' ? ' inputmode="decimal" maxlength="24"' : ' maxlength="200" autocorrect="off"') +
      ' autocomplete="off" autocapitalize="off" spellcheck="false" aria-labelledby="' +
      id +
      '" data-fix-q="' +
      esc(q.id) +
      '" value="' +
      esc(typed) +
      '">' +
      (q.kind === 'number' ? '<p class="sp-quiz-hint" id="' + id + '-hint" role="status"></p>' : '')
    );
  }

  /** Under one returned answer: Fix It and What Went Wrong while it can be fixed, or the fix sent. @param {any} q */
  function item(q) {
    if (q.fix) {
      const M = w.StudentQuizModel;
      const why = q.fix.why ? String(q.fix.why).trim() : '';
      return (
        '<div class="sp-quiz-fixed"><p class="sp-quiz-ra-yours">' +
        esc('Your fix: ' + M.describe(q, q.fix.answer)) +
        '</p>' +
        (why ? '<p class="sp-quiz-ra-yours">' + esc('What went wrong: ' + why) + '</p>' : '') +
        '</div>'
      );
    }
    if (!q.canFix) return '';
    const id = 'fx-' + esc(q.id);
    return (
      '<div class="sp-quiz-fix" data-fix-box="' +
      esc(q.id) +
      '"><span class="sp-quiz-fix-h" id="' +
      id +
      '">Fix It</span>' +
      control(q, id) +
      '<label class="sp-quiz-fix-h" for="' +
      id +
      '-why">What Went Wrong</label><textarea class="sp-text" id="' +
      id +
      '-why" rows="2" maxlength="' +
      WHY_MAX +
      '" data-fix-why="' +
      esc(q.id) +
      '">' +
      esc(draft(q).why || '') +
      '</textarea></div>'
    );
  }

  /** "1 of 3 fixed". @param {any} b */
  const countWords = b => toFix(b).filter(filled).length + ' of ' + toFix(b).length + ' fixed';

  /** The foot: the count and Send Fixes while there is something to fix; Fixes sent once they are.
   * @param {any} b the returned view @param {any} [c] the screen's context (preview) */
  function foot(b, c) {
    if (!b || !b.corrections) return '';
    if (b.corrections.sent)
      return (
        '<p class="sp-quiz-fix-sent" id="sp-quiz-fix-sent" role="status" tabindex="-1">' +
        DONE +
        '<span>Fixes sent. Your teacher checks them before they count.</span></p>'
      );
    if (!toFix(b).length) return '';
    const state = b.fixState || {};
    const none = !toFix(b).some(filled);
    return (
      '<div class="sp-quiz-foot sp-quiz-fix-foot"><p class="sp-quiz-saved" id="sp-quiz-fix-count" aria-live="off">' +
      esc(c && c.preview ? 'This is a preview. Nothing is saved or sent.' : countWords(b)) +
      '</p>' +
      (state.message
        ? '<p class="sp-quiz-msg" id="sp-quiz-fix-msg" role="alert" tabindex="-1">' + esc(state.message) + '</p>'
        : '') +
      '<button type="button" class="sp-quiz-btn sp-quiz-primary sp-quiz-fix-send" data-act="quiz-fix-send"' +
      (none || state.busy || (c && c.preview) ? ' disabled' : '') +
      '>' +
      SEND +
      '<span>' +
      (state.busy ? 'Sending…' : 'Send Fixes') +
      '</span></button></div>'
    );
  }

  /* ── Presses and typing (the student's page) ───────────── */

  /** @type {any} */
  let S = null;
  /** The returned view on screen with something to fix, and its quiz. */
  function open() {
    const host = w.StudentPage && w.StudentPage.quizHost;
    const q = host && S && S.screen === 'quiz' ? host.open() : null;
    return q && q.mode === 'returned' && q.back && q.back.corrections && !q.back.corrections.sent
      ? { host: host, q: q, b: q.back }
      : null;
  }
  /** @param {any} b @param {string} id */
  const questionOf = (b, id) => toFix(b).filter((/** @type {any} */ x) => x.id === id)[0] || null;

  /** The count and Send Fixes brought up to date, in place. @param {any} b */
  function refresh(b) {
    const count = document.getElementById('sp-quiz-fix-count');
    if (count) count.textContent = countWords(b);
    const send = /** @type {HTMLButtonElement | null} */ (document.querySelector('[data-act="quiz-fix-send"]'));
    if (send) send.disabled = !toFix(b).some(filled) || !!(b.fixState || {}).busy;
  }

  /** A choice pressed under Fix It. @param {any} b @param {Element} el */
  function pick(b, el) {
    const q = questionOf(b, el.getAttribute('data-q') || '');
    const v = (el.getAttribute('data-value') || '').slice(0, 80);
    if (!q || !v) return;
    const d = draft(q);
    if (q.kind === 'true_false') d.answer = v === 'true';
    else if ((q.choices || []).some((/** @type {any} */ c) => c.id === v))
      d.answer = w.StudentQuizModel.choiceNext(q, d.answer, v);
    const box = document.querySelector('[data-fix-box="' + String(q.id).replace(/["\\]/g, '') + '"]');
    (box ? Array.from(box.querySelectorAll('[data-act="quiz-fix-pick"]')) : []).forEach(x => {
      const id = x.getAttribute('data-value');
      const on =
        q.kind === 'true_false' ? String(d.answer) === id : Array.isArray(d.answer) && d.answer.indexOf(id) >= 0;
      x.setAttribute('aria-checked', String(on));
      // One Tab stop for a set of radios (s/student.js rovingRadios), on the one chosen; an arrow key moves the focus.
      if (x.getAttribute('role') === 'radio') x.setAttribute('tabindex', on ? '0' : '-1');
    });
    if (box && box.contains(document.activeElement) && el instanceof HTMLElement) el.focus();
    refresh(b);
  }

  /** Typing under Fix It, or What Went Wrong: kept, with no redraw. @param {any} b @param {any} el */
  function typed(b, el) {
    const M = w.StudentQuizModel;
    const why = el.getAttribute('data-fix-why');
    const q = questionOf(b, why || el.getAttribute('data-fix-q') || '');
    if (!q) return;
    const d = draft(q);
    if (why) d.why = String(el.value).slice(0, WHY_MAX);
    else if (q.kind === 'number') {
      d.typed = String(el.value);
      const r = M.parseNumber(el.value);
      d.answer = r.ok ? r.value : undefined;
      const hint = document.getElementById('fx-' + q.id + '-hint');
      if (hint) hint.textContent = r.ok ? '' : 'Type a number, like 3.5.';
    } else {
      d.typed = String(el.value);
      d.answer = M.textValue(el.value) || undefined;
    }
    refresh(b);
  }

  /** The words for a refusal. @param {string} e @param {any} b @param {any} res */
  function refusalWords(e, b, res) {
    if (e === 'too_many') return 'FullVision is busy right now. Wait a minute, then press Send Fixes again.';
    if (e === 'bad_answer') {
      const q = (b.questions || []).filter((/** @type {any} */ x) => x.id === (res && res.question_id))[0];
      return 'Check your fix for Question ' + (q ? q.number : '') + ', then press Send Fixes again.';
    }
    if (e === 'not_fixable' || e === 'not_found') return 'These answers can’t be fixed now. Ask your teacher.';
    return 'Couldn’t reach FullVision. Your fixes are still here. Check your internet, then press Send Fixes again.';
  }

  /** Send Fixes, once: then the returned view is asked for again, with the fixes and the right answers. @param {any} at */
  function send(at) {
    const { host, q, b } = at;
    const state = b.fixState || (b.fixState = {});
    const fixes = toFix(b)
      .filter(filled)
      .map((/** @type {any} */ x) => {
        const why = String(draft(x).why || '').trim();
        return Object.assign({ question_id: x.id, answer: draft(x).answer }, why ? { why: why } : {});
      });
    if (!fixes.length || state.busy) return;
    state.busy = true;
    state.message = '';
    host.paint();
    host.ask('quiz-fix', { assessment_id: q.aid, fixes: fixes }, q.student).then((/** @type {any} */ res) => {
      state.busy = false;
      const e = String((res && res.error) || (res && res.ok === true ? '' : 'network'));
      if (e && w.StudentQuizModel.SESSION_OVER[e] && w.StudentPage.sessionRefused)
        return w.StudentPage.sessionRefused({ ok: false, error: e });
      if (e) {
        state.message = refusalWords(e, b, res);
        return host.paint('#sp-quiz-fix-msg');
      }
      // Sent: the view as the server now gives it, with the fixes and, where the quiz shows them, the right answers.
      return host.ask('quiz-result', { assessment_id: q.aid }, q.student).then((/** @type {any} */ again) => {
        const got = w.StudentQuizModel.resultFrom(again);
        if (got && got.corrections && got.corrections.sent) host.keep(q.aid, got);
        else {
          b.corrections.sent = true;
          toFix(b).forEach((/** @type {any} */ x) => {
            if (filled(x)) x.fix = { answer: draft(x).answer, why: String(draft(x).why || '').trim() };
            x.canFix = false;
          });
        }
        host.paint('#sp-quiz-fix-sent');
      });
    });
  }

  if (w.StudentPage && w.StudentPage.addScreens) {
    w.StudentPage.addScreens({
      file: 'quiz-fix',
      render: {},
      click: function (/** @type {string} */ act, /** @type {Element} */ el) {
        const at = act === 'quiz-fix-pick' || act === 'quiz-fix-send' ? open() : null;
        if (!at) return;
        if (act === 'quiz-fix-pick') pick(at.b, el);
        else send(at);
      },
      input: function (/** @type {any} */ el) {
        const at =
          el && el.getAttribute && (el.getAttribute('data-fix-q') || el.getAttribute('data-fix-why')) ? open() : null;
        if (at) typed(at.b, el);
      },
      share: function (/** @type {any} */ state) {
        S = state;
      },
      test: {},
    });
  }

  return { from: from, demo: demo, demoSend: demoSend, lead: lead, item: item, foot: foot, KINDS: KINDS };
})();
