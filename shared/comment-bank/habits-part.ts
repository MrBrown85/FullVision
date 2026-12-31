/* The habits part of a comment: which habits it names, and how. */
import { CommentBankHabits } from '../comment-bank-habits.ts';
import { CommentRealiser as R } from '../comment-realiser.ts';
import { CONSISTENTLY, HABITS, NOT_SEEN, habitSay, habitSummary } from './habits.ts';

/* The IE comment's habits sentence: the habits rated Consistently that
   habitPlan names (`ie`: at most three, the grid's order) as one
   sentence in the family wording, "He hands in his work on time, comes
   to class ready to start, and joins in class discussions." They/them
   when no pronouns are on file. '' with none. As tokens for the
   realiser (strengthsTokens), the verbs agreeing with whoever starts it. */
export function strengthsTokens(f: CbFacts, ks: string[] | null) {
  if (!ks || !ks.length) return null;
  return ([{ ref: 'subj' }, ' '] as CbTok[]).concat(habitListTokens(ks, 'well', f.family || ''), ['.']);
}

export function strengthsSentence(f: CbFacts, ks: string[] | null) {
  const toks = strengthsTokens(f, ks);
  return toks ? R.render(toks, _whoOfFacts(f), { named: true }) : '';
}

/* The same strong habits as a verb phrase after the student, for the
   Strong Habits frames (bank hs13, hs15): "This term, {he}
   {strongHabits}." The tokens hold both verb forms, agreeing with the
   mention before them; the string is the form for this student's
   pronouns. */
export function strongHabitsTokens(f: CbFacts, ks: string[] | null) {
  const toks = strengthsTokens(f, ks);
  return toks ? toks.slice(2, -1) : null;
}

export function strongHabitsPhrase(f: CbFacts, ks: string[] | null) {
  return _habitListText(strongHabitsTokens(f, ks), f);
}

/* Families never see the questionnaire's six ratings, so the habits
   part says what the student does, in the words of each habit's hint
   (HABITS `say`), never a habit's label, "six", a verdict on the
   habits or a rating word. Two or three sentences in its place:
   - what the student does at Consistently, then a second sentence for
     what they do at Usually ("usually", "most days"); one level alone
     with four or more habits says them in two sentences, getting the
     work done (Completes Work, Comes Ready, Uses Devices) then the rest
     (working with others, taking part, using feedback);
   - when nothing is rated Usually or Consistently, what they do at
     Sometimes ("Some days …", at most two);
   - when a habit is rated Sometimes or Rarely, one sentence naming the
     one or two that would help most (habitSummary's build: the two
     lowest), in the grid's order; the strengths are then one sentence,
     the highest level the student has.
   A strength sentence names at most three habits, in the grid's order,
   and no more words than the list words, so every frame stays within
   20 words; a habit that would run past it is left out (Uses Devices,
   the longest and last, goes first). Not every habit is named: the
   sentences read as sentences, never a list of six. */
const HABIT_IE_WORDS = 16;

const HABIT_GETS_WORK_DONE: Record<string, boolean> = { completes: true, ready: true, devices: true };

// The slots the habits part fills, the rating each names a habit at, and
// its step: the first sentence (habits), the second (habitsMore) and the
// habits that would help (habitsBuild).
export const HABIT_SLOTS: Record<string, { at: number[]; form: string }> = {
  habitsStrong: { at: [CONSISTENTLY], form: 'well' },
  habitsUsually: { at: [3], form: 'usual' },
  habitsSteady: { at: [3], form: 'usual' },
  habitsSomeDays: { at: [2], form: 'some' },
  habitsStrongMore: { at: [CONSISTENTLY], form: 'well' },
  habitsUsuallyMore: { at: [3], form: 'usual' },
  habitHelpOne: { at: [1, 2], form: 'help' },
  habitsHelpTwo: { at: [1, 2], form: 'help' },
};

function _plainWords(t: string) {
  return R.wordCount(
    String(t)
      .replace(/\{\w+\}/g, 'X')
      .replace(/\[([^|\]]*)\|[^\]]*\]/g, '$1'),
  );
}

/* Of some habit keys (the grid's order), the ones a sentence names: at
   most `most`, within `words` words as a list ("A and B", "A, B, and C"). */
function _habitsThatFit(keys: string[], form: string, family: string, most: number, words: number) {
  const out: string[] = [];
  let n = 0;
  keys.forEach(function (k) {
    if (out.length >= most) return;
    const w = _plainWords(habitSay(k, form, family));
    const total = n + w + (out.length >= 1 ? 1 : 0);
    if (total > words) return;
    out.push(k);
    n += w;
  });
  return out;
}

/* The Work Habits switches' choice of habits (shared/comment-bank-habits.ts). */
export const HC = CommentBankHabits.make({
  habits: HABITS,
  slots: HABIT_SLOTS,
  fit: _habitsThatFit,
  tokens: habitListTokens,
  text: _habitListText,
});

/* What the habits part says, from the ratings in force (effectiveHabits)
   and the kind of class: { lead, more, help, ie }. lead and more are {
   slot, keys } or null; help is the habits that would help (keys, the
   grid's order); ie is the habits the IE comment names as strong.
   rated: the teacher's own ratings (effectiveHabits); with none rated
   there is no strength sentence (only the habit that would help). */
export function habitPlan(
  habits: Record<string, number> | undefined,
  family: string,
  rated: Record<string, number>,
  choice?: unknown,
) {
  habits = habits || {};
  const any =
    rated === undefined ||
    HABITS.some(function (h) {
      return rated[h.key] >= 1 && rated[h.key] < NOT_SEEN;
    });
  family = family || '';
  const sum = habitSummary(habits);
  const at = function (l: number) {
    return HABITS.filter(function (h) {
      return habits[h.key] === l;
    }).map(function (h) {
      return h.key;
    });
  };
  const l4 = at(CONSISTENTLY);
  const l3 = at(3);
  const help = HABITS.map(function (h) {
    return h.key;
  }).filter(function (k) {
    return sum.build.indexOf(k) >= 0;
  });
  const put = function (slot: string, keys: string[]) {
    const most = slot === 'habitsSomeDays' ? HC.SOME_MOST : 3;
    const ks = _habitsThatFit(keys, HABIT_SLOTS[slot].form, family, most, HC.LIST_WORDS);
    return ks.length ? { slot: slot, keys: ks } : null;
  };
  let lead: { slot: string; keys: string[] } | null = null;
  let more: { slot: string; keys: string[] } | null = null;
  if (!any) {
    // Nothing the teacher rated: no strength sentence.
  } else if (help.length) {
    if (l4.length) lead = put('habitsStrong', l4);
    else if (l3.length) lead = put('habitsSteady', l3);
    else {
      const some = at(2).filter(function (k) {
        return help.indexOf(k) < 0;
      });
      if (some.length) lead = put('habitsSomeDays', some);
    }
  } else if (l4.length && l3.length) {
    lead = put('habitsStrong', l4);
    more = put('habitsUsuallyMore', l3);
  } else if (l4.length || l3.length) {
    const one = l4.length ? l4 : l3;
    const first = l4.length ? 'habitsStrong' : 'habitsUsually';
    const second = l4.length ? 'habitsStrongMore' : 'habitsUsuallyMore';
    const done = one.filter(function (k) {
      return HABIT_GETS_WORK_DONE[k];
    });
    const rest = one.filter(function (k) {
      return !HABIT_GETS_WORK_DONE[k];
    });
    if (one.length >= 4 && done.length && rest.length) {
      lead = put(first, done);
      more = put(second, rest);
    } else lead = put(first, one);
  }
  const plan = {
    lead: lead,
    more: more,
    help: help.length <= 2 ? help : help.slice(0, 2),
    ie: _habitsThatFit(l4, 'well', family, 3, HABIT_IE_WORDS),
  };
  return HC.chosenPlan(plan, habits, family, choice);
}

/* The plan's part that fills a slot: { slot, keys } or null. */
export function _planPart(plan: CbHabitPlan, slot: string) {
  if (plan.lead && plan.lead.slot === slot) return plan.lead;
  if (plan.more && plan.more.slot === slot) return plan.more;
  if (slot === 'habitHelpOne' && plan.help.length === 1) return { slot: slot, keys: plan.help };
  if (slot === 'habitsHelpTwo' && plan.help.length === 2) return { slot: slot, keys: plan.help };
  return HC.partOf(plan, slot);
}

/* Habits in one `say` form as the realiser's tokens, a list in the
   approved wording: "A and B", "A, B, and C"; the habits that would help
   "A, and B" (Colin, Nov 4). */
export function habitListTokens(keys: string[], form: string, family: string) {
  const out: CbTok[] = [];
  (keys || []).forEach(function (k, i) {
    if (i) out.push(i < keys.length - 1 ? ', ' : keys.length > 2 || form === 'help' ? ', and ' : ' and ');
    out.push.apply(out, R.tokens(habitSay(k, form, family)));
  });
  return out;
}

/* The same as text for this student: the verbs agree with their
   pronouns (they/them with none on file), as the realiser puts it after
   the student as subject. */
export function _habitListText(toks: CbTok[] | null, f: CbFacts) {
  if (!toks || !toks.length) return '';
  return R.render(([{ ref: 'subj' }, ' '] as CbTok[]).concat(toks), _whoOfFacts(f), {
    named: true,
  }).replace(/^\S+\s+/, '');
}

/* Who a comment is about, for the realiser: { name, p, onFile }. */
export function _whoOfFacts(f: CbFacts) {
  return { name: f.name, p: f.pronouns, onFile: !!f.pronounsOnFile };
}
