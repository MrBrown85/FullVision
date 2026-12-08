// @ts-check
/* Two rules a quiz try follows on the server, written once here for the device, so the student page, Demo Mode and
   the Quiz Creator say what the server says (migration 2026120702;
   docs/decisions/2026-12-07-quiz-added-items-and-trim.md). Loaded by the student page and the teacher's app.

   answerText: a typed answer as it is kept. Trimmed at both ends of ASCII white space and of the no-break spaces
   (160 and 8239) a French keyboard puts before punctuation, as fv_private.quiz_answer_of trims a short answer, a
   blank and a number typed as text, and quiz_save a Text answer. Nothing inside is changed.

   itemOrder: the order a try shows a matching question's matches or an ordering question's items in. A try's order
   is made once, when it starts; an item the teacher adds later is not in it. Each item is given a draw from the try's
   seed and its id; the items the try's order names take those draws back in rising order, in the order's order, so
   they keep it; then all are sorted by draw. An added item lands at any place with the same chance, and at the same
   place each time the try opens, never where the key has it by rule (an ordering's items are saved in the right
   order). _quiz_questions does the same with md5 for its draw; here it is a 32-bit FNV-1a, mixed. Nothing draws a
   matching or ordering question yet: Matching and Ordering (slices T3 and T4) show a Demo Mode try's items through
   this, from a seed and an order kept with the try. */
var QuizTryRules = (function () {
  'use strict';

  const EDGES = /^[\t\n\v\f\r \u00a0\u202f]+|[\t\n\v\f\r \u00a0\u202f]+$/g;

  /** @param {unknown} v @returns {string} */
  function answerText(v) {
    return typeof v === 'string' ? v.replace(EDGES, '') : '';
  }

  /** A seed and an id's draw: eight hex digits, sorted as text. @param {string} s */
  function draw(s) {
    let x = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      x ^= s.charCodeAt(i);
      x = Math.imul(x, 0x01000193) >>> 0;
    }
    // FNV-1a's last letters reach only its low bits: one more mix spreads them (murmur3's last step).
    x ^= x >>> 16;
    x = Math.imul(x, 0x85ebca6b) >>> 0;
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35) >>> 0;
    x ^= x >>> 16;
    return ('0000000' + (x >>> 0).toString(16)).slice(-8);
  }

  /**
   * The items' ids in the order the try shows them.
   * @param {string[]} ids the question's items, in the teacher's order
   * @param {string[]} named the try's order of them, made when it started (it may leave out an item added since, and
   *   name one removed since)
   * @param {string} seed the try's seed
   * @returns {string[]}
   */
  function itemOrder(ids, named, seed) {
    /** @type {Record<string, string>} */
    const key = {};
    ids.forEach(id => (key[id] = draw(seed + id)));
    const inTry = named.filter((id, i) => ids.indexOf(id) >= 0 && named.indexOf(id) === i);
    const draws = inTry.map(id => key[id]).sort();
    inTry.forEach((id, r) => (key[id] = draws[r]));
    return ids.slice().sort((a, b) => (key[a] < key[b] ? -1 : key[a] > key[b] ? 1 : ids.indexOf(a) - ids.indexOf(b)));
  }

  return { answerText: answerText, itemOrder: itemOrder };
})();
