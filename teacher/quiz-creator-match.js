// @ts-check
/* The Quiz Creator's Matching (docs/plans/quiz-board-build-plan.md, Stage 4, slice T3; board Types2): the pairs, each
   a Prompt → its Match, Add Pair; Extra Matches, which match no prompt; Matches Can Repeat; and Scoring, Each Pair (the
   points shared among the pairs, "0.5 Points per Pair") or All or Nothing. Saved as save_quiz takes it
   (docs/decisions/2026-12-05-quiz-type-storage.md 4): the matches, Extra Matches last, as choices; body { items,
   reuse }; the key each item's id to its match's id; rules { score }. A pair's prompt and match keep their ids while
   they are reworded; with Matches Can Repeat, pairs whose matches read the same share one. Part of the open question
   (teacher/quiz-creator-edit.js); its clicks come through teacher/quiz-creator-keys.js and its typing through the
   builder. Typed words reach the HTML only through esc. */
import { QuizCreatorEdit } from './quiz-creator-edit.js';
import { esc, icon16 } from '../shared/html.js';
import { quizMatchItems } from '../shared/quiz-match.js';

export const QuizCreatorMatch = (function () {
  'use strict';

  /** @type {{ api: any, I: any, P: any }} */
  const K = { api: null, I: {}, P: null }; // the builder's readers, the board's icons, the drawing's shared pieces

  const TEXT_MAX = 300;
  const PAIRS_MAX = 20;
  const MATCHES_MAX = 20;
  const ARROW = icon16('<path d="M2.5 8h11M9.5 4l4 4-4 4"></path>');

  /** @param {{ api: any, I: any, P: any }} kit */
  function bind(kit) {
    Object.assign(K, kit);
  }

  const newId = () => /** @type {any} */ (window).QuizData.newId();
  /** @param {string} l @param {string} r */
  const pair = (l, r) => ({ id: newId(), l: l, m: newId(), r: r });

  /* A new one: two empty pairs, no Extra Matches, matches used once, Each Pair. */
  /** @param {any} q */
  function fresh(q) {
    Object.assign(q, { pairs: [pair('', ''), pair('', '')], decoys: [], reuse: false, score: 'each' });
  }

  /* From list_quiz's question: each item with the match its key gives it; the matches no item has are Extra Matches. */
  /** @param {any} q @param {any} r */
  function fromSaved(q, r) {
    const key = (r.key && r.key.answer) || {};
    const all = /** @type {{ id: string, text: string }[]} */ (r.choices || []);
    const text = (/** @type {string} */ id) => (all.find(c => c.id === id) || { text: '' }).text;
    // was: the match the pair had when saved, which Matches Can Repeat may share with other pairs. Only the first pair
    // with a shared match keeps its id; the others have their own, so one reworded later is a match of its own, while
    // pairs whose matches read the same still go out as one (_matches).
    /** @type {string[]} */
    const seen = [];
    q.pairs = quizMatchItems(r.body).map(x => {
      const was = key[x.id] || '';
      const m = was && seen.indexOf(was) < 0 ? was : newId();
      seen.push(was);
      return { id: x.id, l: x.text, m: m, r: text(was), was: was };
    });
    const used = Object.keys(key).map(k => key[k]);
    q.decoys = all.filter(c => used.indexOf(c.id) < 0).map(c => ({ id: c.id, text: c.text }));
    q.reuse = !!(r.body && r.body.reuse);
    q.score = r.key && r.key.rules && r.key.rules.score === 'all' ? 'all' : 'each';
    q.saved = _ids(q);
  }

  /* The matches as saved: each pair's (one per wording with Matches Can Repeat, else one per pair), then the Extra
     Matches; and each item's match. Each pair has a match id of its own (fromSaved), so no two matches ever go out
     with one id. */
  /** @param {any} q */
  function _matches(q) {
    /** @type {{ id: string, text: string }[]} */
    const list = [];
    /** @type {Record<string, string>} */
    const answer = {};
    q.pairs.forEach((/** @type {any} */ p) => {
      const t = quizTrim(p.r);
      let hit = q.reuse ? list.find(m => m.text === t) : null;
      if (!hit) list.push((hit = { id: p.m, text: t }));
      answer[p.id] = hit.id;
    });
    q.decoys.forEach((/** @type {any} */ d) => list.push({ id: d.id, text: quizTrim(d.text) }));
    return { list: list, answer: answer };
  }

  /** The ids a save would keep, items then matches, for "added or removed" once answered. @param {any} q */
  const _ids = q =>
    JSON.stringify([
      q.pairs.map((/** @type {any} */ p) => p.id).sort(),
      _matches(q)
        .list.map(m => m.id)
        .sort(),
    ]);

  /** Once answered: two pairs that shared one match when saved and now read differently, named by their places, or
   * ''. Students' answers name that match, so it can be reworded only for both. @param {any} q */
  function _split(q) {
    const at = (/** @type {any} */ p) => q.pairs.indexOf(p) + 1;
    for (const p of q.pairs) {
      const o = q.pairs.find(
        (/** @type {any} */ x) => x !== p && x.was && x.was === p.was && quizTrim(x.r) !== quizTrim(p.r),
      );
      if (o)
        return (
          'Students have answered this question, so pairs ' +
          at(p) +
          ' and ' +
          at(o) +
          ' keep the match they share. Word both matches the same.'
        );
    }
    return '';
  }

  /* What is wrong, beside the field it is about. */
  /** @param {any} q @param {{ field: string, text: string }[]} list */
  function problems(q, list) {
    const pairs = (/** @type {string} */ text) => list.push({ field: 'pairs', text: text });
    const decoys = (/** @type {string} */ text) => list.push({ field: 'decoys', text: text });
    const rights = q.pairs.map((/** @type {any} */ p) => quizTrim(p.r));
    const extras = q.decoys.map((/** @type {any} */ d) => quizTrim(d.text));
    const long = (/** @type {string} */ t) => [...t].length > TEXT_MAX;
    if (q.pairs.some((/** @type {any} */ p) => !quizTrim(p.l) || !quizTrim(p.r)))
      pairs('Write each prompt and its match.');
    else if (q.pairs.some((/** @type {any} */ p) => long(quizTrim(p.l))) || rights.some(long))
      pairs('A prompt or a match can be up to 300 characters.');
    else if (!q.reuse && rights.some((/** @type {string} */ t, /** @type {number} */ i) => rights.indexOf(t) !== i))
      pairs('Each match is used once. Turn on Matches Can Repeat to use one for two prompts.');
    else if (q.answered && _ids(q) !== q.saved)
      pairs(_split(q) || 'Students have answered this question, so a pair or a match can’t be added or removed.');
    if (extras.some((/** @type {string} */ t) => !t)) decoys('Write each extra match, or remove it.');
    else if (extras.some(long)) decoys('An extra match can be up to 300 characters.');
    else if (extras.some((/** @type {string} */ t) => rights.indexOf(t) >= 0))
      decoys('An extra match can’t be the same as a match.');
    else if (_matches(q).list.length > MATCHES_MAX)
      decoys('A question can have up to 20 matches, extra matches included.');
  }

  /* As save_quiz takes it: the matches, the body, the key's answer and its rules, into the question given, which it
     returns (a card question as calc.js reads it, for the Undo bar). */
  /** @param {any} q @param {any} into */
  function toSave(q, into) {
    const m = _matches(q);
    into.choices = m.list;
    into.body = {
      items: q.pairs.map((/** @type {any} */ p) => ({ id: p.id, text: quizTrim(p.l) })),
      reuse: !!q.reuse,
    };
    Object.assign(into.key, { answer: m.answer, why: null, rules: { score: q.score } });
    return into;
  }

  /** "0.5 Points per Pair", or nothing with All or Nothing. @param {any} q */
  function _per(q) {
    if (q.score !== 'each') return '';
    const each = formatPoints((K.api.pts(q) || 0) / Math.max(1, q.pairs.length));
    return each + (each === '1' ? ' Point' : ' Points') + ' per Pair';
  }

  /* One row: a box, and its trash can. */
  /** @param {any} q @param {string} f @param {number} j @param {string} value @param {string} name @param {string} rm
   * @param {boolean} off */
  function _box(q, f, j, value, name, rm, off) {
    return (
      `<input type="text" class="qz-field" maxlength="${TEXT_MAX}" data-quiz-f="${f}" data-k="${q.k}" ` +
      `data-j="${j}" value="${esc(value)}" aria-label="${esc(name)}"` +
      (j === 0 ? K.P.bad(q, f === 'decoy' ? 'decoys' : 'pairs') : '') +
      '>' +
      (rm
        ? `<button type="button" class="qz-icon" data-qc="${rm}" data-k="${q.k}" data-v="${j}" ` +
          `aria-label="Remove ${f === 'decoy' ? 'extra match' : 'pair'} ${j + 1}"${off ? ' disabled' : ''}>` +
          `${K.I.trash}</button>`
        : '')
    );
  }

  /* The open Matching, below its question. */
  // html-safe: the prompts and matches through esc
  /** @param {any} q */
  function body(q) {
    const k = q.k;
    const few = q.pairs.length <= 2;
    const pairs = q.pairs
      .map(
        (/** @type {any} */ p, /** @type {number} */ j) =>
          `<li class="qz-pair">${_box(q, 'pairL', j, p.l, 'Prompt ' + (j + 1), '', false)}` +
          `<span class="qz-arrow">${ARROW}</span>${_box(q, 'pairR', j, p.r, 'Match for prompt ' + (j + 1), 'rmPair', few)}</li>`,
      )
      .join('');
    const decoys = q.decoys
      .map(
        (/** @type {any} */ d, /** @type {number} */ j) =>
          `<li class="qz-ans-row">${_box(q, 'decoy', j, d.text, 'Extra match ' + (j + 1), 'rmDecoy', false)}</li>`,
      )
      .join('');
    const add = (/** @type {string} */ qc, /** @type {string} */ label, /** @type {boolean} */ room) =>
      room
        ? `<button type="button" class="qz-quiet qz-ans-add" data-qc="${qc}" data-k="${k}">${K.I.plus}${label}</button>`
        : '';
    const scoring = [
      ['each', 'Each Pair'],
      ['all', 'All or Nothing'],
    ]
      .map(x => QuizCreatorEdit.seg('score', k, x[0], q.score === x[0]) + '>' + x[1] + '</button>')
      .join('');
    const per = _per(q);
    return (
      `<div class="qz-fld"><div class="qz-pair-head" aria-hidden="true"><span class="qz-label">Prompt</span><span>` +
      `</span><span class="qz-label">Match</span><span></span></div><ul class="qz-ans-list">${pairs}</ul>` +
      `${add('addPair', 'Add Pair', q.pairs.length < PAIRS_MAX)}${K.P.err(q, 'pairs')}</div>` +
      `<div class="qz-fld"><span class="qz-label" id="qz-x-${k}">Extra Matches</span>` +
      (decoys ? `<ul class="qz-ans-list" aria-labelledby="qz-x-${k}">${decoys}</ul>` : '') +
      `${add('addDecoy', 'Add Extra Match', _matches(q).list.length < MATCHES_MAX)}${K.P.err(q, 'decoys')}</div>` +
      `<div class="qz-rules"><div class="qz-line"><span class="qz-line-name" id="qz-re-${k}">Matches Can Repeat</span>` +
      `<button type="button" class="qz-switch" role="switch" aria-checked="${!!q.reuse}" aria-labelledby="qz-re-${k}" ` +
      `data-qc="reuse" data-k="${k}"><span></span></button></div></div><div class="qz-line qz-score">` +
      `<span class="qz-line-name" id="qz-sc-${k}">Scoring</span>` +
      (per ? `<span class="qz-chip" id="qz-per-${k}">${per}</span>` : '') +
      `<div class="qz-seg qz-seg-sm" role="radiogroup" aria-labelledby="qz-sc-${k}">${scoring}</div></div>`
    );
  }

  /* A click on one of its own controls; false when it is not one. */
  /** @param {string} qc @param {any} q @param {string} v @param {(sel?: string) => void} draw */
  function edit(qc, q, v, draw) {
    const at = '.quiz-edit[data-k="' + q.k + '"] ';
    const j = Number(v);
    if (qc === 'addPair') {
      q.pairs.push(pair('', ''));
      draw(at + '.qz-pair:last-child .qz-field');
    } else if (qc === 'rmPair' && q.pairs.length > 2) {
      q.pairs.splice(j, 1);
      draw(at + '.qz-pair:nth-child(' + Math.max(1, j) + ') [data-quiz-f="pairR"]');
    } else if (qc === 'addDecoy') {
      q.decoys.push({ id: newId(), text: '' });
      draw(at + '[data-quiz-f="decoy"][data-j="' + (q.decoys.length - 1) + '"]');
    } else if (qc === 'rmDecoy') {
      q.decoys.splice(j, 1);
      draw(
        q.decoys.length
          ? at + '[data-quiz-f="decoy"][data-j="' + Math.max(0, j - 1) + '"]'
          : at + '[data-qc="addDecoy"]',
      );
    } else if (qc === 'reuse') {
      q.reuse = !q.reuse;
      draw(at + '[data-qc="reuse"]');
    } else if (qc === 'score' && (v === 'each' || v === 'all')) {
      q.score = v;
      draw(at + '[data-qc="score"][data-v="' + v + '"]');
    } else return qc === 'rmPair';
    return true;
  }

  /* Typing (the builder's input): a prompt, a match or an Extra Match is kept; Points changes the share each pair
     earns. */
  /** @param {any} q @param {string} f @param {string} v @param {HTMLElement} el */
  function typed(q, f, v, el) {
    const j = Number(el.dataset.j);
    if (f === 'pairL' && q.pairs[j]) q.pairs[j].l = v;
    if (f === 'pairR' && q.pairs[j]) q.pairs[j].r = v;
    if (f === 'decoy' && q.decoys[j]) q.decoys[j].text = v;
    const per = document.getElementById('qz-per-' + q.k);
    if (per && f === 'points') per.textContent = _per(q);
  }

  /* Preview as a Student: each prompt with a closed drop-down. */
  // html-safe: the prompts through esc
  /** @param {any} q */
  function preview(q) {
    const rows = q.pairs
      .map(
        (/** @type {any} */ p) =>
          `<li><span>${esc(quizTrim(p.l) || ' ')}</span><span class="qz-pv-sel">Choose${K.I.chev}</span></li>`,
      )
      .join('');
    return '<ul class="qz-pv-match">' + rows + '</ul>';
  }

  /** What the key is, for the Undo bar's "the key changed". @param {any} q */
  function keyOf(q) {
    const m = _matches(q);
    return [m.list, m.answer, q.pairs.map((/** @type {any} */ p) => quizTrim(p.l)), !!q.reuse, q.score];
  }

  /** Something written in it. @param {any} q */
  const written = q =>
    q.pairs.some((/** @type {any} */ p) => quizTrim(p.l) || quizTrim(p.r)) ||
    q.decoys.some((/** @type {any} */ d) => quizTrim(d.text));

  return {
    bind: bind,
    fresh: fresh,
    fromSaved: fromSaved,
    problems: problems,
    toSave: toSave,
    body: body,
    edit: edit,
    typed: typed,
    preview: preview,
    keyOf: keyOf,
    written: written,
  };
})();

window.QuizCreatorMatch = QuizCreatorMatch; // bridge until the classic files that read it import it
