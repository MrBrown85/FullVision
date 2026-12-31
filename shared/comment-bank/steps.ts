/* The parts of a draft in order, the facts each says once, and where a sentence came from. */
import { ctxFor } from './fill.ts';

/* A small repeatable random: the same seed gives the same draft. */
export function _rng(seed: number) {
  let x = (Number(seed) || 1) >>> 0;
  return function () {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFor(text: string | null | undefined) {
  let h = 2166136261;
  String(text || '')
    .split('')
    .forEach(function (ch) {
      h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    });
  return h || 1;
}

/* The draft's steps, in the order every comment off the IE path takes
   (the sample voice, Nov 4): the grade sentence (gradeOf; none for F or
   no marks), how much evidence there is, growth or even marks, the best
   piece and what it shows, the strength on its own when the best piece
   shows none, the habits (two or three sentences for families, then
   attendance when entered, then the work not handed in and the late-work
   line), the next step with the support line and one thing the family
   can do, and the closing sentence. Each step takes at most one sentence
   (the habits part is three steps: habits, habitsMore, habitsBuild). A
   step that `says` a fact (the grade) keeps every later sentence claiming
   it out. The IE comment runs its own steps (ANGLES). */
export const DRAFT_STEPS: CbStepDef[] = [
  { key: 'grade', part: 'now', groups: ['Grade'], says: 'grade' },
  // The sample voice (Colin, Nov 4): every comment has the same parts in
  // the same order, as the six approved samples do. After the grade, a
  // sentence that the picture rests on one or two pieces per skill
  // (spreadOf), growth in levels or even marks (Growth, Even Marks), the
  // best piece owning its title with what it shows, and the strength on
  // its own only when the best piece shows none (Overall).
  { key: 'spread', part: 'now', groups: ['How Much Evidence'] },
  { key: 'growth', part: 'now', groups: ['Growth', 'Even Marks'] },
  { key: 'example', part: 'now', groups: ['Examples From Work'] },
  // The strength, always (Colin, Nov 4: every part, every comment): the
  // first strength at its level now, else the frames for the strongest,
  // a tie, even marks or the highest-marked skill; else the highest
  // competency on its own, another skill at Proficient or above, and the
  // course's highest mark last (specificity).
  { key: 'overall', part: 'now', groups: ['Overall'], prefer: 'strengthNow', preferSoft: true },
  // The habits part for families (habitPlan, Nov 4): what the student
  // does, a second sentence for more of it, and the habits that would
  // help. Generate drafts only the Habits in Class frames here (and the
  // teacher's own); Work Habits and Habit Ratings stay this step's for
  // the teacher's own sentences and Browse Sentences.
  { key: 'habits', part: 'habits', groups: ['Habits in Class', 'Work Habits', 'Habit Ratings'] },
  { key: 'habitsMore', part: 'habits', groups: ['More Habits in Class'] },
  { key: 'habitsBuild', part: 'habits', groups: ['Habits That Would Help'] },
  { key: 'attendance', part: 'habits', groups: ['Attendance'] },
  // The work labelled Missing, then the class's late-work line after it
  // (plan PR 8): only for a student with work not handed in.
  { key: 'notHandedIn', part: 'habits', groups: ['Not Handed In'], says: 'notHandedIn' },
  { key: 'lateWork', part: 'habits', line: 'lateLine', after: 'notHandedIn' },
  // The Language Goals line (plan PR 3b): a template the teacher picked,
  // filled for the student; empty off the language-goals path. Before the
  // Next Step sentence, never between it and its family line (#632).
  { key: 'languageGoals', part: 'go', line: 'languageGoalLine', template: true },
  // The bank's step at the student's level first, then the table's skill,
  // then a tentative step from thin evidence (tentSkillOf); with none, a
  // generic step that claims nothing. Never a sentence that names a bare
  // competency label (`never`).
  {
    key: 'nextStep',
    part: 'go',
    groups: ['Next Step'],
    prefer: ['levelStep', 'nextSkill', 'tentStep'],
    never: ['focus', 'focusLow', 'growthAreas', 'rise', 'fall'],
  },
  // The teacher's support line for this student, one thing the family can
  // do at home, and the class's closing sentence (plan PR 8). Teacher
  // lines (`line`) are used exactly as typed and are left out when empty.
  { key: 'support', part: 'how', line: 'supportLine' },
  { key: 'home', part: 'how', groups: ['For the Family'] },
  { key: 'closer', part: 'how', line: 'closingLine' },
  // The IE path's Required parts (plan PR 3): only the IE story runs them.
  { key: 'ieProblem', part: 'now', groups: ['IE Problem'], ie: true },
  // The IE comment names the habits that are strong (the IE mockup).
  { key: 'strongHabits', part: 'habits', groups: ['Strong Habits'], ie: true },
  { key: 'iePlan', part: 'go', groups: ['IE Plan'], ie: true },
  { key: 'ieDeadline', part: 'go', groups: ['IE Deadline'], ie: true },
  { key: 'ieMeeting', part: 'how', groups: ['IE Meeting'], ie: true },
];

/* The facts a step `says` once: no later sentence claims them again. */
export const SAYS: Record<string, boolean> = { grade: true, notHandedIn: true };

/* Facts a draft states once, by topic. */
export const NO_REPEAT: Record<string, string> = {
  nextStep: 'nextStep',
  evenResults: 'even',
  progressSkill: 'progress',
};

/* A sentence that gives the student a next step: a Next Step sentence
   (the group the Next Step step draws from) or one flagged `advises:
   true`, which every sentence whose text says "next step" or "to do
   next" must carry (the lint test fails an undeclared one:
   CommentLint.advisesText). A For the Family sentence bound to the next
   step's skill (when.nextSkill) does not advise. A comment holds one
   such sentence, the Next Step step's (2026-11-01, the review of #603:
   a Habit Ratings frame was printed right before the Next Step sentence
   as a second next step). */
export function advises(s: CbSentence | null | undefined) {
  return !!s && (s.advises === true || s.group === 'Next Step');
}

/* The data slots a sentence names, in its own order: every {slot} but the
   pronouns, then any it needs without printing ("even"). */
export const PRONOUN_SLOTS: Record<string, number> = { He: 1, he: 1, him: 1, His: 1, his: 1, himself: 1 };

export function slotsOf(s: CbSentence) {
  const out: string[] = [];
  String(s.text).replace(/\{(\w+)\}/g, function (m, k) {
    if (!PRONOUN_SLOTS[k] && out.indexOf(k) < 0) out.push(k);
    return m;
  });
  (s.needs || []).forEach(function (k) {
    if (out.indexOf(k) < 0) out.push(k);
  });
  return out;
}

/* Where one sentence of a draft came from: its claims (from the bank), the
   facts behind it (factKeys, see context's _facts), and the values it was
   filled with ('when.<key>' for a `when` it matched). `sources` keeps the
   fact keys per slot, for verify(). */
const CLAIM_FACTS: Record<string, string> = { lateWork: 'record.late', notHandedIn: 'notHandedIn' };

export function provenance(s: CbSentence, ctx: CbCtx) {
  const own = Object.prototype.hasOwnProperty;
  // The values as the sentence was filled: one skill in {strengths} when
  // two would run past 20 words (ctxFor).
  ctx = ctxFor(s, ctx);
  const values: CbValues = {};
  const sources: Record<string, string[]> = {};
  const factKeys: string[] = [];
  const add = function (k: string) {
    if (factKeys.indexOf(k) < 0) factKeys.push(k);
  };
  slotsOf(s).forEach(function (k) {
    values[k] = own.call(ctx, k) && (ctx as Slots<CbCtx>)[k] != null ? String((ctx as Slots<CbCtx>)[k]) : '';
    const fk = ctx._facts && own.call(ctx._facts, k) ? ctx._facts[k] : k === 'name' || k === 'course' ? [] : [k];
    sources[k] = fk.slice();
    fk.forEach(add);
  });
  const when = s.when || {};
  Object.keys(when).forEach(function (k) {
    values['when.' + k] = when[k];
    // A frame for one skill rests on the next step's competency, or on
    // the strongest one; an even-results frame on the even competencies
    // and the overall proficiency.
    if (k === 'nextSkill') return ((ctx._facts && ctx._facts.nextSkill) || []).forEach(add);
    if (k === 'strongSkill') return ((ctx._facts && ctx._facts.strongSkill) || []).forEach(add);
    if (k === 'strengthWord') return ((ctx._facts && ctx._facts.strengthNow) || []).forEach(add);
    if (k === 'topSkill') return ((ctx._facts && ctx._facts.topSkill) || []).forEach(add);
    if (k === 'evenWord') return ((ctx._facts && ctx._facts.evenWord) || []).forEach(add);
    if (k === 'highestSkill' || k === 'highestWord')
      return ((ctx._facts && ctx._facts.highestSkill) || []).forEach(add);
    add(
      k === 'picture'
        ? 'picture'
        : k === 'standing'
          ? 'overall'
          : k === 'grade' || k === 'ieProblem' || k === 'path'
            ? 'grade'
            : 'habit:' + k,
    );
  });
  (s.claims || []).forEach(function (c) {
    if (CLAIM_FACTS[c]) add(CLAIM_FACTS[c]);
  });
  return {
    sentenceId: s.id,
    part: s.part,
    claims: (s.claims || []).slice(),
    factKeys: factKeys,
    values: values,
    sources: sources,
  };
}

/* The step a bank sentence belongs to: its part and group, first step in
   DRAFT_STEPS order. */
export function stepOf(s: CbSentence | null | undefined) {
  const st = DRAFT_STEPS.find(function (x) {
    return !!s && !x.line && x.part === s.part && (x.groups as string[]).indexOf(s.group) >= 0;
  });
  return st ? st.key : null;
}

/* The stories a sentence can need, by slot. */
export const STORY_SLOTS = ['climb', 'split', 'hidden', 'newcomer'];
