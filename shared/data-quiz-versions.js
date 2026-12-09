// @ts-check
/* A question changed while students write (Quiz Answers Board, Stage 3; docs/decisions/2026-12-09-quiz-changed-while-writing.md),
   in Demo Mode. On the server each question counts what the student sees of it (quiz_question.version, moved by
   triggers only on a real change, migration 2026120901) and list_quiz_tries says of each sent answer whether it was
   given to an older version (before_change). Demo Mode keeps the same count beside its quiz (`versions`, by question,
   in gb-quizzes-<cid>, only those past 1) and reads its sample tries' answers by it, so the card's "Answered Before the Change" shows
   there too. The rule is the triggers': the kind, prompt, Several Right, a choice's text, the body, the passage a
   question sits under and that passage's words, or Unit Required; never points, competency, position or the key, and
   not a choice or item moved in the list. Nothing here touches a grade. */

/** A value as text with every object's keys in order, so two saves compare by content, as jsonb does. @param {unknown} v
 * @returns {string} */
function _qvText(v) {
  if (Array.isArray(v)) return '[' + v.map(_qvText).join(',') + ']';
  if (v && typeof v === 'object') {
    const o = /** @type {Record<string, unknown>} */ (v);
    const keys = Object.keys(o)
      .filter(k => o[k] !== undefined)
      .sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + _qvText(o[k])).join(',') + '}';
  }
  return JSON.stringify(v === undefined ? null : v);
}

/** A list of {id, ...} by id, for comparing what a list holds and not where. @param {unknown} list */
function _qvById(list) {
  const all = (Array.isArray(list) ? list : []).map(_qvText);
  return '[' + all.sort().join(',') + ']';
}

/** Has what the student sees of a question changed between two saves? @param {any} was @param {any} now
 * @param {any} wasPassage @param {any} nowPassage @param {any} wasKey @param {any} nowKey */
function quizSeenChanged(was, now, wasPassage, nowPassage, wasKey, nowKey) {
  const body = (/** @type {any} */ b) => _qvText(Object.assign({}, b || {}, { items: undefined }));
  const words = (/** @type {any} */ p) => (p ? _qvText([p.title, p.text]) : '');
  const unit = (/** @type {any} */ k) => !!(k && k.rules && k.rules.unit_required === true);
  return (
    was.kind !== now.kind ||
    was.prompt !== now.prompt ||
    !!was.multiple !== !!now.multiple ||
    (was.passage_id || null) !== (now.passage_id || null) ||
    body(was.body) !== body(now.body) ||
    _qvById(was.choices) !== _qvById(now.choices) ||
    _qvById(was.body && was.body.items) !== _qvById(now.body && now.body.items) ||
    words(wasPassage) !== words(nowPassage) ||
    unit(wasKey) !== unit(nowKey)
  );
}

/**
 * Demo Mode's save: each question's version after it, as the triggers would leave it, kept on the quiz in `store`
 * (gb-quizzes-<cid>), which comes back. `before` is the stored quiz before the save, `keys` the answer keys after it;
 * the keys before it are still in gb-quiz-keys-<cid>, written after this. A quiz removed has nothing to count.
 * @param {string} cid @param {any} before @param {any} store @param {string} aid @param {Record<string, any>} keys
 */
function quizDemoVersions(cid, before, store, aid, keys) {
  const after = store.quizzes[aid];
  if (!after) return store;
  const was = (before && before.versions) || {};
  const oldKeys = _quizKeysLoad(cid);
  /** @type {Record<string, any>} */
  const old = {};
  ((before && before.questions) || []).forEach((/** @type {any} */ q) => (old[q.id] = q));
  const passage = (/** @type {any} */ quiz, /** @type {any} */ id) =>
    ((quiz && quiz.passages) || []).filter((/** @type {any} */ p) => p.id === id)[0] || null;
  /** @type {Record<string, number>} */
  const out = {};
  (after.questions || []).forEach((/** @type {any} */ q) => {
    const o = old[q.id];
    const v = Number(was[q.id]) || 1;
    const moved =
      !!o &&
      quizSeenChanged(o, q, passage(before, o.passage_id), passage(after, q.passage_id), oldKeys[q.id], keys[q.id]);
    if (v + (moved ? 1 : 0) > 1) out[q.id] = v + (moved ? 1 : 0);
  });
  // Every question at 1 (none changed yet): kept as a quiz always was, with no versions.
  if (Object.keys(out).length) after.versions = out;
  else delete after.versions;
  return store;
}

/**
 * One of Demo Mode's sent tries, as list_quiz_tries gives it, with before_change on each answer: given to an older
 * version of its question than the question has now (an answer kept with no version reads as 1).
 * @param {string} cid @param {string} aid @param {any} t
 */
function quizDemoBeforeChange(cid, aid, t) {
  const one = _quizStoreRead(_quizDemoKey(cid), () => _quizDemoLoad(cid)).quizzes[aid];
  const versions = (one && one.versions) || {};
  (t.answers || []).forEach((/** @type {any} */ a) => {
    a.before_change = (Number(a.version) || 1) < (Number(versions[a.question_id]) || 1);
  });
  return t;
}
