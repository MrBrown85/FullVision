// @ts-check
/* A teacher-built reflection's questions on the student page
   (docs/plans/reflect-plan.md, "The data contract"; the mockup's board 5,
   a student answering). s/questionnaire.js draws every question of a
   `custom` part through here, and the kinds only a teacher's reflection
   has (rating, date, ranking, likert, section) wherever they are. The
   ready-made reflections' own kinds stay in questionnaire.js, drawn as
   they always were.

   This file draws and reads answers; it holds no state. What a press
   changes is questionnaire.js's. What `value` gives is what the page
   sends, the contract's "student's answer" column:
     text     a string (questionnaire.js trims it)
     choice   an array of chosen texts; a typed Other is a text not in
              `choices`, up to 60 (questionnaire.js sends the array)
     rating   a whole number, 1 to `levels`
     date     "YYYY-MM-DD"
     ranking  every choice once, in the student's order; nothing until
              the student moves one
     likert   { statement: choice }, statements not answered left out
     section  nothing: no answer, not counted
   Every text goes into the HTML through esc (shared/html.js). */
import { esc } from '../shared/html.ts';

export const StudentQuestionKinds = (function () {
  'use strict';

  // The kinds only a teacher-built reflection has.
  const NEW = { rating: 1, date: 1, ranking: 1, likert: 1, section: 1 };
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const OTHER = '__other__';

  function isNew(kind: unknown): boolean {
    return typeof kind === 'string' && Object.prototype.hasOwnProperty.call(NEW, kind);
  }
  // Drawn here: every question of a teacher-built reflection, and a new kind anywhere.
  function owns(q: QkQuestion | null | undefined, part: QkPart | null | undefined): boolean {
    return !!q && ((part && part.kind === 'custom') || isNew(q.kind));
  }

  function opts(q: QkQuestion | null | undefined): QkOptions {
    return (q && q.options && typeof q.options === 'object' && q.options) || {};
  }
  function texts(list: unknown): string[] {
    return (Array.isArray(list) ? list : [])
      .map(function (x) {
        return typeof x === 'string' ? x : x == null ? '' : String(x);
      })
      .filter(function (x) {
        return x.trim() !== '';
      });
  }
  function required(q: QkQuestion): boolean {
    return opts(q).required === true;
  }
  function levelsOf(q: QkQuestion): number {
    const n = Number(opts(q).levels);
    return Number.isInteger(n) && n >= 2 && n <= 10 ? n : 5;
  }
  function statementsOf(q: QkQuestion): string[] {
    return texts(opts(q).statements);
  }
  function choicesOf(q: QkQuestion): string[] {
    return texts(opts(q).choices);
  }

  /* A choice question with shuffle on: its choices in one order for this
     page load, the same order every time it is drawn. */
  const shuffled: Record<string, string[]> = {};
  function choiceOrder(q: QkQuestion): string[] {
    const list = choicesOf(q);
    if (opts(q).shuffle !== true) return list;
    const key = q.id + '\u0000' + list.join('\u0000');
    if (!shuffled[key]) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = out[i];
        out[i] = out[j];
        out[j] = t;
      }
      shuffled[key] = out;
    }
    return shuffled[key].slice();
  }

  /* A ranking's order: the student's, once they have moved one, holding
     every choice once; otherwise the teacher's. */
  function rankOrder(q: QkQuestion, v: unknown): string[] {
    const list = choicesOf(q);
    if (!Array.isArray(v)) return list;
    const out = [] as string[];
    v.forEach(function (x) {
      if (list.indexOf(x) >= 0 && out.indexOf(x) < 0) out.push(x);
    });
    list.forEach(function (x) {
      if (out.indexOf(x) < 0) out.push(x);
    });
    return out;
  }

  // A likert answer with only the statements and columns the question has.
  function likertPairs(q: QkQuestion, v: unknown): Record<string, string> {
    const out = {} as Record<string, string>;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
    const cols = choicesOf(q);
    statementsOf(q).forEach(function (s) {
      if (Object.prototype.hasOwnProperty.call(v, s) && cols.indexOf((v as Record<string, string>)[s]) >= 0)
        out[s] = (v as Record<string, string>)[s];
    });
    return out;
  }

  /* ── Answers ───────────────────────────────────────────────── */

  // Answered at all (what is sent). The new kinds only.
  function isAnswered(q: QkQuestion, v: unknown): boolean {
    if (q.kind === 'section') return false;
    if (q.kind === 'rating') return Number.isInteger(v) && (v as number) >= 1 && (v as number) <= levelsOf(q);
    if (q.kind === 'date') return typeof v === 'string' && DAY_RE.test(v);
    if (q.kind === 'ranking') return Array.isArray(v) && v.length > 0;
    if (q.kind === 'likert') return Object.keys(likertPairs(q, v)).length > 0;
    return false;
  }

  // Answered in full (what "N of M answered" and a star ask): a likert needs every statement.
  function isComplete(q: QkQuestion, v: unknown): boolean {
    if (q.kind === 'likert') {
      const pairs = likertPairs(q, v);
      const all = statementsOf(q);
      return (
        all.length > 0 &&
        all.every(function (s) {
          return Object.prototype.hasOwnProperty.call(pairs, s);
        })
      );
    }
    return isAnswered(q, v);
  }

  // What is sent for a new kind, or undefined for nothing.
  function value(q: QkQuestion, v: unknown) {
    if (!isAnswered(q, v)) return undefined;
    if (q.kind === 'ranking') return rankOrder(q, v);
    if (q.kind === 'likert') return likertPairs(q, v);
    return v;
  }

  // A choice answer's typed Other: the one text not among the choices.
  function otherText(q: QkQuestion, v: unknown): string {
    const list = choicesOf(q);
    const typed = (Array.isArray(v) ? v : []).filter(function (x) {
      return typeof x === 'string' && list.indexOf(x) < 0;
    });
    return typed.length ? typed[typed.length - 1] : '';
  }

  // The listed choice a text stands for (trimmed, any case), or ''.
  function listedChoice(q: QkQuestion, text: unknown): string {
    const t = String(text == null ? '' : text)
      .trim()
      .toLowerCase();
    if (!t) return '';
    const hit = choicesOf(q).filter(function (c) {
      return c.trim().toLowerCase() === t;
    });
    return hit.length ? hit[0] : '';
  }

  /* A choice answer with only what the question has now: its current
     choices, in the student's order, and at most one typed Other, only
     while Other is on (the last one typed, up to 60). One answer keeps one.
     A draft kept before the teacher renamed or removed a choice loses the
     old text here, so what is shown, counted and sent agree. */
  function choiceKept(q: QkQuestion, v: unknown): string[] {
    const other = opts(q).other === true;
    const arr = (Array.isArray(v) ? v : []).filter(function (x) {
      return typeof x === 'string' && x.trim() !== '';
    });
    let last = -1;
    arr.forEach(function (x, i) {
      if (other && !listedChoice(q, x)) last = i;
    });
    const out = [] as string[];
    arr.forEach(function (x, i) {
      const hit = listedChoice(q, x);
      if (hit) {
        if (out.indexOf(hit) < 0) out.push(hit);
      } else if (i === last) {
        out.push(x.trim().slice(0, 60));
      }
    });
    return opts(q).multiple === false ? out.slice(0, 1) : out;
  }

  /* ── Drawing ───────────────────────────────────────────────── */

  const STAR = '<span class="sp-req" aria-hidden="true">*</span><span class="sp-vh"> (required)</span>';
  const UP =
    '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  const DOWN =
    '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';

  function base(q: QkQuestion): string {
    return 'q-' + q.id;
  }
  function attrs(q: QkQuestion, kind: string): string {
    return ' data-q="' + esc(q.id) + '" data-kind="' + kind + '"' + (required(q) ? ' aria-required="true"' : '');
  }
  function described(q: QkQuestion): string {
    return opts(q).subtitle ? ' aria-describedby="' + esc(base(q)) + '-sub"' : '';
  }

  // The prompt (a label for one box, else a line the group is named by), its star and its subtitle.
  function head(q: QkQuestion, prompt: string, forId?: string): string {
    const id = esc(base(q));
    const sub = String(opts(q).subtitle || '').trim();
    return (
      (forId
        ? '<label class="sp-q" id="' + id + '-p" for="' + esc(forId) + '">'
        : '<div class="sp-q" id="' + id + '-p">') +
      esc(prompt) +
      (required(q) ? ' ' + STAR : '') +
      (forId ? '</label>' : '</div>') +
      (sub ? '<p class="sp-q-sub" id="' + id + '-sub">' + esc(sub) + '</p>' : '')
    );
  }

  function textBody(q: QkQuestion, v: unknown, prompt: string): string {
    const id = base(q);
    const val = typeof v === 'string' ? v : '';
    if (opts(q).long === false) {
      return (
        head(q, prompt, id) +
        '<input class="sp-input" id="' +
        esc(id) +
        '" maxlength="2000" autocomplete="off"' +
        attrs(q, 'text') +
        described(q) +
        ' value="' +
        esc(val) +
        '">'
      );
    }
    return (
      head(q, prompt, id) +
      '<textarea class="sp-text" id="' +
      esc(id) +
      '" rows="3" maxlength="2000"' +
      attrs(q, 'text') +
      described(q) +
      '>' +
      esc(val) +
      '</textarea>'
    );
  }

  function otherBox(q: QkQuestion, v: unknown): string {
    return (
      '<input class="sp-input sp-rq-other" id="' +
      esc(base(q)) +
      '-other" maxlength="60" autocomplete="off" aria-label="Your other answer"' +
      attrs(q, 'other') +
      ' value="' +
      esc(otherText(q, v)) +
      '">'
    );
  }

  /* One choice as a button (a radio when only one answer is wanted, else a
     checkbox): the question's own presses are named by `act`, the value it
     stands for by `value` (none for Other). */
  function optionRow(
    q: QkQuestion,
    single: boolean,
    act: string,
    value: string | null,
    label: string,
    on: boolean,
  ): string {
    return (
      '<button type="button" class="sp-rq-opt" role="' +
      (single ? 'radio' : 'checkbox') +
      '" aria-checked="' +
      on +
      '" data-act="' +
      act +
      '" data-q="' +
      esc(q.id) +
      '"' +
      (value == null ? '' : ' data-value="' + esc(value) + '"') +
      '><span class="sp-rq-' +
      (single ? 'dot' : 'box') +
      '" aria-hidden="true"></span><span>' +
      esc(label) +
      '</span></button>'
    );
  }

  /* A choice: a list of buttons (board 5), one answer or many, with Other
     last; or, with dropdown on, a menu. */
  function choiceBody(q: QkQuestion, v: unknown, prompt: string, otherOn: boolean): string {
    const o = opts(q);
    const picked = Array.isArray(v) ? v : [];
    const list = choiceOrder(q);
    const id = base(q);
    if (o.dropdown === true) {
      const now = otherOn
        ? OTHER
        : picked.filter(function (x) {
            return list.indexOf(x) >= 0;
          })[0] || '';
      return (
        head(q, prompt, id) +
        '<select class="sp-input sp-rq-select" id="' +
        esc(id) +
        '"' +
        attrs(q, 'select') +
        described(q) +
        '><option value=""' +
        (now ? '' : ' selected') +
        '>Choose One</option>' +
        list
          .map(function (c) {
            return '<option value="' + esc(c) + '"' + (c === now ? ' selected' : '') + '>' + esc(c) + '</option>';
          })
          .join('') +
        (o.other === true
          ? '<option value="' + OTHER + '"' + (now === OTHER ? ' selected' : '') + '>Other</option>'
          : '') +
        '</select>' +
        (o.other === true && otherOn ? otherBox(q, v) : '')
      );
    }
    const single = o.multiple === false;
    const row = function (act: string, value: string | null, label: string, on: boolean) {
      return optionRow(q, single, act, value, label, on);
    };
    return (
      head(q, prompt) +
      '<div class="sp-rq-list" role="' +
      (single ? 'radiogroup' : 'group') +
      '" aria-labelledby="' +
      esc(id) +
      '-p"' +
      described(q) +
      '>' +
      list
        .map(function (c) {
          return row('kc-pick', c, c, picked.indexOf(c) >= 0);
        })
        .join('') +
      (o.other === true ? row('kc-other', null, 'Other', !!otherOn) : '') +
      '</div>' +
      (o.other === true && otherOn ? otherBox(q, v) : '')
    );
  }

  // As many to a row as fit a phone: up to 5, then two rows.
  function rateColumns(n: number): number {
    return n <= 5 ? n : Math.ceil(n / 2);
  }

  function ratingBody(q: QkQuestion, v: unknown, prompt: string): string {
    const o = opts(q);
    const n = levelsOf(q);
    const low = String(o.low || '').trim();
    const high = String(o.high || '').trim();
    let html =
      head(q, prompt) +
      '<div class="sp-rq-rate" role="radiogroup" aria-labelledby="' +
      esc(base(q)) +
      '-p"' +
      described(q) +
      ' style="grid-template-columns:repeat(' +
      rateColumns(n) +
      ',minmax(0,1fr))">';
    for (let i = 1; i <= n; i++) {
      const end = i === 1 ? low : i === n ? high : '';
      html +=
        '<button type="button" role="radio" aria-checked="' +
        (v === i) +
        '" data-act="rate" data-q="' +
        esc(q.id) +
        '" data-value="' +
        i +
        '"' +
        (end ? ' aria-label="' + esc(i + ', ' + end) + '"' : '') +
        '>' +
        i +
        '</button>';
    }
    html += '</div>';
    if (low || high) {
      html +=
        '<div class="sp-rq-ends" aria-hidden="true"><span>' + esc(low) + '</span><span>' + esc(high) + '</span></div>';
    }
    return html;
  }

  function dateBody(q: QkQuestion, v: unknown, prompt: string): string {
    const id = base(q);
    return (
      head(q, prompt, id) +
      '<input type="date" class="sp-input sp-rq-date" id="' +
      esc(id) +
      '"' +
      attrs(q, 'date') +
      described(q) +
      ' value="' +
      esc(typeof v === 'string' && DAY_RE.test(v) ? v : '') +
      '">'
    );
  }

  function rankingBody(q: QkQuestion, v: unknown, prompt: string): string {
    const order = rankOrder(q, v);
    const last = order.length - 1;
    const move = function (dir: string, i: number, c: string) {
      return (
        '<button type="button" class="sp-rq-move" data-act="rank-' +
        dir +
        '" data-q="' +
        esc(q.id) +
        '" data-i="' +
        i +
        '" aria-label="' +
        esc('Move ' + c + ' ' + dir) +
        '">' +
        (dir === 'up' ? UP : DOWN) +
        '</button>'
      );
    };
    return (
      head(q, prompt) +
      '<p class="sp-q-sub">Use the arrows to move one up or down.</p>' +
      '<ol class="sp-rq-rank" aria-labelledby="' +
      esc(base(q)) +
      '-p" data-rank-q="' +
      esc(q.id) +
      '">' +
      order
        .map(function (c, i) {
          return (
            '<li class="sp-rq-rank-row" data-rank="' +
            esc(c) +
            '"><strong aria-hidden="true">' +
            (i + 1) +
            '</strong><span class="sp-rq-rank-text">' +
            esc(c) +
            '</span>' +
            (i > 0 ? move('up', i, c) : '') +
            (i < last ? move('down', i, c) : '') +
            '</li>'
          );
        })
        .join('') +
      '</ol>'
    );
  }

  function likertBody(q: QkQuestion, v: unknown, prompt: string): string {
    const pairs = likertPairs(q, v);
    const cols = choicesOf(q);
    const id = esc(base(q));
    // More than four columns don't fit a phone side by side: they stack there (student.css).
    const wide = cols.length > 4;
    return (
      head(q, prompt) +
      '<div class="sp-rq-likert">' +
      statementsOf(q)
        .map(function (s, si) {
          return (
            '<div class="sp-rq-lk-row"><span class="sp-rq-lk-st" id="' +
            id +
            '-s' +
            si +
            '">' +
            esc(s) +
            '</span><div class="sp-rq-scale' +
            (wide ? ' sp-rq-scale-wide' : '') +
            '" role="radiogroup" aria-labelledby="' +
            id +
            '-s' +
            si +
            '" style="--sp-cols:' +
            cols.length +
            '">' +
            cols
              .map(function (c) {
                return (
                  '<button type="button" role="radio" aria-checked="' +
                  (pairs[s] === c) +
                  '" data-act="likert" data-q="' +
                  esc(q.id) +
                  '" data-s="' +
                  si +
                  '" data-value="' +
                  esc(c) +
                  '">' +
                  esc(c) +
                  '</button>'
                );
              })
              .join('') +
            '</div></div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /* ── A quiz's questions (s/quiz-view.js) ────────────────────
     A quiz question is the shape the `quiz` route sends: { id, kind
     (choice, true_false, number, text), prompt, multiple, choices: [ { id,
     text } ] or null }. Its answer is what `quiz-save` takes: a choice an
     array of choice ids, true_false a boolean, number a finite number,
     text a string. The choices are drawn in the order given (the server
     keeps each student's own order), a press is `quiz-pick` with the
     choice's id (true or false for true_false), and typing is read by
     s/quiz.js from the box's data-q. A quiz shows no right answer. */
  function numberBody(q: QkQuestion, v: unknown): string {
    const id = base(q);
    return (
      head(q, q.prompt || '', id) +
      '<input class="sp-input sp-quiz-number" id="' +
      esc(id) +
      '" type="text" inputmode="decimal" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="24"' +
      attrs(q, 'number') +
      ' value="' +
      esc(typeof v === 'number' && isFinite(v) ? String(v) : '') +
      '">' +
      '<p class="sp-quiz-hint" id="' +
      esc(id) +
      '-hint" role="status"></p>'
    );
  }

  /** A quiz's Short Answer: one line, with no autocorrect, so the student's own spelling is marked.
   **/
  function shortBody(q: QkQuestion, v: unknown) {
    const said = esc(typeof v === 'string' ? v : '');
    return (
      head(q, q.prompt || '', base(q)) +
      `<input class="sp-input" id="${esc(base(q))}" type="text" autocomplete="off" autocapitalize="off" ` +
      `autocorrect="off" spellcheck="false" maxlength="200"${attrs(q, 'short')} value="${said}">`
    );
  }

  function trueFalseBody(q: QkQuestion, v: unknown): string {
    return (
      head(q, q.prompt || '') +
      '<div class="sp-rq-list" role="radiogroup" aria-labelledby="' +
      esc(base(q)) +
      '-p">' +
      optionRow(q, true, 'quiz-pick', 'true', 'True', v === true) +
      optionRow(q, true, 'quiz-pick', 'false', 'False', v === false) +
      '</div>'
    );
  }

  function quizChoiceBody(q: QkQuestion, v: unknown): string {
    const picked = Array.isArray(v) ? v : [];
    const single = !q.multiple;
    return (
      head(q, q.prompt || '') +
      '<div class="sp-rq-list" role="' +
      (single ? 'radiogroup' : 'group') +
      '" aria-labelledby="' +
      esc(base(q)) +
      '-p">' +
      (Array.isArray(q.choices) ? q.choices : [])
        .map(function (c) {
          return optionRow(q, single, 'quiz-pick', c.id, c.text, picked.indexOf(c.id) >= 0);
        })
        .join('') +
      '</div>'
    );
  }

  // The prompt and the controls of one quiz question, with no card around them (the quiz draws its own).
  function quizBody(q: QkQuestion, v: unknown): string {
    if (q.kind === 'choice') return quizChoiceBody(q, v);
    if (q.kind === 'true_false') return trueFalseBody(q, v);
    if (q.kind === 'number') return q.body ? StudentQuizNumber.body(q, v) : numberBody(q, v);
    if (q.kind === 'text') return textBody(StudentQuizLevel.asText(q), v, q.prompt || '') + StudentQuizLevel.levels(q);
    if (q.kind === 'short') return shortBody(q, v);
    const files: Record<string, { body(q: QkQuestion, v: unknown): string }> = {
      blanks: StudentQuizBlanks,
      match: StudentQuizMatch,
      order: StudentQuizOrder,
    };
    const own = files[q.kind];
    return own ? own.body(q, v) : '';
  }

  /* One question's card. ctx: { prompt: the prompt as shown, other: a
     choice's Other is chosen }. */
  function card(q: QkQuestion, v: unknown, ctx: QkCardContext): string {
    const c = ctx || {};
    const prompt = c.prompt != null ? c.prompt : q.prompt || '';
    if (q.kind === 'section') {
      const sub = String(opts(q).subtitle || '').trim();
      return (
        '<section class="sp-card sp-rq-section"><h2 class="sp-h2">' +
        esc(prompt) +
        '</h2>' +
        (sub ? '<p class="sp-note">' + esc(sub) + '</p>' : '') +
        '</section>'
      );
    }
    let body = '';
    if (q.kind === 'text') body = textBody(q, v, prompt);
    else if (q.kind === 'choice') body = choiceBody(q, v, prompt, !!c.other);
    else if (q.kind === 'rating') body = ratingBody(q, v, prompt);
    else if (q.kind === 'date') body = dateBody(q, v, prompt);
    else if (q.kind === 'ranking') body = rankingBody(q, v, prompt);
    else if (q.kind === 'likert') body = likertBody(q, v, prompt);
    else return '';
    return '<section class="sp-card" data-qbox="' + esc(q.id) + '">' + body + '</section>';
  }

  // A teacher-built reflection's first card: its title and its description.
  function intro(part: QkPart): string {
    const line = String(part.theme || '').trim();
    return (
      '<section class="sp-card"><h1 class="sp-h1">' +
      esc(part.title || '') +
      '</h1>' +
      (line ? '<p class="sp-note">' + esc(line) + '</p>' : '') +
      '</section>'
    );
  }

  return {
    OTHER: OTHER,
    isNew: isNew,
    owns: owns,
    required: required,
    choicesOf: choicesOf,
    choiceOrder: choiceOrder,
    rankOrder: rankOrder,
    statementsOf: statementsOf,
    otherText: otherText,
    listedChoice: listedChoice,
    choiceKept: choiceKept,
    isAnswered: isAnswered,
    isComplete: isComplete,
    value: value,
    card: card,
    quizBody: quizBody,
    intro: intro,
  };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { StudentQuestionKinds });
