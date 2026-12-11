// @ts-check
/* A quiz question's answer key for shared/data-quizzes.js: checked for its kind as save_quiz checks it (True or
   False, Text, and the kinds 2026120506 added, docs/decisions/2026-12-05-quiz-type-storage.md; Short Answer, then
   Fill in the Blanks, Matching, Ordering and Number With a Unit, Quiz Answers Board, Stage 4, T1 to T5), with the body a
   kind shows the student, and as it is saved. */

import { QUIZ_NUMBER_UNIT_MAX } from './quiz-number.js';

export const QUIZ_SHORT_MAX = 200;
export const QUIZ_SHORT_ANSWERS_MAX = 20;
export const QUIZ_BLANKS_MAX = 20;
export const QUIZ_BLANK_PART_MAX = 1000;
export const QUIZ_BANK_MAX = 40;
/** The kinds save_quiz takes so far: the four first, then Short Answer, Fill in the Blanks, Matching and Ordering (T1
   to T4). */
export const QUIZ_KINDS = ['choice', 'true_false', 'number', 'text', 'short', 'blanks', 'match', 'order'];
/** The kinds whose choices are saved: a choice question's, a matching's matches, an ordering's items. */
export const QUIZ_CHOICE_KINDS = ['choice', 'match', 'order'];

/** Accepted answers as save_quiz takes them: 1 to 20, each 1 to 200 characters with no space at either end.
   @param {unknown} said @param {boolean} once each once (a Short Answer's) */
export function _quizWordsBad(said, once) {
  return (
    !Array.isArray(said) ||
    !said.length ||
    said.length > QUIZ_SHORT_ANSWERS_MAX ||
    said.some(
      (a, j) =>
        typeof a !== 'string' ||
        !a ||
        a !== _quizText(a) ||
        [...a].length > QUIZ_SHORT_MAX ||
        (once && said.indexOf(a) !== j),
    )
  );
}

/** The Spelling switches, and Other Answers on a Short Answer. @param {any} rules @param {boolean} others */
export function _quizSpellingBad(rules, others) {
  const names = 'ignore_accents,ignore_caps,ignore_spaces' + (others ? ',others' : '');
  return (
    !_plainObject(rules) ||
    Object.keys(rules).sort().join() !== names ||
    !_quizBool(rules.ignore_caps) ||
    !_quizBool(rules.ignore_spaces) ||
    !_quizBool(rules.ignore_accents) ||
    (others && rules.others !== 'wrong' && rules.others !== 'assess')
  );
}

/** A Fill in the Blanks body, { parts, bank }: the sentence as text pieces and { id } blanks (1 to 20, each a
   version-4 UUID used once), and the Word Bank, if any. Its blanks' ids, or null when it is not one.
   @param {any} b @returns {string[] | null} */
export function quizBlanksOf(b) {
  if (!_plainObject(b) || Object.keys(b).some(x => x !== 'parts' && x !== 'bank') || !Array.isArray(b.parts))
    return null;
  if (b.parts.length > 200 || new TextEncoder().encode(JSON.stringify(b)).length > 20000) return null;
  /** @type {string[]} */
  const ids = [];
  for (const p of b.parts) {
    const blank = _plainObject(p) && Object.keys(p).join() === 'id' && _QUIZ_V4.test(p.id) && ids.indexOf(p.id) < 0;
    if (blank) ids.push(p.id);
    else if (typeof p !== 'string' || !p || [...p].length > QUIZ_BLANK_PART_MAX) return null;
  }
  const bank = b.bank;
  const bankOk =
    bank === undefined ||
    (Array.isArray(bank) &&
      bank.length > 0 &&
      bank.length <= QUIZ_BANK_MAX &&
      bank.every(w => typeof w === 'string' && !!w && [...w].length <= QUIZ_SHORT_MAX));
  return ids.length && ids.length <= QUIZ_BLANKS_MAX && bankOk ? ids : null;
}

/** A Matching body, { items, reuse }: 2 to 20 items to match, each { id, text } with a version-4 UUID used once and 1
   to 300 characters, and Matches Can Repeat. Its items' ids, or null when it is not one. @param {any} b
   @returns {string[] | null} */
export function quizMatchOf(b) {
  if (!_plainObject(b) || Object.keys(b).sort().join() !== 'items,reuse' || !_quizBool(b.reuse)) return null;
  if (!Array.isArray(b.items) || new TextEncoder().encode(JSON.stringify(b)).length > 20000) return null;
  /** @type {string[]} */
  const ids = [];
  for (const x of b.items) {
    const t = _plainObject(x) && Object.keys(x).sort().join() === 'id,text' ? _quizText(x.text) : '';
    if (!t || typeof x.text !== 'string' || [...t].length > 300 || !_QUIZ_V4.test(x.id) || ids.indexOf(x.id) >= 0)
      return null;
    ids.push(x.id);
  }
  return ids.length >= 2 && ids.length <= QUIZ_BLANKS_MAX ? ids : null;
}

/** A Matching key: each item's id to one of its matches' ids, each match once unless Matches Can Repeat; Scoring Each
   Pair or All or Nothing. 'body', 'answer', 'rules', or nothing. @param {any} q */
export function _quizMatchProblem(q) {
  const ids = quizMatchOf(q.body);
  if (!ids) return 'body';
  const said = q.key.answer;
  const matches = (q.choices || []).map((/** @type {any} */ c) => c.id);
  const picked = ids.map(id => (_plainObject(said) ? said[id] : null));
  if (
    !_plainObject(said) ||
    _quizSorted(Object.keys(said)).join() !== _quizSorted(ids).join() ||
    picked.some(m => matches.indexOf(m) < 0) ||
    (!q.body.reuse && picked.some((m, i) => picked.indexOf(m) !== i))
  )
    return 'answer';
  return _quizScoreBad(q.key.rules, 'each') ? 'rules' : null;
}

/** Scoring, { score }: the kind's partial credit ('each' a matching's, 'steps' an ordering's) or All or Nothing.
   @param {any} rules @param {string} partial */
export function _quizScoreBad(rules, partial) {
  return !_plainObject(rules) || Object.keys(rules).join() !== 'score' || [partial, 'all'].indexOf(rules.score) < 0;
}

/** An Ordering key: its items' ids (the choices) in the order they are listed, which is the right order; Scoring
   Partial Credit or All or Nothing. No body. 'body', 'answer', 'rules', or nothing. @param {any} q */
export function _quizOrderProblem(q) {
  if (q.body != null) return 'body';
  const ids = (q.choices || []).map((/** @type {any} */ c) => c.id);
  const said = q.key.answer;
  if (!Array.isArray(said) || said.length !== ids.length || said.some((id, i) => id !== ids[i])) return 'answer';
  return _quizScoreBad(q.key.rules, 'steps') ? 'rules' : null;
}

/** A Number With a Unit's body and rules (T5): the body { unit, fractions }, or none; a unit of 1 to 20 characters
   with no space at either end, Fractions only as true; rules { unit_required, missing_unit: wrong | assess } only with
   a unit. 'body', 'rules', or nothing; the answer and tolerance are checked as every number's are. @param {any} q */
export function _quizNumberProblem(q) {
  const b = q.body;
  const r = q.key.rules;
  const unit = (/** @type {unknown} */ u) =>
    u === undefined || (typeof u === 'string' && !!u && u === _quizText(u) && [...u].length <= QUIZ_NUMBER_UNIT_MAX);
  const names = _plainObject(b) ? Object.keys(b) : [];
  if (b != null && (!names.length || names.some(x => x !== 'unit' && x !== 'fractions'))) return 'body';
  if (b != null && (!unit(b.unit) || (b.fractions !== undefined && b.fractions !== true))) return 'body';
  if (r == null) return null;
  const ok = _plainObject(r) && Object.keys(r).sort().join() === 'missing_unit,unit_required';
  return ok && b && b.unit && _quizBool(r.unit_required) && ['wrong', 'assess'].includes(r.missing_unit)
    ? null
    : 'rules';
}

/** A Text question's body (T8): none, or { long, levels }: Long Answer as true or false, and Assessed By Level's four
   descriptors, each 1 to 300 characters with no space at either end. true when it is not that. @param {any} b */
export function _quizTextBodyBad(b) {
  if (b == null) return false;
  const names = _plainObject(b) ? Object.keys(b) : [];
  const said = (/** @type {unknown} */ d) => typeof d === 'string' && !!d && d === _quizText(d) && [...d].length <= 300;
  return (
    !names.length ||
    names.some(x => x !== 'long' && x !== 'levels') ||
    (b.long !== undefined && !_quizBool(b.long)) ||
    (b.levels !== undefined && !(Array.isArray(b.levels) && b.levels.length === 4 && b.levels.every(said)))
  );
}

/** What is wrong with a question's key for its kind, or its body: 'answer', 'rules', 'body', or nothing.
   @param {any} q */
export function quizKeyProblem(q) {
  // A picture (T6) may sit in any kind's body, as save_quiz takes it: a version-4 UUID; the rest is the kind's own.
  if (_plainObject(q.body) && 'picture' in q.body) {
    const { picture, ...rest } = q.body;
    if (typeof picture !== 'string' || !_QUIZ_V4.test(picture)) return 'body';
    return quizKeyProblem(Object.assign({}, q, { body: Object.keys(rest).length ? rest : null }));
  }
  const key = q.key;
  if (q.kind === 'match') return _quizMatchProblem(q);
  if (q.kind === 'order') return _quizOrderProblem(q);
  if (q.kind === 'number') return _quizNumberProblem(q);
  if (q.kind === 'text' && _quizTextBodyBad(q.body)) return 'body';
  if (q.kind !== 'blanks' && q.kind !== 'text' && q.body != null) return 'body';
  if (q.kind === 'true_false' && !_quizBool(key.answer)) return 'answer';
  if (q.kind === 'text' && key.answer != null) return 'answer';
  if (q.kind === 'short') {
    if (_quizWordsBad(key.answer, true)) return 'answer';
    return _quizSpellingBad(key.rules, true) ? 'rules' : null;
  }
  if (q.kind !== 'blanks') return key.rules == null ? null : 'rules';
  const ids = quizBlanksOf(q.body);
  if (!ids) return 'body';
  const said = key.answer;
  if (
    !_plainObject(said) ||
    _quizSorted(Object.keys(said)).join() !== _quizSorted(ids).join() ||
    ids.some(id => _quizWordsBad(said[id], false))
  ) {
    return 'answer';
  }
  return _quizSpellingBad(key.rules, false) ? 'rules' : null;
}

/** A question's key as it is saved: rules only on a kind that has them, as save_quiz before 2026120506 refuses
   the field. @param {any} q @returns {QuizKey} */
export function _quizKeyOf(q) {
  const key = q.key || {};
  /** @type {QuizKey} */
  const out = {
    answer: key.answer == null ? null : JSON.parse(JSON.stringify(key.answer)),
    tolerance: q.kind === 'number' && key.tolerance != null ? key.tolerance : null,
    why: _quizText(key.why) || null,
  };
  if (key.rules) out.rules = key.rules;
  return out;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  QUIZ_SHORT_MAX,
  QUIZ_SHORT_ANSWERS_MAX,
  QUIZ_BLANKS_MAX,
  QUIZ_BLANK_PART_MAX,
  QUIZ_BANK_MAX,
  QUIZ_KINDS,
  QUIZ_CHOICE_KINDS,
  _quizWordsBad,
  _quizSpellingBad,
  quizBlanksOf,
  quizMatchOf,
  _quizMatchProblem,
  _quizScoreBad,
  _quizOrderProblem,
  _quizNumberProblem,
  _quizTextBodyBad,
  quizKeyProblem,
  _quizKeyOf,
});
