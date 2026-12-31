/* A draft checked against the facts, and the retired sentences it may still hold. */
import { SkillWords } from '../comment-skill-words.ts';
import { CLAIMS } from './claims.ts';
import { context } from './context.ts';
import { setSentenceById } from './course-sets.ts';
import { DATE_PLACEHOLDER, _deadlineOf, deadlineText, withDeadline } from './deadline.ts';
import { _realised, _tooLongFor, _withHighest, ctxFor, fill, sentenceTokens, whoOf } from './fill.ts';
import { _fitsSlots, fits } from './fits.ts';
import { _has } from './lookups.ts';
import { STORY_SLOTS, provenance } from './steps.ts';
import { strengthSkills } from './strengths.ts';
import { topTieSkills } from './top-skills.ts';

/* Where a sentence came from (provenance) as it was filled with the
   values read back from its text (valuesIn): a skill chosen among
   several valid ones (the even skill, one of a tie at the top, the
   highest-marked skill) is put as named when it is still one of them,
   so its sources are the competency it names, not the one the class's
   rotation would choose now. */
export function provenanceAs(s: CbSentence, ctx: CbCtx, values: CbValues | null) {
  const vals = Object.assign({}, values || {});
  const when = (s && s.when) || {};
  Object.keys(when).forEach(function (k) {
    vals['when.' + k] = when[k];
  });
  const pv = provenance(s, ctxFor(s, _asNamed({ values: vals }, ctx)));
  pv.values = Object.assign({}, pv.values, values || {});
  return pv;
}

/* The even skill a sentence named ({evenSkill}) is a choice among the
   student's even skills (evenSkills), not a fact: the context holds the
   one it would choose now, so for the check the context is put as the
   sentence was filled, when the skill named is still one of them. The
   claim (CLAIMS.evenResults) checks the competency behind it. */
function _asNamed(pv: { values?: CbValues }, ctx: CbCtx) {
  // One of a tie at the top (`when.topSkill`, topSkillOf) is a choice in
  // the same way: the context as named while that skill is still in the
  // tie (CLAIMS.strength checks the competency behind it).
  const vals = (pv && pv.values) || {};
  const topNamed = vals['when.topSkill'] || vals.topSkill || '';
  if (topNamed && ctx && ctx._f && topNamed !== ctx._topSkill && !strengthSkills(ctx._f).length) {
    const tx = topTieSkills(ctx._f).find(function (e) {
      return e.key === topNamed;
    });
    if (tx)
      ctx = Object.assign({}, ctx, {
        topSkill: tx.key,
        _topSkill: tx.key,
        _facts: Object.assign({}, ctx._facts, { topSkill: ['comp:' + tx.comp.id] }),
        _compNames: Object.assign({}, ctx._compNames, { topSkill: [tx.comp.name] }),
      });
  }
  const hiNamed = (pv && pv.values && pv.values.highestSkill) || '';
  if (hiNamed && ctx && hiNamed !== ctx.highestSkill) {
    const hx = (ctx._highestSkills || []).find(function (e) {
      return e.skill === hiNamed;
    });
    if (hx) ctx = _withHighest(ctx, hx);
  }
  const named = (pv && pv.values && pv.values.evenSkill) || '';
  if (!named || !ctx || named === ctx.evenSkill) return ctx;
  const x = (ctx._evenSkills || []).find(function (e) {
    return e.skill === named;
  });
  if (!x) return ctx;
  return Object.assign({}, ctx, {
    evenSkill: x.skill,
    _facts: Object.assign({}, ctx._facts, { evenSkill: ['comp:' + x.comp.id] }),
    _compNames: Object.assign({}, ctx._compNames, { evenSkill: [x.comp.name] }),
  });
}

/* The claims that fail for one sentence, 'slots' when a value it was
   filled with is no longer what the facts give or it no longer fits, and
   'length' when the sentence as realised runs past 20 words (the
   realiser's rule; {strengths} already held to one skill by ctxFor). */
export function _failed(s: CbSentence, pv: CbProv, f: CbFacts, ctx: CbCtx) {
  const own = Object.prototype.hasOwnProperty;
  const out = [];
  // A sentence that says "this term" was written from this term's share.
  if ((s.claims || []).indexOf('attendance') >= 0 && /\bthis term\b/i.test(s.text) && f.absentTerm !== undefined) {
    f = Object.assign({}, f, { absent: f.absentTerm, late: f.lateTerm });
    ctx = context(f, ctx._picks!);
  }
  ctx = ctxFor(s, _asNamed(pv, ctx));
  if (_tooLongFor(s, fill(s, ctx))) out.push('length');
  const stale =
    !_fitsSlots(s, ctx, { story: false }) ||
    Object.keys(pv.values || {}).some(function (k) {
      if (/^when\./.test(k) || STORY_SLOTS.indexOf(k) >= 0) return false;
      const now = own.call(ctx, k) && (ctx as Slots<CbCtx>)[k] != null ? String((ctx as Slots<CbCtx>)[k]) : '';
      return now !== pv.values[k];
    });
  if (stale) out.push('slots');
  if (!Array.isArray(s.claims)) return out.concat('claims');
  s.claims.forEach(function (c) {
    if (!CLAIMS[c] || !CLAIMS[c](pv, f, ctx)) out.push(c);
  });
  return out;
}

/* The no-claim sentence that stands in for a failed one: one in the same
   part that claims nothing, fits, and is not in the draft yet, its own
   group first, then bank order. None when the part has no such sentence. */
function _fallback(s: CbSentence, ctx: CbCtx, bank: CbBank, used: Record<string, boolean>) {
  const cands = bank.sentences.filter(function (x) {
    return (
      x.generate !== false &&
      x.part === s.part &&
      Array.isArray(x.claims) &&
      !x.claims.length &&
      !used[x.id] &&
      fits(x, ctx)
    );
  });
  return (
    cands.find(function (x) {
      return x.group === s.group;
    }) ||
    cands[0] ||
    null
  );
}

/* Retired sentences that make a claim (Nov 26: the missing-work and attendance
   frames): found by id and checked like the rest, never offered. */
export function _retiredClaiming(bank: CbBank) {
  return ((bank && bank.retired) || []).filter(function (s) {
    return Array.isArray(s.claims);
  });
}

/* fn() as if the course-set file had not loaded: the cluster wording. */
function _withoutSets<T>(fn: () => T) {
  const saved = globalThis.BANK_SETS;
  globalThis.BANK_SETS = null; // as if shared/bank-sets.js had not loaded
  try {
    return fn();
  } finally {
    globalThis.BANK_SETS = saved;
  }
}

/* Re-check a draft against the facts. Builds the slots afresh from the
   facts and the same picks the draft was made with (context(f, picks)),
   then checks every sentence: each value it was filled with must still be
   what the facts give, and each claim it makes must hold (CLAIMS). A
   sentence that fails is replaced by its part's no-claim sentence, or
   left out when the part has none. Returns the draft's shape { text, ids,
   sentences, provenance } plus `replaced`: [{ sentenceId, failed, by }],
   `by` the stand-in's id or null. opts: { bank }. */
export function verify(d: CbDraftParts, f: CbFacts, picks: CbPicks, opts: CbOpts) {
  opts = opts || {};
  const bank = opts.bank || (globalThis.COMMENT_BANK as CbBank);
  const ctx = context(f, picks);
  const byId: Record<string, CbSentence> = {};
  _retiredClaiming(bank)
    .concat(bank.sentences, ctx._extra || [])
    .forEach(function (s) {
      byId[s.id] = s;
    });
  const used: Record<string, boolean> = {};
  const prov = (d && d.provenance) || [];
  prov.forEach(function (pv) {
    used[pv.sentenceId] = true;
  });
  const sentences: CbRaw[] = [];
  const out: CbProv[] = [];
  const replaced: CbReplaced[] = [];
  const dated = !!_deadlineOf(f);
  prov.forEach(function (pv, i) {
    const said = String((d.sentences[i] && d.sentences[i].text) || '');
    // A sentence that still says [date] (a comment from before Nov 2):
    // the picked date in its place, else the sentence is left out.
    if (said.indexOf(DATE_PLACEHOLDER) >= 0) {
      if (!dated) {
        replaced.push({ sentenceId: pv.sentenceId, failed: ['deadline'], by: null });
        return;
      }
      const x0 = Object.assign({}, d.sentences[i], { text: withDeadline(said, f.grade.ieDeadline) });
      // Its realiser tokens hold the placeholder: the text as written.
      delete x0.toks;
      sentences.push(x0);
      const vals = Object.assign({}, pv.values);
      if (_has(pv, 'ieDeadline')) vals.ieDeadline = deadlineText(f.grade.ieDeadline);
      out.push(Object.assign({}, pv, { values: vals }));
      return;
    }
    // Not checked: a sentence the teacher kept, a class line, and one the bank has since retired (RETIRED). A course-set
    // sentence the student no longer has is read back from the set file, and stands as written before that loads.
    if (!byId[pv.sentenceId] && /^set:/.test(pv.sentenceId)) {
      const ss = setSentenceById(f, pv.sentenceId);
      if (ss) byId[pv.sentenceId] = ss;
    }
    const unread = /^set:/.test(pv.sentenceId) && !byId[pv.sentenceId] && !globalThis.BANK_SETS;
    if (pv.kept || pv.classLine || unread || (!byId[pv.sentenceId] && RETIRED[pv.sentenceId])) {
      sentences.push(d.sentences[i]);
      out.push(pv);
      return;
    }
    const s = byId[pv.sentenceId];
    let failed = s ? _failed(s, pv, f, ctx) : ['unknown'];
    // A sentence written in the cluster wording, before the course sets
    // shipped or loaded (Nov 4), still holds when that wording does: a
    // change of wording is not a change of marks.
    if (failed.length && s && !/^set:/.test(s.id) && globalThis.BANK_SETS) {
      const plain = _withoutSets(function () {
        return _failed(s, pv, f, context(f, picks));
      });
      if (!plain.length) failed = plain;
    }
    // Saved before Dec 24, 2026, it can hold a code where a pronoun belongs, which nobody should read.
    if (s && SkillWords.hasCode(said)) failed = failed.concat('words');
    if (!failed.length) {
      sentences.push(d.sentences[i]);
      out.push(pv);
      return;
    }
    // A deadline sentence with no date picked goes, with no stand-in.
    const stand = s && !(failed.indexOf('deadline') >= 0 && !dated) ? _fallback(s, ctx, bank, used) : null;
    replaced.push({ sentenceId: pv.sentenceId, failed: failed, by: stand ? stand.id : null });
    if (!stand) return;
    used[stand.id] = true;
    const x = {
      id: stand.id,
      part: stand.part,
      text: fill(stand, ctx),
      toks: sentenceTokens(stand, ctx),
      who: whoOf(ctx),
    } as CbRaw;
    if (d.sentences[i] && d.sentences[i].step) x.step = d.sentences[i].step;
    sentences.push(x);
    out.push(provenance(stand, ctx));
  });
  // A stand-in is filled for its place like the rest (the realiser).
  return _realised({ sentences: sentences, provenance: out, replaced: replaced });
}

/* Bank sentences retired since a draft could have used them (Nov 2: the
   Next Step frames that named a bare label or quoted an I Can; Nov 4:
   the Work Habits summary frames and the IE frames that said "work
   habits", replaced by the habits part for families). A saved draft
   keeps one as written rather than having it swapped for a sentence the
   teacher didn't choose. */
const RETIRED: Record<string, boolean> = {};

// Nov 4, the sample voice: the frames that read the same as another once
// their wording was fixed ("this term" → "so far", "is able to" → "can",
// "as his marks show" dropped): gr07 and gr08 (now gv91 and gv92), n1005
// (n1001), n1026 (n1007) and n1027 (n1013).
const RETIRED_SAMPLE_VOICE = ['gr07', 'gr08', 'n1005', 'n1026', 'n1027'];

[
  'g01',
  'g03',
  'g101',
  'g102',
  'g103',
  'g104',
  'g105',
  'g107',
  'g201',
  'g206',
  'g209',
  'g216',
  'g219',
  'g221',
  'g223',
  'hs01',
  'hs02',
  'hs03',
  'hs04',
  'hs05',
  'hs06',
  'hs07',
  'hs08',
  'hs09',
  'hs10',
  'hs12',
  'hs14',
  'hs17',
  'hs18',
  'hs20',
  'hs21',
  'hs23',
  'hs24',
  'hs25',
  'hs26',
  'hs27',
  'hs28',
  'hs29',
  'hs30',
  'hs31',
  'hs32',
  'hs33',
  'hs34',
  'hs35',
  'hs36',
  'hs37',
].forEach(function (id) {
  RETIRED[id] = true;
});

RETIRED_SAMPLE_VOICE.forEach(function (id) {
  RETIRED[id] = true;
});
