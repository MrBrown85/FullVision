/* The slots of every bank sentence, filled in for one student. */
import { isProficient } from '../../layer/grades/scale.ts';
import { bestPieceTokens, reportNoteText } from './best-piece-sentence.ts';
import { competencyNames, factsBehind } from './context-facts.ts';
import { readingsOf } from './context-readings.ts';
import type { Readings } from './context-readings.ts';
import { gradeSlotsOf, habitSlots, nextStepSlots, recordSlots, skillSlots, workSlots } from './context-slots.ts';
import { _setLevel, setSentencesFor } from './course-sets.ts';
import { _whoOfFacts, strengthsTokens, strongHabitsTokens } from './habits-part.ts';
import { effectiveHabits } from './habits.ts';
import { ieProblemOf, reportPath } from './report-path.ts';
import { setEntry } from './skills.ts';
import { word } from './words.ts';

type SetSlots = { slots: Record<string, string>; facts: Record<string, string[]> };
/* The course-set sentences' slots, and the competency behind each. */
function _setSlotsOf(f: CbFacts): SetSlots {
  const factsOf: Record<string, string[]> = {};
  const setSlots: Record<string, string> = {};
  (f.comps || []).forEach(function (c) {
    const e = c.bankId ? setEntry(c.bankId) : null;
    if (!e) return;
    const k = 'comp:' + c.id;
    if (isProficient(c.level)) {
      setSlots['sets_' + c.id] = e.key;
      factsOf['sets_' + c.id] = [k];
    }
    if (_setLevel(c)) {
      setSlots['setn_' + c.id] = e.key + '|' + _setLevel(c);
      factsOf['setn_' + c.id] = [k];
    }
    if (e.home && !e.sensitive) {
      setSlots['seth_' + c.id] = e.key;
      factsOf['seth_' + c.id] = [k];
    }
  });
  return { slots: setSlots, facts: factsOf };
}

/* What the context keeps beside its slots, for the rules that choose a sentence. */
function _besideSlots(r: Readings) {
  const { f, picks, p, habits, options, focus, next, tent, strongSkills, nowSk, topSk, evenNow, evenSk, hiSk, gr } = r;
  return {
    // The facts and picks this context was built from, so draft() can
    // pick the story (angle) and verify the draft before returning it.
    _f: f,
    _picks: picks,
    _p: p,
    _habits: habits,
    // The teacher's own ratings.
    _rated: effectiveHabits(picks.habits || f.habits),
    _standing: f.standing || '',
    _family: f.family || '',
    _grade: gr ? gr.kind : '',
    _ieProblem: ieProblemOf(f),
    _path: reportPath(f),
    // The next step's skill key (SKILLS), for the frames written for one
    // skill (`when.nextSkill`); '' when there is no next step.
    _nextSkill: next ? next.key : tent ? tent.key : '',
    // The strongest skill's key (SKILLS), for the per-skill strengths
    // frames (`when.strongSkill`); '' below the "strongest" gate.
    _strongSkill: strongSkills[0] ? strongSkills[0].key : '',
    // The first strength's level word, for `when.strengthWord`.
    _strengthWord: nowSk ? nowSk.word : '',
    // The strength's skill key for the frames that claim a strength, not
    // the strongest (`when.topSkill`): the strongest skill, else one of a
    // tie at the top (topSkillOf); '' with neither.
    _topSkill: topSk ? topSk.key : '',
    // The overall proficiency word while the results are even
    // (`when.evenWord`), in every grading style: a condition only, so a
    // Letter class binds the verb to it without printing it.
    _evenWord: evenNow.length && f.overall > 0 ? word(f.overall) : '',
    // The even skills in the order they are offered (evenSkills): the
    // first fills {evenSkill}; a frame too long with it takes the next
    // that fits (ctxFor).
    _evenSkills: evenSk,
    // The highest-marked skill's key and its own proficiency word
    // (`when.highestSkill`, `when.highestWord`), and the candidates in
    // the order they are offered (highestSkills; ctxFor).
    _highestSkill: hiSk[0] ? hiSk[0].key : '',
    _highestWord: hiSk[0] ? hiSk[0].word : '',
    _highestSkills: hiSk,
    _options: options,
    _focus: focus || null,
  };
}
/* The slots built as whole sentences about the student, as tokens. */
function _tokensOf(r: Readings) {
  const { f, top, topSkillText, strongThree, hslotToks } = r;
  return {
    bestPiece: top ? bestPieceTokens({ title: top.title, note: top.note, skill: topSkillText }) : null,
    habitStrengths: strengthsTokens(f, strongThree),
    strongHabits: strongHabitsTokens(f, strongThree),
    habitsStrong: hslotToks.habitsStrong,
    habitsUsually: hslotToks.habitsUsually,
    habitsSteady: hslotToks.habitsSteady,
    habitsSomeDays: hslotToks.habitsSomeDays,
    habitsStrongMore: hslotToks.habitsStrongMore,
    habitsUsuallyMore: hslotToks.habitsUsuallyMore,
    habitHelpOne: hslotToks.habitHelpOne,
    habitsHelpTwo: hslotToks.habitsHelpTwo,
  };
}

export function context(f: CbFacts, picks: CbPicks) {
  const r = readingsOf(f, picks || {});
  const { top, hsum } = r;
  const factsOf = factsBehind(r);
  const compNames = competencyNames(r);
  // The course-set sentences and their slots (setSentencesFor).
  const setExtra = setSentencesFor(f);
  const set = _setSlotsOf(f);
  return Object.assign(set.slots, {
    // The course-set sentences for this student (setSentencesFor).
    _extra: setExtra,
    ..._besideSlots(r),
    _facts: Object.assign(factsOf, set.facts),
    _compNames: compNames,
    _bestNote: !!(top && reportNoteText(top.note)),
    // Who the comment is about, and the slots built as whole sentences
    // about them, as tokens: the realiser names the student in the first
    // sentence that mentions them (plan PR 9).
    _who: _whoOfFacts(f),
    // The one habit rated Sometimes or Rarely, when exactly one is: the
    // habit a Habit Ratings frame may be drafted for (habitCellFits).
    _habitAlone: hsum.build.length === 1 ? hsum.build[0] : '',
    _toks: _tokensOf(r),
    ...gradeSlotsOf(r),
    ...skillSlots(r),
    ...workSlots(r),
    ...nextStepSlots(r),
    ...habitSlots(r),
    ...recordSlots(r),
  });
}
