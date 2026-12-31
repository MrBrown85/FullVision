/* What Generate Comment puts in the box, and its habits sentence drawn again. */
import { _drafted, classUsage } from './class-usage.ts';
import { _compose, _counted } from './compose.ts';
import { _realised } from './fill.ts';
import { _kept, _orderSteps, _sequence, _withClassSteps, _withHabitSteps } from './step-order.ts';
import { ANGLES, _told, _usesFor, angle } from './story.ts';
import { _topTold } from './top-skills.ts';
import { verify } from './verify.ts';

const RETRIES = 8;

const MIN_SENTENCES = 6;

/* A draft from the bank for one student: what the Generate Comment button
   puts in the box. The angle (angle(), from the facts the context was
   built from) sets the steps and their order, the grade sentence first.
   Each step takes, of the sentences that fit, the most specific
   (specificity()); of those, one no classmate has before any a classmate
   has, the least used next (classUsage()), so no sentence repeats in the
   class until that tier is used up; then wording for this kind of class,
   then one that does not start like the sentence before it, then a
   repeatable pick by `seed`. Every draft is verified (verify()) before
   it is returned, so the screen only ever gets text the facts back.

   opts: { seed; comments: classmates' comments this term, [{ sid, text }]
   or plain strings; previous: the text on screen, so each press gives
   another version (the next seeds are tried until the text differs);
   kept: { step key or sentence id: the teacher's text }, kept as written
   in its step; order: step keys or sentence ids in the teacher's order;
   angleUses: { angle id: n } in the class (else this session's drafts in
   the class); exclude: sentence ids never to use (last term's approved
   sentences, from that report's draft_meta: approvedIds()); bank;
   quiet: a draft for a check, not counted in the class's usage }. No
   draft is cut to a length (Colin, 2026-11-02: "i don't care about
   comment maximum length for myedbc - don't restrict users").

   Returns { text, ids, sentences, provenance, replaced, angle, seed,
   short }: each sentence { id, part, step, text, kept? } in
   order, where each came from (provenance()), what verify() replaced, the story told
   (never shown), the seed used, and whether fewer than six sentences
   were true for this student. A context built by hand, without facts, gets
   the steps in DRAFT_STEPS order and no verify. */
export function draft(ctx: CbCtx, opts: CbOpts) {
  opts = opts || {};
  const bank = opts.bank || (globalThis.COMMENT_BANK as CbBank);
  const f = ctx._f || null;
  const cid = (f && f.cid) as string;
  const sid = (f && f.sid) as string;
  // quiet: a draft for a check (staleness()), not counted in the class.
  const tally = cid != null && sid != null && !opts.quiet;
  const story = f
    ? angle(f, ctx._picks!, {
        uses: opts.angleUses || (tally ? _usesFor(cid, sid) : {}),
      })
    : null;
  const kept = _kept(opts.kept as Record<string, string>, bank);
  const seq = _sequence(
    _withClassSteps(
      story ? story.order : _withHabitSteps(ANGLES[ANGLES.length - 1].order),
      !!story && story.id === 'ie',
    ),
    Object.keys(kept),
    _orderSteps(opts.order, bank),
  );
  const previous = String(opts.previous == null ? '' : opts.previous).trim();
  // Another press: the sentences of the comment on screen count as used
  // once more, so each part takes another of its frames where one fits
  // (Colin, Nov 4: a second press should change more than a sentence).
  const usage = classUsage(
    bank,
    (opts.comments || []).concat(previous ? [{ sid: '\u0000previous', text: previous }] : []),
    cid,
    sid,
    (ctx && ctx._extra) || [],
  );
  const exclude: Record<string, boolean> = {};
  (opts.exclude || []).forEach(function (id) {
    exclude[id] = true;
  });
  const base = Number(opts.seed) || 1;
  let d!: CbDraft; // the loop below runs at least once (RETRIES)
  let seed = base;
  for (let k = 0; k < RETRIES; k++) {
    seed = base + k * 7919;
    // Selection, then the realiser (each sentence filled for its place),
    // then verify.
    d = _finished(_compose(ctx, bank, seq, kept, seed, usage, exclude), f, ctx, bank);
    if (!previous || d.text !== previous) break;
  }
  if (story && tally) {
    _told[cid] = _told[cid] || {};
    _told[cid][sid] = story.id;
  }
  // The skill a tied strength named (`when.topSkill`), or the even skill
  // named ({evenSkill}), for classmates' picks (topSkillOf, evenSkills):
  // the least-named skill of their tie or even results comes first.
  if (tally) {
    const top = d.provenance.find(function (pv: CbProv) {
      return !!(pv.values || {})['when.topSkill'];
    });
    let named = (top ? top.values['when.topSkill'] : '') as string;
    if (!named) {
      const ev = d.provenance.find(function (pv: CbProv) {
        return !!(pv.values || {}).evenSkill;
      });
      const evSk =
        ev &&
        (ctx._evenSkills || []).find(function (x) {
          return x.skill === (ev as CbProv).values.evenSkill;
        });
      named = evSk ? evSk.key : '';
    }
    // The highest-marked skill named ({highestSkill}), on the same tally.
    if (!named) {
      const hi = d.provenance.find(function (pv: CbProv) {
        return !!(pv.values || {}).highestSkill;
      });
      const hiSk =
        hi &&
        (ctx._highestSkills || []).find(function (x) {
          return x.skill === (hi as CbProv).values.highestSkill;
        });
      named = hiSk ? hiSk.key : '';
    }
    if (named) {
      _topTold[cid] = _topTold[cid] || {};
      _topTold[cid][String(sid)] = named;
    } else if (_topTold[cid]) delete _topTold[cid][String(sid)];
  }
  // This draft's bank sentences, for classmates' usage (classUsage()).
  if (tally) {
    _drafted[cid] = _drafted[cid] || {};
    _drafted[cid][String(sid)] = d.sentences
      .filter(function (x: CbRaw) {
        return !x.kept && !x.classLine;
      })
      .map(function (x: CbRaw) {
        return { id: x.id, text: x.text };
      });
  }
  d.angle = story ? story.id : null;
  d.seed = seed;
  d.short = _counted(d.sentences) < MIN_SENTENCES;
  return d;
}

/* A composed draft realised and verified. */
function _finished(c: CbDraftParts, f: CbFacts | null, ctx: CbCtx, bank: CbBank) {
  let d = _realised(c);
  if (f) d = verify(d, f, ctx._picks!, { bank: bank });
  else d.replaced = [];
  return d;
}

/* A rating changed on the Work Habits grid: the draft `prev` (as draft()
   or this returned it) with only its habits sentence drawn again from ctx,
   built with the new ratings. Every other sentence stays as it was, in
   its place; a habits sentence the draft had none of goes where the
   story puts it, and one that no longer fits is left out. Returns the
   draft's shape plus habits: { before, after }, the old and new habits
   part (its two or three sentences joined by a space; '' for none); null
   without a draft. opts: { comments,
   exclude, bank } as for draft(), and steps: the steps drawn again
   (the habits sentence's by default; ATTENDANCE_STEPS after the
   Attendance card changes, which draws the attendance sentence again
   the same way). */
const HABIT_STEPS: Record<string, boolean> = {
  habits: true,
  habitsMore: true,
  habitsBuild: true,
  strongHabits: true,
};

export function redrawHabits(ctx: CbCtx, prev: CbDraft | null | undefined, opts: CbOpts) {
  opts = opts || {};
  const steps = opts.steps || HABIT_STEPS;
  const old = (prev && prev.sentences) || [];
  if (!prev || !old.length) return null;
  const kept: Record<string, string> = {};
  const order: string[] = [];
  old.forEach(function (x) {
    if (!x.step) return;
    order.push(x.step);
    if (!steps[x.step]) kept[x.step] = x.text;
  });
  const f = ctx._f || null;
  const told = f && _told[f.cid] ? _told[f.cid][f.sid] : undefined;
  const d = draft(ctx, {
    seed: prev.seed,
    comments: opts.comments,
    exclude: opts.exclude,
    bank: opts.bank,
    kept: kept,
    order: order,
  });
  // Only the redrawn steps' sentences are taken from the new draft (the
  // habits part is two or three of them, together), with how many of
  // the kept sentences come before the first.
  const nu: { s: CbRaw; p: CbProv }[] = [];
  let keptBefore = -1;
  let seenKept = 0;
  d.sentences.forEach(function (x: CbRaw, i: number) {
    if (steps[x.step as string]) {
      if (keptBefore < 0) keptBefore = seenKept;
      nu.push({ s: x, p: d.provenance[i] });
    } else if (x.kept) seenKept++;
  });
  const was = old.filter(function (x) {
    return steps[x.step as string];
  });
  const sentences: CbRaw[] = [];
  const prov: CbProv[] = [];
  let count = 0;
  let placed = false;
  const put = function () {
    if (placed) return;
    placed = true;
    nu.forEach(function (n) {
      sentences.push(n.s);
      prov.push(n.p);
    });
  };
  old.forEach(function (x, i) {
    if (steps[x.step as string]) return put();
    if (nu.length && !was.length && count === keptBefore) put();
    sentences.push(x);
    prov.push((prev.provenance || [])[i]);
    count++;
  });
  put();
  // The story and this student's record stay the draft's own.
  if (f && f.cid != null && f.sid != null) {
    if (told !== undefined) _told[f.cid][f.sid] = told;
    _drafted[f.cid] = _drafted[f.cid] || {};
    _drafted[f.cid][String(f.sid)] = sentences
      .filter(function (x) {
        return !x.kept;
      })
      .map(function (x) {
        return { id: x.id, text: x.text };
      });
  }
  return {
    text: sentences
      .map(function (x) {
        return x.text;
      })
      .join(' '),
    ids: sentences.map(function (x) {
      return x.id;
    }),
    sentences: sentences,
    provenance: prov,
    replaced: d.replaced,
    angle: prev.angle,
    seed: prev.seed,
    habits: {
      before: was
        .map(function (x) {
          return x.text;
        })
        .join(' '),
      after: nu
        .map(function (n) {
          return n.s.text;
        })
        .join(' '),
    },
  };
}
