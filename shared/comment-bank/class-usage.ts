/* The sentences classmates' comments already hold. */
import { _comment, _holds, pattern } from './read-back.ts';
import { _bankSentence } from './step-order.ts';

/* The sentences of each student's latest draft this session, per class:
   { cid: { sid: [{ id, text }] } }. A sentence that is mostly slots has
   no pattern to find in a saved comment (pattern()), so its use is known
   only from this record, and only while that classmate's saved comment
   still holds the text drafted. Kept in memory only. */
export const _drafted: Record<string, Record<string, { id: string; text: string }[]>> = {};

/* How many classmates have each bank sentence: { sentence id: n }. Read
   off their saved comments for this report, so it survives a reload: a
   sentence counts for a classmate when its pattern is in their comment,
   or, for a sentence with no pattern, when this session drafted it for
   them and their comment still holds that text. comments: [{ sid, text }]
   (or plain strings, which only patterns can match). extra: sentences
   after the bank's (draft()'s course-set ones). Which sentences a
   comment holds is kept per text (_heldIn), so only a changed comment
   is read again. */
const _held = new WeakMap();

function _heldIn(sentences: CbSentence[]) {
  let memo = _held.get(sentences);
  // The same sentences, with the same ids and wording, as when kept.
  const same =
    memo &&
    memo.refs.length === sentences.length &&
    sentences.every(function (s, i) {
      return s === memo.refs[i] && s.id === memo.ids[i] && s.text === memo.texts[i];
    });
  if (!same) {
    memo = { refs: sentences.slice(), ids: [], texts: [], byText: new Map() };
    sentences.forEach(function (s) {
      memo.ids.push(s.id);
      memo.texts.push(s.text);
    });
    _held.set(sentences, memo);
  }
  return function (text: string) {
    let at = memo.byText.get(text);
    if (at) return at;
    if (memo.byText.size > 2000) memo.byText.clear();
    const lower = text.toLowerCase();
    at = [];
    sentences.forEach(function (s, i) {
      if (_holds(s, text, lower)) at.push(i);
    });
    memo.byText.set(text, at);
    return at;
  };
}

export function classUsage(
  bank: CbBank,
  comments: CbCommentIn[] | undefined,
  cid: string,
  sid: string,
  extra?: CbSentence[],
) {
  const mine = sid == null ? null : String(sid);
  const list = (comments || []).map(_comment).filter(function (c) {
    return c.sid == null || c.sid !== mine;
  });
  const all = extra && extra.length ? bank.sentences.concat(extra) : bank.sentences;
  const hits = new Array(all.length).fill(0);
  const count = function (held: number[], at: number) {
    held.forEach(function (i) {
      hits[at + i]++;
    });
  };
  const inBank = _heldIn(bank.sentences);
  const inExtra = all !== bank.sentences ? _heldIn(extra as CbSentence[]) : null;
  list.forEach(function (c) {
    count(inBank(c.text), 0);
    if (inExtra) count(inExtra(c.text), bank.sentences.length);
  });
  const out: Record<string, number> = {};
  const add: (id: string, n?: number) => void = function (id, n): void {
    out[id] = (out[id] || 0) + (n || 1);
  };
  all.forEach(function (s, i) {
    if (hits[i]) add(s.id, hits[i]);
  });
  if (all !== bank.sentences) bank = { parts: bank.parts, sentences: all };
  const record = (cid != null && _drafted[cid]) || {};
  list.forEach(function (c) {
    const seen: Record<string, boolean> = {};
    (record[c.sid as string] || []).forEach(function (x) {
      const s = _bankSentence(bank, x.id);
      if (!s || seen[x.id] || pattern(s) || c.text.indexOf(x.text) < 0) return;
      seen[x.id] = true;
      add(x.id);
    });
  });
  return out;
}
