/* Whether a bank sentence is true for a student. */
import { CLAIMS } from './claims.ts';
import { STORY_SLOTS, provenance } from './steps.ts';

/* The claims a gate decides, and whether a sentence passes them for this
   context: a sentence claiming one below its gate is not eligible. A
   context built by hand, without facts, has nothing to gate. */
const GATED = ['strength', 'improved', 'evenResults'];

function passesGates(s: CbSentence, ctx: CbCtx) {
  const f = ctx && ctx._f;
  if (!f || !ctx._facts) return true;
  const cs = (s.claims || []).filter(function (c) {
    return GATED.indexOf(c) >= 0;
  });
  if (!cs.length) return true;
  const pv = provenance(s, ctx);
  return cs.every(function (c) {
    return CLAIMS[c](pv, f as CbFacts, ctx);
  });
}

/* A sentence for some kinds of class (`subjects`), or for all but some
   (`except`); without either, for every class. */
function forFamily(s: CbSentence, family: string) {
  if (s.subjects && s.subjects.indexOf(family) < 0) return false;
  if (s.except && family && s.except.indexOf(family) >= 0) return false;
  return true;
}

/* A sentence fits when its class, slots and conditions match and every
   gated claim it makes passes its evidence gate (passesGates). */
export function fits(s: CbSentence, ctx: CbCtx) {
  return _fitsSlots(s, ctx) && passesGates(s, ctx);
}

/* opts.story === false: the story slots (STORY_SLOTS) are not required.
   verify() reads a sentence that way: a story is a condition for
   offering it, and what the sentence asserts about the story is a claim
   (improved, split, newcomer), so an approved sentence is not flagged
   when the story changes but its words still hold. */
export function _fitsSlots(s: CbSentence, ctx: CbCtx, opts?: CbOpts) {
  if (!forFamily(s, ctx._family || '')) return false;
  const needs = s.needs || [];
  const story = !(opts && opts.story === false);
  for (let i = 0; i < needs.length; i++) {
    if (!story && STORY_SLOTS.indexOf(needs[i]) >= 0) continue;
    if (!(ctx as Slots<CbCtx>)[needs[i]]) return false;
  }
  // The attendance figures are the year's totals: no attendance sentence that
  // says "this term", the bank's or the teacher's own (Colin, 2026-11-25).
  // A saved one is still checked (verify passes story: false).
  if (!(opts && opts.story === false) && (s.claims || []).indexOf('attendance') >= 0 && /\bthis term\b/i.test(s.text))
    return false;
  // "Since the last report": not before Report 1, when there is none.
  if (!(opts && opts.story === false) && ctx._f && !ctx._f.lastReport && /\bsince the last report\b/i.test(s.text))
    return false;
  // Missing work is counted so far this year: with a piece from outside
  // the term, no missing-work sentence that says "this term".
  if (
    ctx._f &&
    ctx._f.missingOutsideTerm > 0 &&
    (s.claims || []).indexOf('notHandedIn') >= 0 &&
    /\bthis term\b/i.test(s.text)
  )
    return false;
  if (!_fitsMine(s, ctx)) return false;
  const when = s.when || {};
  return Object.keys(when).every(function (k) {
    if (k === 'picture') return ctx.picture === when[k];
    if (k === 'standing') return ctx._standing === when[k];
    if (k === 'grade') return ctx._grade === when[k];
    if (k === 'path') return ctx._path === when[k];
    if (k === 'ieProblem') return ctx._ieProblem === when[k];
    if (k === 'nextSkill') return !!ctx._nextSkill && ctx._nextSkill === when[k];
    if (k === 'strongSkill') return !!ctx._strongSkill && ctx._strongSkill === when[k];
    if (k === 'topSkill') return !!ctx._topSkill && ctx._topSkill === when[k];
    if (k === 'evenWord') return !!ctx._evenWord && ctx._evenWord === when[k];
    if (k === 'highestSkill') return !!ctx._highestSkill && ctx._highestSkill === when[k];
    if (k === 'highestWord') return !!ctx._highestWord && ctx._highestWord === when[k];
    if (k === 'strengthWord') return !!ctx._strengthWord && ctx._strengthWord === when[k];
    return (ctx._habits || {})[k] === when[k];
  });
}

/* A teacher's own sentence (plan PR 10) holds only where it was written:
   `comps` names the competencies it was about, per slot (any one of them
   there now, as in "Offered when Evidence is a strength"), and `counts`
   whether a count was one or more, so "One assignment is" never reads
   "Three assignment is". Shared bank sentences have neither. */
function _fitsMine(s: CbSentence, ctx: CbCtx) {
  const comps = s.comps || {};
  const ok = Object.keys(comps).every(function (k) {
    const have = ((ctx._compNames || {})[k] || []).map(function (n) {
      return String(n).toLowerCase();
    });
    return (comps[k] || []).some(function (n) {
      return have.indexOf(String(n).toLowerCase()) >= 0;
    });
  });
  if (!ok) return false;
  const counts = s.counts || {};
  return Object.keys(counts).every(function (k) {
    const n = Number((ctx as Slots<CbCtx>)[k]) || 0;
    return counts[k] === 'one' ? n === 1 : n > 1;
  });
}
