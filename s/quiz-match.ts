// @ts-check
/* A quiz's Matching on the student page (Quiz Answers Board, Stage 4, slice T3; board Types2): each item with a
   drop-down of the matches, in the order the student's try shows them (the server mixes them once, when the try
   starts). Unless the teacher turned on Matches Can Repeat, a match picked for one item leaves the item that had it,
   which goes back to Choose and says so under it, to the eye and to a screen reader ("Its match went to Nucleus.
   Choose again."). The answer is each item's id to its match's id (shared/quiz-match.js); an item left on
   Choose is left out, and with every item on Choose there is no answer. s/quiz-model.js reads the reply through
   bodyFrom and kept, s/question-kinds.js draws through body, s/quiz-view.js reads the drop-downs through value. Text
   reaches the HTML only through esc. */
import { esc } from '../shared/html.ts';
import { quizMatchWords } from '../shared/quiz-match.ts';
import { quizTryChoices } from '../shared/quiz-try-rules.ts';
import type { QzMatchBody, QzQuestion } from './quiz-model.ts';

type MatchQ = QzQuestion<QzMatchBody>;

export const StudentQuizMatch = (function () {
  'use strict';

  const TEXT_MAX = 300;

  /** The body as the `quiz` route sends it, { items, reuse }, kept only as this page draws it: 2 to 20 items, each
   * { id, text } with its id once. Null when it is not one.
   **/
  function bodyFrom(raw: { items?: unknown; reuse?: unknown } | null | undefined): QzMatchBody | null {
    const list = (raw && typeof raw === 'object' && Array.isArray(raw.items) ? raw.items : []) as ({
      id: string;
      text: string;
    } | null)[];
    const ids: string[] = [];
    const items = list.map(x => {
      const ok = x && typeof x.id === 'string' && x.id && ids.indexOf(x.id) < 0 && typeof x.text === 'string';
      if (!ok || !x.text.trim() || [...x.text].length > TEXT_MAX) return null;
      ids.push(x.id);
      return { id: x.id, text: x.text };
    });
    if (items.length < 2 || items.length > 20 || items.indexOf(null) >= 0) return null;
    return { items: items as { id: string; text: string }[], reuse: raw!.reuse === true };
  }

  /** Each item's match that this question has, at least one.*/
  function kept(q: MatchQ, v: unknown): Record<string, string> | undefined {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
    const said = v as Record<string, unknown>;
    const matches: unknown[] = (q.choices || []).map(c => c.id);
    const out: Record<string, string> = {};
    q.body.items.forEach(x => {
      if (matches.indexOf(said[x.id]) >= 0) out[x.id] = said[x.id] as string;
    });
    return Object.keys(out).length ? out : undefined;
  }

  /** The words for a matching answer, or the key's, shown rather than drawn: item by item, or nothing.
   **/
  function describe(q: MatchQ, a: unknown) {
    return kept(q, a) ? quizMatchWords(q, a) : '';
  }

  /* The question: its prompt, then each item with its drop-down, named by the item ("Nucleus"). */
  // html-safe: the prompt, the items and the matches through esc
  function body(q: MatchQ, v: unknown) {
    const said = kept(q, v) || {};
    const pid = 'q-' + q.id + '-p';
    const rows = q.body.items
      .map((x, i) => {
        const id = 'q-' + q.id + '-m' + i;
        const opts = (q.choices || [])
          .map(c => `<option value="${esc(c.id)}"${said[x.id] === c.id ? ' selected' : ''}>${esc(c.text)}</option>`)
          .join('');
        return (
          `<li class="sp-quiz-pair"><label class="sp-quiz-pair-item" for="${esc(id)}">${esc(x.text)}</label>` +
          `<select class="sp-input sp-quiz-pick" id="${esc(id)}" data-q="${esc(q.id)}" data-kind="match" ` +
          `data-i="${esc(x.id)}" aria-describedby="${esc(id)}-n"><option value=""${said[x.id] ? '' : ' selected'}>` +
          `Choose</option>${opts}</select><p class="sp-quiz-lost" id="${esc(id)}-n" role="status"></p></li>`
        );
      })
      .join('');
    return `<div class="sp-q" id="${esc(pid)}">${esc(q.prompt || '')}</div><ul class="sp-quiz-pairs" aria-labelledby="${esc(pid)}">${rows}</ul>`;
  }

  /**
   * The line under an item's drop-down: why it went back to Choose, or nothing.
   **/
  const lost = (s: Element, words: string) => {
    const line = s.ownerDocument && s.ownerDocument.getElementById(s.id + '-n');
    if (line && line.textContent !== words) line.textContent = words;
  };

  /** The answer the question's drop-downs make now, or null when every one is on Choose. Unless matches can repeat,
   * the match just picked leaves any other item that had it first, and that item says where it went.
   **/
  function value(q: MatchQ, el: Element) {
    const card = el.closest('[data-qbox]') || el.parentElement;
    const all = (
      (card ? Array.from(card.querySelectorAll('select[data-kind="match"]')) : [el]) as HTMLSelectElement[]
    ).filter(s => s.getAttribute('data-q') === q.id);
    const now = (el as HTMLSelectElement).value;
    const item = (q.body.items.find(x => x.id === el.getAttribute('data-i')) || {}).text || '';
    lost(el, '');
    if (!q.body.reuse && now)
      all.forEach(s => {
        if (s === el || s.value !== now) return;
        s.value = '';
        lost(s, 'Its match went to ' + item + '. Choose again.');
      });
    const out: Record<string, string> = {};
    all.forEach(s => s.value && (out[s.getAttribute('data-i') || ''] = s.value));
    return kept(q, out) || null;
  }

  /* Demo Mode's sample quiz asks this last when the quizTypes switch is on (s/quiz.js): the question as the `quiz`
     route sends it, its matches mixed as a try mixes them (shared/quiz-try-rules.js), its key, and the answer its
     returned try holds, three of four right. */
  const ITEMS = ['Nucleus', 'Mitochondria', 'Cell membrane', 'Chloroplast'];
  const MATCHES = [
    'Holds the cell’s instructions',
    'Releases energy from food',
    'Controls what enters and leaves',
    'Makes food from light',
    'Stores water for the whole plant',
  ];
  const matches = MATCHES.map((t, i) => ({ id: 'dq8-m' + (i + 1), text: t }));
  const SAMPLE = {
    question: {
      id: 'dq8',
      kind: 'match',
      prompt: 'Match each part of the cell to its job.',
      points: 2,
      multiple: false,
      choices: quizTryChoices({ id: 'dq8', kind: 'match', choices: matches }, { seed: 'demo-try' }),
      body: { items: ITEMS.map((t, i) => ({ id: 'dq8-i' + (i + 1), text: t })), reuse: false },
    },
    key: {
      answer: { 'dq8-i1': 'dq8-m1', 'dq8-i2': 'dq8-m2', 'dq8-i3': 'dq8-m3', 'dq8-i4': 'dq8-m4' },
      tolerance: null,
      why: null,
    },
    answer: { 'dq8-i1': 'dq8-m1', 'dq8-i2': 'dq8-m2', 'dq8-i3': 'dq8-m3', 'dq8-i4': 'dq8-m5' },
  };

  return { SAMPLE: SAMPLE, bodyFrom: bodyFrom, kept: kept, describe: describe, body: body, value: value };
})();

window.StudentQuizMatch = StudentQuizMatch; // bridge until the classic files that read it import it
