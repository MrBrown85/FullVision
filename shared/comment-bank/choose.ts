/* Which sentences can fill a part of a draft, most specific first. */
import { CommentRealiser as R } from '../comment-realiser.ts';
import { sentenceTokens, whoOf } from './fill.ts';
import { fits } from './fits.ts';
import { HABITS, NOT_SEEN, habitSummary } from './habits.ts';
import { DRAFT_STEPS, SAYS, STORY_SLOTS, slotsOf } from './steps.ts';

/* How many classmates have each sentence, while a draft is being made (_compose). */
export const _usage: { now: Record<string, number> } = { now: {} };

// The stories whose sentences come first: not split, which most classes
// hold for many students, so its frames mix with the steady ones.
const STORY_LEADS = ['climb', 'hidden', 'newcomer'];

/* How specific a sentence is for this student: the `when` conditions it
   meets (fits() needs every one met), plus one for the sentence that
   carries the teacher's Note for the Report on the best piece, and one
   for each story slot it needs that holds (climb, split, hidden,
   newcomer), so a sentence written for the student's story comes before
   a general one. Each step keeps only the sentences at its top score. */
export function specificity(s: CbSentence, ctx: CbCtx) {
  const needs = s.needs || [];
  let n = Object.keys(s.when || {}).length;
  if (ctx._bestNote && (needs.indexOf('bestPiece') >= 0 || needs.indexOf('bestNote') >= 0)) n++;
  // Progress in levels is as specific as the where-now frames
  // (`when.strengthWord`): the two share the Overall step's tier.
  if (ctx.progressSkill && needs.indexOf('progressSkill') >= 0) n++;
  // What the best piece shows, when the facts give it, comes before the
  // bare best piece (the sample voice, Nov 4). A frame that runs long
  // falls to the next tier.
  if ((ctx.pieceSkill && needs.indexOf('pieceSkill') >= 0) || (ctx.pieceComp && needs.indexOf('pieceComp') >= 0)) n++;
  // The grade with even marks joined, as the sample has it, before the
  // grade alone; the strength after it, in an even competency, before
  // the other routes.
  if (s.group === 'Grade' && ctx.evenResults && needs.indexOf('evenResults') >= 0) n++;
  if (s.afterEven) n++;
  // A course set's own sentence for the strength or the home line comes
  // first (Colin, Nov 4: the student's own competency's wording first),
  // until a classmate has it: then it takes its turn with the others.
  if (s.specific && !(_usage.now[s.id] > 0)) n += s.specific;
  // Two for a story, so a frame written for the student's story comes
  // before one written for the strongest skill (`when.strongSkill`, bank
  // n6xx-n7xx), which comes before a general one.
  STORY_LEADS.forEach(function (k) {
    if (needs.indexOf(k) >= 0 && (ctx as Slots<CbCtx>)[k]) n += 2;
  });
  // A Habit Ratings frame is matched on the same ratings as the summary
  // sentence, so its habit condition makes it no more specific: the two
  // share a tier and rotate, least used first (habitCellFits).
  if (s.habit && s.part === 'habits') n--;
  // A grade frame written for one proficiency word (`when.standing`,
  // bank gr39-gr78) is no more specific than one for any word: the two
  // rotate together, so a Proficiency class is not all one frame family.
  if (s.group === 'Grade' && s.when && s.when.standing) n--;
  return n;
}

/* Whether a sentence can fill a step for this student, before the rest of
   the draft is known: its part and group, it fits, it names the step's
   preferred slot when that has a value, and no slot the step rules out. */
export function _stepFits(s: CbSentence, step: CbStepDef, ctx: CbCtx) {
  if (s.part !== step.part || !fits(s, ctx)) return false;
  if (step.groups && step.groups.indexOf(s.group) < 0) return false;
  // A fact the draft states once (SAYS): the grade sentence says the
  // grade, the Not Handed In sentence the missing work, so a sentence
  // of another step that claims either cannot fill its step (_compose
  // leaves it out); the pool a step draws from (stepPool, bankStrength)
  // says the same.
  const says: Record<string, boolean> = {};
  if (ctx._grade) says.grade = true;
  if (ctx.missingWork && ctx._path !== 'ie') says.notHandedIn = true;
  if (
    (s.claims || []).some(function (c) {
      return c !== step.says && SAYS[c] && says[c];
    })
  )
    return false;
  // A Habit Ratings frame (one habit at one rating) is never drafted: the
  // habits part says the student's habits together (habitPlan, Nov 4).
  // Other Wording and Browse Sentences still offer it.
  if (step.key === 'habits' && s.habit && !s.mine) return false;
  // The first preferred slot the context has: a sentence must use it.
  const pref = ([] as string[]).concat(step.prefer || []).find(function (k) {
    return !!(ctx as Slots<CbCtx>)[k];
  });
  // A step whose preference is soft (`preferSoft`) still takes the
  // teacher's own sentences and the ones bound to the term's story.
  const soft =
    step.preferSoft &&
    (s.mine ||
      // A course set's own sentence (Nov 4) stays in too.
      /^set:/.test(s.id) ||
      (s.needs || []).some(function (k) {
        return STORY_SLOTS.indexOf(k) >= 0 || k === 'progressSkill';
      }));
  if (pref && !soft && (s.needs || []).indexOf(pref) < 0) return false;
  if (
    step.never &&
    slotsOf(s).some(function (k) {
      return (step.never as string[]).indexOf(k) >= 0;
    })
  )
    return false;
  return true;
}

/* Of some sentences, the ones at the top specificity. */
export function _topTier(list: CbSentence[], ctx: CbCtx) {
  if (!list.length) return [];
  const top = Math.max.apply(
    null,
    list.map(function (s) {
      return specificity(s, ctx);
    }),
  );
  return list.filter(function (s) {
    return specificity(s, ctx) === top;
  });
}

/* The sentences that stand in when a step's top tier is all excluded:
   ones in the step's part that assert nothing (claims []), fit, and are
   not in the draft or excluded, from the step's own groups when it has
   any there. */
export function _standIns(
  step: CbStepDef,
  ctx: CbCtx,
  bank: CbBank,
  taken: Record<string, boolean>,
  exclude: Record<string, boolean>,
) {
  const ok = bank.sentences.filter(function (s) {
    return (
      s.generate !== false &&
      s.part === step.part &&
      Array.isArray(s.claims) &&
      !s.claims.length &&
      !taken[s.id] &&
      !exclude[s.id] &&
      fits(s, ctx)
    );
  });
  const own = ok.filter(function (s) {
    return step.groups && step.groups.indexOf(s.group) >= 0;
  });
  return own.length ? own : ok;
}

/* Whether a habits frame repeats a word of the habits sentence before it
   ("most days" twice, "always" twice): such a frame comes after the
   others at equal use. */
const HABIT_FRAME_WORDS = /\b(usually|most days|often|always|each day|this term|some days|also)\b/gi;

export function _sameHabitWords(s: CbSentence, out: string[]) {
  const prev = String((out && out[out.length - 1]) || '').toLowerCase();
  const mine = String(s.text).toLowerCase().match(HABIT_FRAME_WORDS) || [];
  return mine.some(function (w) {
    return w !== 'also' && prev.indexOf(w) >= 0;
  });
}

/* The old habits sentence's draws (Nov 4). Before the habits part for
   families, the habits step (and the IE comment's strong habits) drew
   one random number for each frame of its tier; the steps after it
   draw from the same stream. So that the rest of a comment comes out as
   it did for the same seed, the habits steps draw as many: the old
   Work Habits frames that would have fitted (by the old summary, which
   needed all six rated), the one weak habit's Habit Ratings frames when
   the step could take them, and on the IE path hs11 and hs13-hs15, or
   hs12 when all were Consistently. The new frames are then picked by
   their own number (seed and id), drawing nothing. */
export const OLD_HABIT_STEPS: Record<string, boolean> = { habits: true, strongHabits: true };

const OLD_HABIT_FRAMES = {
  excellent: ['hs01', 'hs02'],
  excellentAll: ['hs17', 'hs18', 'hs20', 'hs21'],
  good: ['hs03', 'hs04'],
  goodAll: ['hs23', 'hs24', 'hs25', 'hs26', 'hs27'],
  one: ['hs05', 'hs06', 'hs07', 'hs28', 'hs29', 'hs30', 'hs31', 'hs32', 'hs33'],
  two: ['hs08', 'hs09', 'hs10', 'hs34', 'hs35', 'hs36', 'hs37'],
  strong: ['hs11', 'hs13', 'hs14', 'hs15'],
  strongAll: ['hs12'],
};

export function _oldHabitDraws(
  key: string,
  ctx: CbCtx,
  bank: CbBank,
  exclude: Record<string, boolean>,
  advising: boolean,
) {
  const h = ctx._habits || {};
  const sum = habitSummary(h);
  const allRated = HABITS.every(function (x) {
    return h[x.key] >= 1 && h[x.key] <= NOT_SEEN;
  });
  const excellent = allRated && sum.excellent;
  const good = allRated && sum.good;
  const allSeen = sum.seen.length === HABITS.length;
  let ids: string[] = [];
  if (key === 'strongHabits') {
    if (excellent) ids = OLD_HABIT_FRAMES.strongAll;
    else if (sum.strong.length) ids = OLD_HABIT_FRAMES.strong;
  } else if (excellent) ids = OLD_HABIT_FRAMES.excellent.concat(allSeen ? OLD_HABIT_FRAMES.excellentAll : []);
  else if (good) ids = OLD_HABIT_FRAMES.good.concat(allSeen ? OLD_HABIT_FRAMES.goodAll : []);
  else if (sum.build.length === 1) ids = OLD_HABIT_FRAMES.one;
  else if (sum.build.length === 2) ids = OLD_HABIT_FRAMES.two;
  let n = ids.filter(function (id) {
    return !exclude[id];
  }).length;
  if (key === 'habits' && sum.build.length === 1 && !advising) {
    n += bank.sentences.filter(function (s) {
      return !s.mine && s.habit === sum.build[0] && !exclude[s.id] && fits(s, ctx);
    }).length;
  }
  return n;
}

// "So far this year" is its own phrase, not the comment's one "so far", or the
// grade sentence's would keep attendance out of nearly every draft (Nov 26).
export const SO_FAR = /\bso far\b(?! this year)/i;

/* The course-set sentences Generate may draft for this student. */
export function _draftExtra(ctx: CbCtx) {
  return ((ctx && ctx._extra) || []).filter(function (s) {
    return !s.browse;
  });
}

/* The Required parts of the comment on the IE or goals path, in the
   comment's order, each filled for the student: { key, label, id, text }
   (plan PR 3). IE: Grade, Problem, Plan, Deadline and Meeting. Goals:
   the Statement that replaces the grade sentence. [] otherwise. A part
   with no sentence that fits has id null and text ''. */
const REQUIRED_PARTS = {
  ie: [
    ['grade', 'Grade'],
    ['ieProblem', 'Problem'],
    ['iePlan', 'Plan'],
    ['ieDeadline', 'Deadline'],
    ['ieMeeting', 'Meeting'],
  ],
  goals: [['grade', 'Statement']],
};

export function requiredParts(ctx: CbCtx, bank?: CbBank) {
  bank = bank || (globalThis.COMMENT_BANK as CbBank);
  const path = ctx && ctx._path;
  const list = path === 'ie' ? REQUIRED_PARTS.ie : path ? REQUIRED_PARTS.goals : [];
  const parts = list.map(function (p) {
    const step = DRAFT_STEPS.find(function (x) {
      return x.key === p[0];
    }) as { part: string; groups: string[] };
    const s = bank.sentences.find(function (x) {
      return x.part === step.part && step.groups.indexOf(x.group) >= 0 && fits(x, ctx);
    });
    return {
      key: p[0],
      label: p[1],
      id: s ? s.id : null,
      text: '',
      toks: s ? sentenceTokens(s, ctx) : null,
      who: whoOf(ctx),
    };
  });
  // Filled in the comment's order, as the draft fills them (realise()).
  return R.realise(parts).sentences.map(function (x: { key: string; label: string; id: string | null; text: string }) {
    return { key: x.key, label: x.label, id: x.id, text: x.id ? x.text : '' };
  });
}

/* The sentences a step of the student's draft picks from: those that can
   fill it (_stepFits), at the top specificity, before the rest of the
   draft is chosen. */
export function stepPool(step: string | CbStepDef, ctx: CbCtx, bank?: CbBank) {
  const def =
    typeof step === 'string'
      ? DRAFT_STEPS.find(function (x) {
          return x.key === step;
        })
      : step;
  if (!def || !def.groups) return [];
  return _topTier(
    (bank || (globalThis.COMMENT_BANK as CbBank)).sentences.filter(function (s) {
      // A frame that follows the grade's even marks (`afterEven`) fits
      // only inside a draft that has them.
      return s.generate !== false && !s.afterEven && _stepFits(s, def as CbStepDef, ctx);
    }),
    ctx,
  );
}
