/* The six work habits: their names, how a sentence says each, and what the ratings say together. */
import { WORK_HABIT_NAMES } from '../work-habits.ts';

/* The habit scale as stored in term_rating.habits. */
export const SCALE = ['Rarely', 'Sometimes', 'Usually', 'Consistently', 'Not Seen'];

export const CONSISTENTLY = 4;

export const NOT_SEEN = 5;

/* The six habits: the name and hint on the scale, and how a sentence
   says it. `build`, `does` and `do` are the short forms the older
   sentences and the support lines use ("completing work on time",
   "comes to class ready"). `say` is what the habits part of a comment
   says to a family (Colin, Nov 4: families never see the six ratings, so
   the comment names what the student does, from the hint, never the
   habit's label or its rating): `well` at Consistently, `usual` at
   Usually (after "usually" or before "most days"), `some` at Sometimes
   (after "Some days"), and `help` as a habit that would help. A `say`
   form is a template: [one|many] is the verb, agreeing with the student
   before it (the realiser), and {his} the student's pronoun. Other kinds
   of class say Completes Work their own way (habitWords, habitSay). */
export const HABITS: CbHabit[] = [
  {
    key: 'completes',
    name: WORK_HABIT_NAMES.completes,
    hint: 'Hands in assignments, complete and on time',
    desc: 'Hands in assignments complete and on time, and finishes class work.',
    build: 'completing work on time',
    does: 'completes work on time',
    do: 'complete work on time',
    say: {
      well: '[hands|hand] in {his} work on time',
      usual: '[hands|hand] in {his} work on time',
      some: '[hands|hand] in {his} work on time',
      help: 'handing in each task by its due date',
    },
  },
  {
    key: 'ready',
    name: WORK_HABIT_NAMES.ready,
    hint: 'Brings materials, starts tasks, stays on task',
    desc: 'Brings materials, starts without a reminder, and stays on task.',
    build: 'using class time well',
    does: 'comes to class ready',
    do: 'come to class ready',
    say: {
      well: '[comes|come] to class ready to start',
      usual: '[comes|come] to class ready to start',
      some: '[comes|come] to class ready',
      help: 'getting started as soon as class begins',
    },
  },
  {
    key: 'others',
    name: WORK_HABIT_NAMES.others,
    hint: 'Listens, shares the work, helps classmates',
    desc: 'Listens, does a fair share in groups, and helps others who are stuck.',
    build: 'working well with others',
    does: 'works well with others',
    do: 'work well with others',
    say: {
      well: '[listens|listen] to others',
      usual: '[works|work] well with others in a group',
      some: '[joins|join] in group work',
      help: 'doing {his} share in group work',
    },
  },
  {
    key: 'part',
    name: WORK_HABIT_NAMES.part,
    hint: 'Asks questions, adds to discussions',
    desc: 'Asks questions, adds to discussions, and joins in activities.',
    build: 'taking part in class',
    does: 'takes part',
    do: 'take part',
    say: {
      well: '[joins|join] in class discussions',
      usual: '[joins|join] in class discussions',
      some: '[asks|ask] questions in class',
      help: 'sharing {his} ideas in class discussions',
    },
  },
  {
    key: 'feedback',
    name: WORK_HABIT_NAMES.feedback,
    hint: 'Revises work, keeps going, asks for help',
    desc: 'Revises work after feedback, keeps going, and asks for help.',
    build: 'using feedback',
    does: 'uses feedback',
    do: 'use feedback',
    say: {
      well: '[uses|use] feedback to improve {his} work',
      usual: '[uses|use] feedback to improve {his} work',
      some: '[uses|use] feedback to improve {his} work',
      help: 'using feedback to improve {his} work',
    },
  },
  {
    key: 'devices',
    name: WORK_HABIT_NAMES.devices,
    hint: 'Phone away when asked, devices for learning, not a distraction',
    desc: 'Phone away when asked; devices for learning, not distraction.',
    build: 'using devices well',
    does: 'uses devices well',
    do: 'use devices well',
    say: {
      well: '[keeps|keep] {his} phone and devices on {his} work',
      usual: '[keeps|keep] {his} phone and devices on {his} work',
      some: '[keeps|keep] {his} phone and devices on {his} work',
      help: 'keeping {his} phone and devices on {his} work',
    },
  },
];

/* Completes Work in PE is taking part; in Arts it is completing the work,
   never handing it in (no Arts sentence says "handing in complete
   work"). Every habit phrase a sentence uses comes through habitWords. */
const HABIT_FAMILY_WORDS: Record<string, Record<string, Record<string, string>>> = {
  pe: {
    completes: {
      build: 'taking a full part in every activity',
      does: 'takes a full part in every activity',
      do: 'take a full part in every activity',
      well: '[takes|take] a full part in every activity',
      usual: '[takes|take] a full part in every activity',
      some: '[takes|take] a full part in the activity',
      help: 'taking a full part in every activity',
    },
  },
  arts: {
    completes: {
      build: 'completing {his} work',
      does: 'completes {his} work',
      do: 'complete {his} work',
      well: '[completes|complete] {his} work',
      usual: '[completes|complete] {his} work',
      some: '[completes|complete] {his} work',
      help: 'completing {his} work',
    },
  },
};

/* A habit's phrase in one form (build, does, do) for a kind of class, with
   {his} filled from the pronouns p. */
export function habitWords(key: string, form: string, family: string, p: CbPronouns | null | undefined) {
  const h = HABITS.find(function (x) {
    return x.key === key;
  });
  const fam = (HABIT_FAMILY_WORDS[family] || {})[key];
  const t = ((fam && fam[form]) || (h && h[form]) || '') as string;
  return t.replace(/\{his\}/g, (p && p.poss) || 'their');
}

export function habitSay(key: string, form: string, family: string) {
  const h = HABITS.find(function (x) {
    return x.key === key;
  });
  const fam = (HABIT_FAMILY_WORDS[family] || {})[key];
  return (fam && fam[form]) || (h && h.say && h.say[form]) || '';
}

/* The habits a sentence is matched against: the teacher's own ratings,
   Rarely to Consistently (an old Not Seen kept as it was saved). Nothing
   comes from the assignment record any more (Colin, Nov 4: a Completes
   Work slider that fell back to the record's guess when cleared looked
   stuck; blank means blank, and the comment's Not Handed In part already
   says what the record shows). */
export function effectiveHabits(stored: Record<string, number> | null | undefined) {
  const out: Record<string, number> = {};
  HABITS.forEach(function (h) {
    const v = (stored && Number(stored[h.key])) as number;
    if (v >= 1 && v <= NOT_SEEN) out[h.key] = v;
  });
  return out;
}

/* What the habits sentence says (plan PR 7), from the ratings in force
   (effectiveHabits), Not Seen and unrated habits left out (Nov 4: the
   questionnaire no longer offers Not Seen; a blank habit is not seen,
   and an old Not Seen counts as unrated, so nothing needs all six):
   - excellent: every habit rated is Consistently;
   - good: none Sometimes or Rarely, not all Consistently;
   - build: the one or two to build, rated Sometimes or Rarely, lowest
     first, ties in the grid's order (more than two: the two lowest);
   - strong: the habits rated Consistently, in the grid's order;
   - seen: every habit rated Rarely to Consistently.
   With nothing rated, all are empty and there is no habits sentence. */
export function habitSummary(habits: Record<string, number> | undefined) {
  habits = habits || {};
  const key = function (h: CbHabit) {
    return h.key;
  };
  const seen = HABITS.filter(function (h) {
    return habits[h.key] >= 1 && habits[h.key] < NOT_SEEN;
  });
  const weak = seen
    .filter(function (h) {
      return habits[h.key] <= 2;
    })
    .sort(function (a, b) {
      return habits[a.key] - habits[b.key] || HABITS.indexOf(a) - HABITS.indexOf(b);
    });
  const strong = seen.filter(function (h) {
    return habits[h.key] === CONSISTENTLY;
  });
  const excellent = seen.length > 0 && strong.length === seen.length;
  return {
    excellent: excellent,
    good: seen.length > 0 && !weak.length && !excellent,
    build: weak.slice(0, 2).map(key),
    strong: strong.map(key),
    seen: seen.map(key),
  };
}
