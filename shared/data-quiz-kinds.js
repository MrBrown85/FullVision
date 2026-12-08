// @ts-check
/* A quiz question's answer key for shared/data-quizzes.js: checked for its kind as save_quiz checks it (True or
   False, Text, and the kinds 2026120506 added, docs/decisions/2026-12-05-quiz-type-storage.md; Short Answer first,
   Quiz Answers Board, Stage 4, T1), and as it is saved. */

const QUIZ_SHORT_MAX = 200;
const QUIZ_SHORT_ANSWERS_MAX = 20;

/** What is wrong with a question's key for its kind: 'answer', 'rules', or nothing. @param {any} q */
function quizKeyProblem(q) {
  const key = q.key;
  if (q.kind === 'true_false' && !_quizBool(key.answer)) return 'answer';
  if (q.kind === 'text' && key.answer != null) return 'answer';
  if (q.kind !== 'short') return key.rules == null ? null : 'rules';
  const said = key.answer;
  if (
    !Array.isArray(said) ||
    !said.length ||
    said.length > QUIZ_SHORT_ANSWERS_MAX ||
    said.some(function (/** @type {unknown} */ a, /** @type {number} */ j) {
      return (
        typeof a !== 'string' || !a || a !== _quizText(a) || [...a].length > QUIZ_SHORT_MAX || said.indexOf(a) !== j
      );
    })
  ) {
    return 'answer';
  }
  const rules = key.rules;
  if (
    !_plainObject(rules) ||
    Object.keys(rules).sort().join() !== 'ignore_accents,ignore_caps,ignore_spaces,others' ||
    !_quizBool(rules.ignore_caps) ||
    !_quizBool(rules.ignore_spaces) ||
    !_quizBool(rules.ignore_accents) ||
    (rules.others !== 'wrong' && rules.others !== 'assess')
  ) {
    return 'rules';
  }
  return null;
}

/** A question's key as it is saved: rules only on a kind that has them, as save_quiz before 2026120506 refuses
   the field. @param {any} q @returns {QuizKey} */
function _quizKeyOf(q) {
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
