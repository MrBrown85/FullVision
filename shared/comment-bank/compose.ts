/* One pass of a draft: a sentence for each part. */
import {
  OLD_HABIT_STEPS,
  SO_FAR,
  _draftExtra,
  _oldHabitDraws,
  _sameHabitWords,
  _standIns,
  _stepFits,
  _topTier,
  _usage,
  specificity,
} from './choose.ts';
import { _tooLongFor, fill, sentenceTokens, whoOf } from './fill.ts';
import { repeatsLast } from './read-back.ts';
import { HABIT_PART_STEPS } from './step-order.ts';
import { DRAFT_STEPS, NO_REPEAT, SAYS, _rng, advises, provenance, seedFor } from './steps.ts';

const SHOW_TWICE = /\bshow(?:s|n|ing)?\b.*\bshow(?:s|n|ing)?\b/i;

/* One pass of the draft over the steps in `seq`. usage: { sentence id:
   classmates } (classUsage()); exclude: { sentence id: true }. */
export function _compose(
  ctx: CbCtx,
  bank: CbBank,
  seq: string[],
  kept: Record<string, CbKept>,
  seed: number,
  usage: Record<string, number> | undefined,
  exclude: Record<string, boolean>,
) {
  _usage.now = usage || {};
  try {
    return _composeNow(ctx, bank, seq, kept, seed, usage, exclude);
  } finally {
    _usage.now = {};
  }
}

function _composeNow(
  ctx: CbCtx,
  bank: CbBank,
  seq: string[],
  kept: Record<string, CbKept>,
  seed: number,
  usage: Record<string, number> | undefined,
  exclude: Record<string, boolean>,
) {
  const rand = _rng(seed);
  const byKey: Record<string, CbStepDef> = {};
  DRAFT_STEPS.forEach(function (s) {
    byKey[s.key] = s;
  });
  const taken: Record<string, boolean> = {};
  const said: Record<string, boolean> = {};
  // The steps that have a sentence, for a line that follows one (`after`).
  const got: Record<string, boolean> = {};
  const out: string[] = [];
  const sentences: CbRaw[] = [];
  const prov: CbProv[] = [];
  // A kept sentence's facts count as said wherever it sits, so no other
  // sentence repeats them.
  Object.keys(kept).forEach(function (k) {
    const s = kept[k].s;
    if (s) taken[s.id] = true;
    ((s && s.needs) || []).forEach(function (n) {
      if (NO_REPEAT[n]) said[NO_REPEAT[n]] = true;
    });
    if (byKey[k].says) said[byKey[k].says] = true;
    if (advises(s)) said.advice = true;
  });
  // The Not Handed In sentence states the work not handed in, and the
  // grade sentence the grade, so no other sentence says either, wherever
  // the teacher's order puts them.
  if (seq.indexOf('notHandedIn') >= 0 && ctx.missingWork) said.notHandedIn = true;
  if (seq.indexOf('grade') >= 0 && ctx._grade) said.grade = true;
  // Whether the Next Step step will give the comment its one next step:
  // it is in the order and a sentence is kept there or fits it. While it
  // will, no other step takes an advising sentence (a Habit Ratings frame
  // at Sometimes or Rarely names a thing to do by design): the habits
  // step takes the summary instead, and the frame stays in Other Wording
  // and Browse Sentences for the teacher to choose (2026-11-01).
  const nextFires =
    seq.indexOf('nextStep') >= 0 &&
    (!!kept.nextStep ||
      bank.sentences.concat(_draftExtra(ctx)).some(function (s) {
        return s.generate !== false && !exclude[s.id] && _stepFits(s, byKey.nextStep, ctx);
      }));
  seq.forEach(function (key, at) {
    const step = byKey[key];
    // A class line: the teacher's text, as typed (plan PR 8).
    if (step.line && !kept[key]) {
      const lt = String((ctx as Slots<CbCtx>)[step.line] || '').trim();
      if (!lt || (step.after && !got[step.after])) return;
      const lid = 'class:' + key;
      const values: Record<string, string> = {};
      values[step.line] = lt;
      // A template line (the Language Goals list) is filled for the
      // student and realised with the others; typed text is as typed.
      const ls = { id: lid, text: lt } as CbSentence;
      const lfilled = step.template ? fill(ls, ctx) : lt;
      out.push(lfilled);
      const lsent = { id: lid, part: step.part, step: key, text: lfilled, classLine: true } as CbRaw;
      if (step.template) {
        lsent.toks = sentenceTokens(ls, ctx);
        lsent.who = whoOf(ctx);
      }
      sentences.push(lsent);
      prov.push({
        sentenceId: lid,
        part: step.part,
        claims: [],
        factKeys: ['class.' + key],
        values: values,
        sources: {},
        classLine: true,
      });
      got[key] = true;
      return;
    }
    if (kept[key]) {
      const kp = kept[key];
      out.push(kp.text);
      sentences.push({ id: kp.id, part: step.part, step: key, text: kp.text, kept: true });
      prov.push({
        sentenceId: kp.id,
        part: step.part,
        claims: [],
        factKeys: [],
        values: {},
        sources: {},
        kept: true,
      });
      got[key] = true;
      return;
    }
    // The habits part's second sentence follows its first; neither it nor
    // the habits that would help follow a sentence of the teacher's own
    // in the first's place (theirs says the habits their way).
    if (key === 'habitsMore' && (!got.habits || said.habitsOwn)) return;
    if (key === 'habitsBuild' && said.habitsOwn) return;
    const cands = bank.sentences.concat(_draftExtra(ctx)).filter(function (s) {
      // Browse only (`generate: false`, the sample voice, Nov 4): the
      // teacher can choose it; Generate never does.
      if (s.generate === false) return false;
      if (taken[s.id] || !_stepFits(s, step, ctx)) return false;
      // Even marks said by the grade sentence are not said again; the
      // frames written to follow it (`afterEven`) need it said.
      if (said.even && s.when && s.when.evenWord) return false;
      if (s.afterEven && !said.even) return false;
      // A fact the draft already states (the growing habits, the goal, the
      // competency that rose) is not said twice.
      if (
        (s.needs || []).some(function (k) {
          return NO_REPEAT[k] && said[NO_REPEAT[k]];
        })
      )
        return false;
      // One next step a comment (advises): an advising sentence is out
      // once one is in, and out of every other step while the Next Step
      // step will give the comment its one (nextFires).
      if (advises(s) && (said.advice || (key !== 'nextStep' && nextFires))) return false;
      // Once the grade sentence leads, no other sentence states the grade;
      // with a Not Handed In sentence, no other states the missing work.
      if (
        (s.claims || []).some(function (c) {
          return c !== step.says && SAYS[c] && said[c];
        })
      )
        return false;
      return true;
    });
    // The random numbers the old habits sentence drew (_oldHabitDraws), so
    // the rest of the comment comes out as it did for the same seed.
    const oldDraws = function (n: number) {
      for (let dn = 0; dn < n; dn++) rand();
    };
    const oldShared = OLD_HABIT_STEPS[key] ? _oldHabitDraws(key, ctx, bank, exclude, said.advice || nextFires) : 0;
    if (!cands.length) return oldDraws(oldShared);
    // Most specific wins: only the top tier is kept.
    let tier = _topTier(cands, ctx).filter(function (s) {
      return !exclude[s.id];
    });
    // The teacher's own sentences (plan PR 10) rank above the shared bank
    // whenever their condition holds: they fit, so they go first. One
    // bound to a part with no case (`general`, Colin Nov 1) is picked
    // only when nothing more specific fits: no personal sentence with a
    // case, and no shared sentence with a `when` it meets.
    const mine = cands.filter(function (s) {
      return s.mine && !exclude[s.id];
    });
    const specific = mine.filter(function (s) {
      return !s.general;
    });
    if (specific.length) tier = _topTier(specific, ctx);
    else if (mine.length && (!tier.length || specificity(tier[0], ctx) === 0)) tier = mine;
    // Every sentence of the top tier is excluded: a sentence that asserts
    // nothing stands in, never a vaguer claim.
    if (!tier.length) tier = _standIns(step, ctx, bank, taken, exclude);
    if (!tier.length) return;
    const last = out.length ? out[out.length - 1].split(/\s+/)[0] : '';
    const sofar = out.join(' ');
    const score = function (s: CbSentence) {
      const t = fill(s, ctx);
      // A quotation already in the draft (the same words twice) is out.
      const quotes = t.match(/“[^”]+”/g) || [];
      const dup = quotes.some(function (q: string) {
        return sofar.indexOf(q) >= 0;
      });
      // "So far" at most once a comment off the IE path (the sample
      // voice, Nov 4: the grade is year to date).
      // On the IE path its Required parts keep their own wording.
      let twice = !(ctx._path === 'ie' && step.ie) && SO_FAR.test(t) && SO_FAR.test(sofar);
      // A frame whose own "show" meets a skill that starts with it ("she
      // has shown that she can show data patterns") reads badly.
      if (SHOW_TWICE.test(t)) twice = true;
      return {
        s: s,
        t: t,
        dup: dup || twice ? 1 : 0,
        // A sentence over 20 words as realised (a quoted title as one),
        // after {strengths} has fallen back to one skill (ctxFor), is
        // not offered (the realiser's length rule, 2026-11-01).
        long: _tooLongFor(s, t) ? 1 : 0,
        // Exhaust before repeat: a sentence no classmate has comes before
        // any a classmate has, the least used next.
        used: (usage as Record<string, number>)[s.id] || 0,
        // At equal use, wording written for this kind of class first, then
        // a sentence that does not start like the one before it.
        general: s.subjects ? 0 : 1,
        repeats: repeatsLast(t, last) || (HABIT_PART_STEPS[key] && _sameHabitWords(s, out)) ? 1 : 0,
        // A habits frame that repeats the habits sentence's own word
        // ("always" twice) goes after every frame that does not, before
        // the opening-word rule (Nov 4: with "Each day" and "reliably"
        // retired, "always" could open both habits sentences).
        sameWords: HABIT_PART_STEPS[key] && _sameHabitWords(s, out) ? 1 : 0,
        // A step that says a fact (the grade, the work not handed in)
        // draws no random number, so the rest of the draft's mix is as it
        // was; its frames are mixed by a hash of the seed and the id
        // instead, so a tie never falls to the bank's order (2026-11-01:
        // the Not Handed In frames m02-m21 were otherwise never picked).
        // The habits part's frames draw no random numbers either (Nov 4),
        // so its two or three sentences leave the rest of the mix as it
        // was; each frame's own number comes from the seed and its id.
        r: step.says
          ? seedFor(seed + ':' + s.id)
          : HABIT_PART_STEPS[key] || key === 'strongHabits'
            ? _rng(seedFor(seed + ':' + s.id))()
            : rand(),
      };
    };
    // A quotation already in the draft is out: now that every title is
    // quoted (the realiser), the same piece is never named twice. So is
    // a sentence over 20 words as realised. When the whole top tier is
    // out this way, the next tier down is tried (Nov 1: the newcomer and
    // even-results frames ran long for some students, and the per-skill
    // frames that fit them were never reached); when every tier is out,
    // a sentence that asserts nothing stands in, as for an excluded tier.
    const fresh = function (x: { dup: number; long: number }) {
      return !x.dup && !x.long;
    };
    if (OLD_HABIT_STEPS[key])
      oldDraws(
        tier.length && tier[0].mine
          ? tier.filter(function (s) {
              return !exclude[s.id];
            }).length
          : oldShared,
      );
    let scored = tier.map(score).filter(fresh);
    let lower = cands.filter(function (s) {
      return !exclude[s.id] && !s.mine && tier.indexOf(s) < 0;
    });
    while (!scored.length && lower.length) {
      const next = _topTier(lower, ctx);
      scored = next.map(score).filter(fresh);
      lower = lower.filter(function (s) {
        return next.indexOf(s) < 0;
      });
    }
    if (!scored.length)
      scored = _standIns(step, ctx, bank, taken, exclude)
        .filter(function (s) {
          return tier.indexOf(s) < 0;
        })
        .map(score)
        .filter(fresh);
    if (!scored.length) return;
    scored.sort(function (a, b) {
      return (
        a.used - b.used || a.general - b.general || a.sameWords - b.sameWords || a.repeats - b.repeats || a.r - b.r
      );
    });
    const pick = scored[0];
    taken[pick.s.id] = true;
    (pick.s.needs || []).forEach(function (k: string) {
      if (NO_REPEAT[k]) said[NO_REPEAT[k]] = true;
    });
    if (step.says) said[step.says] = true;
    if (advises(pick.s)) said.advice = true;
    if (key === 'habits' && pick.s.group !== 'Habits in Class') said.habitsOwn = true;
    out.push(pick.t);
    sentences.push({
      id: pick.s.id,
      part: pick.s.part,
      step: key,
      text: pick.t,
      toks: sentenceTokens(pick.s, ctx),
      who: whoOf(ctx),
    });
    prov.push(provenance(pick.s, ctx));
    got[key] = true;
  });
  // The family sentence belongs to the Next Step sentence: without one
  // (no marks to draw a next step from) it is left out, never a lone
  // line. One the teacher kept stays. (A context built by hand, without
  // facts, runs its steps as given.)
  if (ctx._f && !got.nextStep) {
    for (let h = sentences.length - 1; h >= 0; h--) {
      if (sentences[h].step !== 'home' || sentences[h].kept) continue;
      sentences.splice(h, 1);
      prov.splice(h, 1);
      out.splice(h, 1);
    }
  }
  // Never more than nine sentences (plan: six to nine): the family
  // sentence goes first, then attendance (the plan's optional last part),
  // then the strengths. A sentence the teacher kept and the class's
  // lines stay.
  // The habits part counts as one sentence here (Nov 4: it grew from one
  // sentence to two or three, and the rest of the comment stays as it was).
  DROP_FIRST.forEach(function (key) {
    if (_counted(sentences) <= MAX_SENTENCES) return;
    for (let i = sentences.length - 1; i >= 0 && _counted(sentences) > MAX_SENTENCES; i--) {
      if (sentences[i].step !== key || sentences[i].kept || sentences[i].classLine) continue;
      sentences.splice(i, 1);
      prov.splice(i, 1);
      out.splice(i, 1);
    }
  });
  return {
    text: out.join(' '),
    ids: sentences.map(function (x) {
      return x.id;
    }),
    sentences: sentences,
    provenance: prov,
  };
}

/* Six to nine sentences (plan): a draft is never longer than nine
   (_compose drops the family sentence, then attendance, then the
   strengths); one with fewer than six says only what is true and carries
   `short: true` for the screen to show. Nothing is ever padded. */
const MAX_SENTENCES = 9;

// Nothing is trimmed (Colin, Nov 4: "longer is fine"; 2026-11-02: "don't
// restrict users").
const DROP_FIRST: string[] = [];

/* A draft's sentences as the plan counts them: the habits part's second
   sentence and the habits that would help are part of its one. */
export function _counted(sentences: CbRaw[] | undefined) {
  return (sentences || []).filter(function (x) {
    return x.step !== 'habitsMore' && x.step !== 'habitsBuild';
  }).length;
}
