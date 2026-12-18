// @ts-check
/* The rules a quiz try follows on the server, written once here for the device, so the student page, Demo Mode and
   the teacher's app say what the server says (migration 2026120702;
   docs/decisions/2026-12-07-quiz-added-items-and-trim.md). Loaded by the student page and the teacher's app.

   quizAnswerText: a typed answer as it is kept. Trimmed at both ends of ASCII white space and of the no-break spaces
   (160 and 8239) a French keyboard puts before punctuation, as fv_private.quiz_answer_of trims a short answer, a
   blank and a number typed as text, and quiz_save a Text answer. Nothing inside is changed.

   quizItemOrder: the order a try shows a matching question's matches or an ordering question's items in. A try's order
   is made once, when it starts; an item the teacher adds later is not in it. Each item is given a draw, md5(the try's
   seed || its id); the items the try's order names take those draws back in rising order, in the order's order, so
   they keep it; then all are sorted by draw. An added item lands at any place with the same chance, and at the same
   place each time the try opens, never where the key has it by rule (an ordering's items are saved in the right
   order). It is _quiz_questions' rule draw for draw, md5 here as there, so a teacher reading a student's try sees the
   order the student saw (quizTryChoices) and Demo Mode's tries follow the same rule.

   quizNewQuestionOrder and quizKeepPassages: a passage's questions stay together and in their order (Quiz Answers
   Board, slice T7; docs/decisions/2026-12-05-quiz-type-storage.md 7), as _quiz_new_order makes a try's order and
   _quiz_questions lists it (2026120805), and as the student sees it. */
export function quizAnswerText(v: unknown): string {
  return typeof v === 'string' ? v.replace(/^[\t\n\v\f\r   ]+|[\t\n\v\f\r   ]+$/g, '') : '';
}

/* md5 of a text's UTF-8 bytes, as PostgreSQL's md5(text) in a UTF8 database: 32 hex digits. */
export const _MD5_S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
export const _MD5_K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
export function _quizMd5(s: string) {
  const bytes = new TextEncoder().encode(s);
  const words = new Uint32Array((((bytes.length + 8) >>> 6) + 1) * 16);
  bytes.forEach((b, i) => (words[i >> 2] |= b << ((i % 4) * 8)));
  words[bytes.length >> 2] |= 0x80 << ((bytes.length % 4) * 8);
  words[words.length - 2] = (bytes.length * 8) >>> 0;
  words[words.length - 1] = Math.floor(bytes.length / 0x20000000);
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let j = 0; j < words.length; j += 16) {
    let [a, b, c, d] = h;
    for (let i = 0; i < 64; i++) {
      const r = i >> 4;
      const f = r === 0 ? (b & c) | (~b & d) : r === 1 ? (d & b) | (~d & c) : r === 2 ? b ^ c ^ d : c ^ (b | ~d);
      const g = r === 0 ? i : r === 1 ? (5 * i + 1) % 16 : r === 2 ? (3 * i + 5) % 16 : (7 * i) % 16;
      const x = (a + f + _MD5_K[i] + words[j + g]) | 0;
      const n = _MD5_S[(r << 2) | (i & 3)];
      [a, d, c, b] = [d, c, b, (b + ((x << n) | (x >>> (32 - n)))) | 0];
    }
    [a, b, c, d].forEach((v, i) => (h[i] = (h[i] + v) | 0));
  }
  return h.map(v => [0, 8, 16, 24].map(n => ((v >>> n) & 255).toString(16).padStart(2, '0')).join('')).join('');
}

/* What PostgreSQL's jsonb output escapes in a string. */
export const _JSONB_ESC: Record<string, string> = {
  '"': '\\"',
  '\\': '\\\\',
  '\b': '\\b',
  '\f': '\\f',
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
};
/** A jsonb value. */
export type JsonbValue = string | number | boolean | null | JsonbValue[] | { [key: string]: JsonbValue };
/** A try's question_order: the seed it draws with, and the order of each question's choices by question id. */
export interface QuizTryOrder {
  seed?: JsonbValue;
  choices?: Record<string, string[]>;
  [key: string]: JsonbValue | undefined;
}
/** A value as PostgreSQL writes a jsonb as text: an object's keys by length, then byte by byte, with ", " and ": "
   between.*/
export function _quizJsonbText(v: JsonbValue): string {
  if (Array.isArray(v)) return '[' + v.map(_quizJsonbText).join(', ') + ']';
  if (v && typeof v === 'object') {
    const keys = Object.keys(v)
      .map(k => [k, new TextEncoder().encode(k)] as [string, Uint8Array])
      .sort(([, a], [, b]) => a.length - b.length || a.reduce((d, n, i) => d || n - b[i], 0))
      .map(([k]) => _quizJsonbText(k) + ': ' + _quizJsonbText((v as Record<string, JsonbValue>)[k]));
    return '{' + keys.join(', ') + '}';
  }
  if (typeof v !== 'string') return JSON.stringify(v);
  const esc = (c: string) => _JSONB_ESC[c] || '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0');
  return '"' + v.replace(/["\\\u0000-\u001f]/g, esc) + '"';
}

/** The seed a try's order draws with, as _quiz_questions takes it: the order's seed, or with none (a try started
   before 2026120506) the order itself as jsonb text. @param order the try's question_order */
export function quizTrySeed(order: QuizTryOrder | null | undefined) {
  const o = order && typeof order === 'object' ? order : {};
  return o.seed != null && typeof o.seed !== 'object' ? String(o.seed) : _quizJsonbText(o as JsonbValue);
}

/**
 * The items' ids in the order the try shows them.
 * @param ids the question's items, in the teacher's order
 * @param named the try's order of them, made when it started (it may leave out an item added since, and
 *   name one removed since)
 * @param seed the try's seed (quizTrySeed)
 **/
export function quizItemOrder(ids: string[], named: string[], seed: string): string[] {
  const key: Record<string, string> = {};
  ids.forEach(id => (key[id] = _quizMd5(seed + id)));
  const inTry = named.filter((id, i) => ids.indexOf(id) >= 0 && named.indexOf(id) === i);
  const draws = inTry.map(id => key[id]).sort();
  inTry.forEach((id, r) => (key[id] = draws[r]));
  return ids.slice().sort((a, b) => (key[a] < key[b] ? -1 : key[a] > key[b] ? 1 : ids.indexOf(a) - ids.indexOf(b)));
}

/**
 * A question's choices in the order a try shows them, as _quiz_questions lists them: a matching question's matches
 * and an ordering question's items by quizItemOrder (an ordering the try names none of never in the right order); a
 * choice question's choices those the order names, as it names them, then any added since, in the teacher's order.
 *@param order the try's question_order
 **/
export function quizTryChoices<C extends { id: string }>(
  q: { id: string; kind: string; choices?: C[] | null },
  order: QuizTryOrder | null | undefined,
): C[] | null {
  if (!Array.isArray(q.choices)) return null;
  const all = q.choices;
  const named = ((order && order.choices && order.choices[q.id]) || []) as string[];
  if (q.kind === 'match' || q.kind === 'order') {
    const ids = all.map(c => c.id);
    const seed = quizTrySeed(order);
    const right = (x: string[]) => x.every((id, i) => id === ids[i]);
    let out = quizItemOrder(ids, named, seed);
    // An ordering question the try's order names none of never shows in the right order (its items are saved in that
    // order): mixed so, it is mixed again by the seed followed by #1, #2 ... #11, the first that is not the right
    // order, so every other order is as likely; twelve right orders running are moved on by one, the first item last.
    // As _quiz_questions does (2026120805). One the order names keeps the order the try has.
    if (q.kind === 'order' && ids.length > 1 && !named.some(id => ids.indexOf(id) >= 0) && right(out)) {
      for (let n = 1; n <= 11 && right(out); n++) out = quizItemOrder(ids, [], seed + '#' + n);
      if (right(out)) out = out.slice(1).concat(out[0]);
    }
    return out.map(id => all[ids.indexOf(id)]);
  }
  const at = (c: C) => (named.indexOf(c.id) < 0 ? named.length + all.indexOf(c) : named.indexOf(c.id));
  return all.slice().sort((x, y) => at(x) - at(y));
}

/**
 * The questions' ids in the order a new try shows them, as _quiz_new_order (2026120805) makes it: when the quiz
 * shuffles, each block (a passage's questions, or a question under none) draws one number, so a passage is as likely
 * to come first as a single question; the blocks go by their draws, then by the place of their first question, and a
 * passage's questions stay together in their order. A quiz with no passage shuffles as it always did. Demo Mode
 * starts its tries by it.
 * @param qs the questions, in the teacher's order
 **/
export function quizNewQuestionOrder(
  qs: { id: string; passage_id?: string | null }[],
  shuffle: boolean,
  rand?: () => number,
): string[] {
  const group = (i: number) => qs[i].passage_id || qs[i].id;
  const draw: Record<string, number> = {};
  const first: Record<string, number> = {};
  qs.forEach((_, i) => {
    const g = group(i);
    if (g in first) return;
    first[g] = i;
    draw[g] = shuffle ? (rand || Math.random)() : 0;
  });
  const at = qs.map((_, i) => i);
  at.sort((a, b) => draw[group(a)] - draw[group(b)] || first[group(a)] - first[group(b)] || a - b);
  return at.map(i => qs[i].id);
}

/**
 * The questions as a try shows them: each passage's questions together, where the first of them is, the rest in the
 * order given. A try's order already keeps them so (quizNewQuestionOrder), and then nothing moves; a question added
 * under a passage after the try started comes under its passage, as _quiz_questions lists it since 2026120805 (it
 * listed it last before).
 **/
export function quizKeepPassages<Q extends { passage?: { id: unknown } | null }>(list: Q[]): Q[] {
  const of = (q: Q) => (q.passage ? q.passage.id : null);
  const out: Q[] = [];
  list.forEach(q => {
    const p = of(q);
    if (!p) out.push(q);
    else if (!out.some(x => of(x) === p)) out.push(...list.filter(x => of(x) === p));
  });
  return out;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  quizAnswerText,
  _quizMd5,
  _quizJsonbText,
  quizTrySeed,
  quizItemOrder,
  quizTryChoices,
  quizNewQuestionOrder,
  quizKeepPassages,
});
