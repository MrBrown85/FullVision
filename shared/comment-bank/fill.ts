/* A bank sentence with its slots filled, and the student it is about. */
import { CommentRealiser as R } from '../comment-realiser.ts';

/* A bank sentence as the realiser's tokens (CommentRealiser.tokens):
   the student in each role, a data slot's value as written (a note or a
   student's answer that holds "{name}" or "[a|b]" is never read as a
   slot), a [singular|plural] verb, and the slots built whole (the best
   piece, the strong habits) as their own tokens. */
function _tokensRaw(s: CbSentence, ctx: CbCtx) {
  const own = Object.prototype.hasOwnProperty;
  const toks = ctx._toks || {};
  return R.tokens(s.text, function (k: string) {
    if (own.call(toks, k) && toks[k] && own.call(ctx, k) && (ctx as Slots<CbCtx>)[k]) return toks[k];
    return own.call(ctx, k) && (ctx as Slots<CbCtx>)[k] != null ? String((ctx as Slots<CbCtx>)[k]) : '';
  });
}

export function sentenceTokens(s: CbSentence, ctx: CbCtx) {
  return _tokensRaw(s, ctxFor(s, ctx));
}

/* Whether a sentence as filled runs past its words: 20 (the realiser's
   rule), or the sentence's own `maxWords` (the two habits that would
   help, in the wording Colin approved, Nov 4). */
export function _tooLongFor(s: CbSentence | null | undefined, text: string) {
  const most = (s && s.maxWords) || 0;
  return most ? R.wordCount(text) > most : R.tooLong(text);
}

/* The context one sentence is filled from (the realiser's length rule,
   2026-11-01: the realised sentence counts, not the template). When
   "{strengths}" holds two skills and the sentence filled with both runs
   past 20 words, the slot holds the strongest skill alone ({strength}),
   and the provenance records that value. A sentence still over 20 words
   with one skill is not offered (_compose) and fails verify(). */
export function ctxFor(s: CbSentence, ctx: CbCtx) {
  if (!s || !ctx) return ctx;
  const text = String(s.text || '');
  if (/\{evenSkill\}/.test(text)) return _evenCtxFor(s, ctx);
  if (/\{highestSkill\}/.test(text)) return _highestCtxFor(s, ctx);
  if (!/\{strengths\}/.test(text)) return ctx;
  if (!ctx.strengths || !ctx.strength || ctx.strengths === ctx.strength) return ctx;
  if (!R.tooLong(R.render(_tokensRaw(s, ctx), whoOf(ctx), { named: true }))) return ctx;
  return Object.assign({}, ctx, { strengths: ctx.strength });
}

/* The same for "{evenSkill}": a frame that runs past 20 words with the
   first even skill (evenSkills, the least named in the class) holds the
   next even skill that keeps it within 20, with the facts and
   competency name behind the slot moved with it, so the provenance and
   verify() read the competency actually named. */
function _evenCtxFor(s: CbSentence, ctx: CbCtx) {
  const xs = ctx._evenSkills || [];
  if (!ctx.evenSkill || xs.length < 2) return ctx;
  const long = function (c: CbCtx) {
    return R.tooLong(R.render(_tokensRaw(s, c), whoOf(c), { named: true }));
  };
  if (!long(ctx)) return ctx;
  for (let i = 1; i < xs.length; i++) {
    const alt = Object.assign({}, ctx, {
      evenSkill: xs[i].skill,
      _facts: Object.assign({}, ctx._facts, { evenSkill: ['comp:' + xs[i].comp.id] }),
      _compNames: Object.assign({}, ctx._compNames, { evenSkill: [xs[i].comp.name] }),
    });
    if (!long(alt)) return alt;
  }
  return ctx;
}

/* The same for "{highestSkill}": a frame that runs past 20 words with
   the first highest-marked skill (highestSkills) holds the next one with
   the same proficiency word that keeps it within 20, its facts, key and
   word moved with it. */
function _highestCtxFor(s: CbSentence, ctx: CbCtx) {
  const xs = ctx._highestSkills || [];
  if (!ctx.highestSkill || xs.length < 2) return ctx;
  const long = function (c: CbCtx) {
    return R.tooLong(R.render(_tokensRaw(s, c), whoOf(c), { named: true }));
  };
  if (!long(ctx)) return ctx;
  for (let i = 1; i < xs.length; i++) {
    if (xs[i].word !== ctx._highestWord) continue;
    const alt = _withHighest(ctx, xs[i]);
    if (!long(alt)) return alt;
  }
  return ctx;
}

/* A context with another of the highest-marked skills in the slot. */
export function _withHighest(ctx: CbCtx, x: CbSkill) {
  return Object.assign({}, ctx, {
    highestSkill: x.skill,
    _highestSkill: x.key,
    _highestWord: x.word,
    _facts: Object.assign({}, ctx._facts, { highestSkill: ['comp:' + x.comp.id] }),
    _compNames: Object.assign({}, ctx._compNames, { highestSkill: [x.comp.name] }),
  });
}

/* Who a context is about: { name, p, onFile }. A context built by hand
   with pronouns counts them as on file. */
export function whoOf(ctx: CbCtx) {
  if (ctx._who) return ctx._who;
  return { name: ctx.name || '', p: ctx._p, onFile: !!ctx._p };
}

/* One sentence filled for the student where a sentence usually sits,
   after the first: their pronouns, they/them when none are on file. A draft
   puts each sentence in its place with realise(), which names the
   student in the first sentence that mentions them. opts.first: fill it
   as the comment's first sentence, naming the student. */
export function fill(s: CbSentence, ctx: CbCtx, opts?: CbOpts) {
  return R.render(sentenceTokens(s, ctx), whoOf(ctx), { named: !(opts && opts.first) });
}

/* A comment's sentences put in order and filled for their places (the
   realiser, plan PR 9): the student named in the first sentence that
   mentions them, pronouns after; teacher text as typed. order: positions
   or sentence ids; the screen calls this when the teacher moves a
   sentence. Returns { text, sentences }. */
export function realise(sentences: CbRaw[], order?: (string | number)[] | undefined) {
  return R.realise(sentences, order);
}

/* A draft with its sentences realised in their order. */
export function _realised(d: CbDraftParts & { replaced?: CbReplaced[] }) {
  const r = R.realise(d.sentences);
  return Object.assign({}, d, {
    text: r.text,
    sentences: r.sentences,
    ids: r.sentences.map(function (x: CbRaw) {
      return x.id;
    }),
  });
}
