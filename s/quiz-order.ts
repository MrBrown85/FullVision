// @ts-check
/* A quiz's Ordering on the student page (Quiz Answers Board, Stage 4, slice T4; board Types2): the items in a list,
   each with Move Up and Move Down. They start in the order the student's try shows them (the server mixes them once,
   when the try starts, so the right order turns up only by chance), and that order is not an answer: the first move
   makes one, every item's id once in the student's order (shared/quiz-order.js). A move swaps the item with its
   neighbour where it stands, glides both (FLIP; a fade under Reduce Motion), keeps the focus on the button pressed
   and says the new place to a screen reader. s/quiz-model.js reads the reply and the answer through kept, s/question-
   kinds.js draws through body, s/quiz.js moves through pressed and place. Text reaches the HTML only through esc. */
import { ICON16_GRIP, icon16 } from '../shared/html.ts';
import { quizOrderForm, quizOrderText, quizOrderWords } from '../shared/quiz-order.ts';
import { quizTryChoices } from '../shared/quiz-try-rules.ts';
import type { QzModel, QzQuestion } from './quiz-model.ts';

export const StudentQuizOrder = (function () {
  'use strict';

  const GLIDE_MS = 220;
  const UP = icon16('<path d="M8 13V3M4 7l4-4 4 4"></path>');
  const DOWN = icon16('<path d="M8 3v10M4 9l4 4 4-4"></path>');

  /** Every item once, in an order: the answer this question can hold.*/
  function kept(q: QzQuestion, v: unknown): string[] | undefined {
    return quizOrderForm(q, v) || undefined;
  }

  /** The words for an order, or the key's, shown rather than drawn: place by place, or nothing.
   **/
  function describe(q: QzQuestion, a: unknown) {
    return kept(q, a) ? quizOrderWords(q, a) : '';
  }

  /**
   * The order on screen: the student's, or before their first move the try's.
   **/
  const shown = (q: QzQuestion, v: unknown) => kept(q, v) || (q.choices || []).map(c => String(c.id));

  /* One item: the grip, its words, and its two buttons, each named by the item ("Move Arrest up"). One at an end is
     aria-disabled rather than disabled, so the focus stays on it when the item lands there. */
  // html-safe: the item's words and ids through esc
  function row(q: QzQuestion, id: string, i: number, n: number) {
    const t = quizOrderText(q, id);
    const btn = (d: number, end: boolean) =>
      `<button type="button" class="sp-quiz-mv" data-act="quiz-move" data-q="${esc(q.id)}" data-i="${esc(id)}" ` +
      `data-d="${d}" aria-label="${esc('Move ' + t + (d < 0 ? ' up' : ' down'))}" aria-disabled="${end}">` +
      `${d < 0 ? UP : DOWN}</button>`;
    return (
      `<li class="sp-quiz-ord" data-i="${esc(id)}"><span class="sp-quiz-grip">${ICON16_GRIP}</span>` +
      `<span class="sp-quiz-ord-t">${esc(t)}</span><span class="sp-quiz-mvs">${btn(-1, i === 0)}${btn(1, i === n - 1)}</span></li>`
    );
  }

  /* The question: its prompt, the list, and the line a screen reader hears a move on. */
  // html-safe: the prompt and the items through esc
  function body(q: QzQuestion, v: unknown) {
    const pid = 'q-' + q.id + '-p';
    const ids = shown(q, v);
    return (
      `<div class="sp-q" id="${esc(pid)}">${esc(q.prompt || '')}</div>` +
      `<ol class="sp-quiz-order" aria-labelledby="${esc(pid)}">${ids.map((id, i) => row(q, id, i, ids.length)).join('')}` +
      `</ol><p class="sp-quiz-said" role="status" data-said="${esc(q.id)}"></p>`
    );
  }

  /**
   * A Move button pressed: the question, the item, where it was and where it goes, and the order that makes (null
   * when the item is already at that end). Null when the press is not one.
   **/
  function pressed(
    m: QzModel,
    answers: Record<string, unknown>,
    el: Element,
  ): { q: QzQuestion; id: string; from: number; to: number; value: string[] | null } | null {
    const q = (m.questions || []).find(x => x.id === el.getAttribute('data-q'));
    const id = el.getAttribute('data-i') || '';
    if (!q || q.kind !== 'order') return null;
    const now = shown(q, answers[q.id]);
    const from = now.indexOf(id);
    const to = from + (el.getAttribute('data-d') === '-1' ? -1 : 1);
    if (from < 0) return null;
    if (to < 0 || to >= now.length) return { q: q, id: id, from: from, to: from, value: null };
    const value = now.slice();
    value.splice(to, 0, value.splice(from, 1)[0]);
    return { q: q, id: id, from: from, to: to, value: value };
  }

  /**
   * The move on screen, in place: the neighbour steps round the item (the item itself never leaves the page, so the
   * focus stays on the button pressed), both glide from where they were, each button at an end is marked so, and the
   * new place is said: "Arrest, 2 of 5." At an end nothing moves and the place is said again.
   **/
  function place(root: ParentNode | null, mv: { q: QzQuestion; id: string; from: number; to: number }) {
    const card = root && root.querySelector('[data-qbox="' + String(mv.q.id).replace(/["\\]/g, '') + '"]');
    const list = card && card.querySelector('.sp-quiz-order');
    if (!card || !list) return;
    const rows = Array.from(list.children) as HTMLElement[];
    const item = rows[mv.from];
    const other = rows[mv.to];
    if (item && other && item !== other) {
      const was = [item.offsetTop, other.offsetTop];
      list.insertBefore(other, mv.to < mv.from ? item.nextSibling : item);
      [item, other].forEach((el, i) => glide(el, was[i] - el.offsetTop));
    }
    const all = Array.from(list.children);
    all.forEach((li, i) => {
      li.querySelectorAll('[data-act="quiz-move"]').forEach(b => {
        b.setAttribute('aria-disabled', String(b.getAttribute('data-d') === '-1' ? i === 0 : i === all.length - 1));
      });
    });
    const said = card.querySelector('.sp-quiz-said');
    const where = mv.to + 1 + ' of ' + all.length + '.';
    if (said) said.textContent = quizOrderText(mv.q, mv.id) + (mv.to === mv.from ? ' is ' : ' moved to ') + where;
  }

  /** A Move button pressed, and the move on screen (pressed, then place): the move, or null.
   **/
  function press(root: ParentNode | null, m: QzModel | null, answers: Record<string, unknown>, el: Element) {
    const mv = pressed(m!, answers, el);
    if (mv) place(root, mv);
    return mv;
  }

  /** One item from dy pixels away to its place (layout pixels, so the Text Size's zoom does not throw it off).
   **/
  function glide(el: HTMLElement, dy: number) {
    const MS = window.MotionSafety;
    if (!dy || typeof el.animate !== 'function') return;
    if (MS && MS.reduced()) return MS.fade(el);
    el.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], {
      duration: GLIDE_MS,
      easing: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
    });
  }

  /* Demo Mode's sample quiz asks this last when the quizTypes switch is on (s/quiz.js): the question as the `quiz`
     route sends it, its items mixed as a try mixes them (shared/quiz-try-rules.js), its key, and the answer its
     returned try holds, two of the four steps kept. */
  const STEPS = ['Ask a question', 'Make a prediction', 'Run the test', 'Record the results', 'Draw a conclusion'];
  const items = STEPS.map((t, i) => ({ id: 'dq9-s' + (i + 1), text: t }));
  const SAMPLE = {
    question: {
      id: 'dq9',
      kind: 'order',
      prompt: 'Put the steps of a fair test in order.',
      points: 2,
      multiple: false,
      choices: quizTryChoices({ id: 'dq9', kind: 'order', choices: items }, { seed: 'demo-try' }),
      body: null,
    },
    key: { answer: items.map(x => x.id), tolerance: null, why: null },
    answer: ['dq9-s1', 'dq9-s2', 'dq9-s3', 'dq9-s5', 'dq9-s4'],
  };

  return { SAMPLE: SAMPLE, kept: kept, describe: describe, body: body, pressed: pressed, place: place, press: press };
})();

window.StudentQuizOrder = StudentQuizOrder; // bridge until the classic files that read it import it
