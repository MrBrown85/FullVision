/* What a comment's slots are filled from: one student's facts, read once. */
import { CommentRealiser as R } from '../comment-realiser.ts';
import { languageGoalChoice } from './class-lines.ts';
import { focusOptions } from './facts.ts';
import { gradeOf, gradeSlots } from './grade.ts';
import { HABIT_SLOTS, _habitListText, _planPart, habitListTokens, habitPlan } from './habits-part.ts';
import { effectiveHabits, habitSummary, habitWords } from './habits.ts';
import { pictureOf } from './overall-words.ts';
import {
  altStrengthOf,
  bestOrderOf,
  bestPieceSkillOf,
  highestFallbackOf,
  markRank,
  pieceIsTest,
  pieceTitle,
  spreadOf,
  tentSkillOf,
} from './pieces.ts';
import { angleFacts } from './story.ts';
import {
  improvedComp,
  levelStepOf,
  nextSkillOf,
  progressOf,
  riseOf,
  strengthNowOf,
  strengthSkills,
  strongestOf,
} from './strengths.ts';
import { supportChoice } from './support-choice.ts';
import { evenComps, evenSkills, highestIsTop, highestSkills, topSkillOf } from './top-skills.ts';
import { _ended, tenths, word } from './words.ts';

/* The competencies: what rose and fell, and the Focus Area. */
function _changeReadings(f: CbFacts, picks: CbPicks) {
  const withLevels = f.comps.filter(function (c) {
    return c.start > 0 && c.now > 0;
  });

  // The picture of the term (pictureOf), what rose and what fell.
  const nowWords = withLevels.map(function (c) {
    return word(c.now);
  });
  // What rose: only competencies past the "improved" gate (improvedComp),
  // the biggest change first.
  const rises = f.comps.filter(improvedComp).sort(function (a, b) {
    // improvedComp passed, so each has a trend
    return (riseOf(b) as number) - (riseOf(a) as number);
  });
  const drops = withLevels.filter(function (c) {
    return tenths(c.now) < tenths(c.start);
  });
  const picture = pictureOf(f.comps);
  const fell = withLevels.filter(function (c) {
    return word(c.start) === 'Extending' && word(c.now) === 'Proficient';
  });

  const options = focusOptions(f, picks.focus);
  const focus =
    options.find(function (c) {
      return c.id === picks.focus;
    }) || options[0];
  const iCan =
    focus && focus.iCans.length ? _ended(focus.iCans[Math.min(picks.ican || 0, focus.iCans.length - 1)]) : '';
  const fallen = drops.length
    ? drops.slice().sort(function (a, b) {
        return tenths(a.start) - tenths(a.now) - (tenths(b.start) - tenths(b.now));
      })[0]
    : null;
  return { withLevels, nowWords, rises, picture, fell, options, focus, iCan, fallen };
}

/* The skills a comment can name. */
function _skillReadings(f: CbFacts) {
  // Strengths pass the "strongest" gate (strongestOf); the areas to grow
  // are the two lowest (only below the highest, so an even term names none).
  const byNow = f.comps.slice().sort(function (a, b) {
    return b.level - a.level;
  });
  const highest = byNow.length ? tenths(byNow[0].level) : 0;
  const lowest = byNow
    .slice()
    .reverse()
    .filter(function (c) {
      return tenths(c.level) < highest;
    })
    .slice(0, 2);
  const strongest = strongestOf(f.comps);
  // The strengths as skills (plan part 3), never the bare labels.
  const strongSkills = strengthSkills(f);
  // Where the student is now in the first strength (Colin, 2026-11-02):
  // the bank's phrase with the Ministry qualifier for its level word, for
  // a competency from the BC bank (strengthNowOf).
  const nowSk = strengthNowOf(f);
  // Progress in levels over the term, for a bank competency (progressOf).
  const prog = progressOf(f);
  // Even results (evenComps): no strongest, every judged competency
  // within half a step; the first two as skills, for the n5xx frames.
  const evenNow = evenComps(f.comps, f.overall);
  const evenSk = evenSkills(f);
  // The strength as one skill (topSkillOf): the strongest, else one of a
  // tie at the top (topTieOf), for the frames under `when.topSkill`.
  const topSk = topSkillOf(f);
  // The student's own highest-marked skill (highestSkills), when no
  // other route names a strength, for the frames under `when.highestWord`.
  const hiSk = highestSkills(f);
  const hiTop = highestIsTop(f, hiSk[0]);
  const levelled = f.comps.filter(function (c) {
    return c.level > 0;
  });
  return { lowest, strongest, strongSkills, nowSk, prog, evenNow, evenSk, topSk, hiSk, hiTop, levelled };
}

/* The pieces: the best, the lowest, and what each shows. */
function _workReadings(f: CbFacts) {
  // Work: best and lowest this term. The best piece follows the one rule
  // At a Glance reads too (bestOrderOf).
  const best = bestOrderOf(f);
  const low = f.work.slice().sort(function (a, b) {
    return markRank(f, a) - markRank(f, b) || a.v - b.v || b.d.localeCompare(a.d);
  });
  const top = best[0];
  // The skill the best piece shows, said when it has no note
  // (bestPieceSkillOf).
  const topPieceSkill = top ? bestPieceSkillOf(f, top) : null;
  const topSkillText = topPieceSkill ? topPieceSkill.skill || '' : '';
  // The best piece owning its title, and whether it is a quiz or test
  // (the sample voice, Nov 4).
  const pieceName = top ? pieceTitle(top) : '';
  const pieceTest = !!pieceName && pieceIsTest(top);
  // The strength said on its own when no gated route proves one: the
  // highest competency (highestFallbackOf), another at Proficient or above
  // (altStrengthOf); neither is the one the best piece shows.
  const hiFall = highestFallbackOf(f);
  const alt = altStrengthOf(f);
  // The tentative next step from thin evidence (tentSkillOf), and the
  // marks spread thinly (spreadOf).
  const tent = tentSkillOf(f);
  const spread = spreadOf(f);
  const weak = low[0] && top && markRank(f, low[0]) < markRank(f, top) ? low[0] : null;
  // Titles in quotes, the lesson number dropped (the realiser's rule).
  const the = function (w: CbWork) {
    return R.quoteTitle(w.title);
  };
  const weakTwo = low.filter(function (w) {
    return top && markRank(f, w) < markRank(f, top);
  });
  return {
    best,
    top,
    topPieceSkill,
    topSkillText,
    pieceName,
    pieceTest,
    hiFall,
    alt,
    tent,
    spread,
    weak,
    the,
    weakTwo,
  };
}

/* The Focus Area's work, for the family to see and ask about: the best
   and the lowest piece this term. */
function _focusWork(focus: CbComp | undefined) {
  let seeWork = '';
  let aboutWork = '';
  let seeId: string | null = null;
  let aboutId: string | null = null;
  if (focus) {
    const fw: Record<string, CbScore> = {};
    (focus.termScores || focus.scores).forEach(function (s) {
      if (!fw[s.title] || s.v > fw[s.title].v) fw[s.title] = s;
    });
    const fl = Object.keys(fw).map(function (k) {
      return fw[k];
    });
    if (fl.length > 1) {
      const fb = fl.slice().sort(function (a, b) {
        return b.v - a.v || b.d.localeCompare(a.d);
      })[0];
      const fo = fl.slice().sort(function (a, b) {
        return a.v - b.v || b.d.localeCompare(a.d);
      })[0];
      if (fb !== fo) {
        seeWork = fb.title;
        aboutWork = fo.title;
        seeId = fb.id;
        aboutId = fo.id;
      }
    }
  }
  return { seeWork, aboutWork, seeId, aboutId };
}

/* The habits, as the ratings in force say them. */
function _habitReadings(f: CbFacts, picks: CbPicks, habits: Record<string, number>) {
  const p = f.pronouns;
  // The habits sentence (habitSummary): the one or two to build, or all
  // excellent, or good; on the IE path, the habits rated Consistently.
  const hsum = habitSummary(habits);
  const hword = function (k: string, form: string) {
    return habitWords(k, form, f.family || '', p);
  };
  const buildWords = hsum.build.map(function (k) {
    return hword(k, 'build');
  });
  // The habits part for families (habitPlan): its slots, their facts
  // (the habits each names) and their tokens; '' for a slot the plan
  // does not fill.
  const hplan = habitPlan(habits, f.family || '', effectiveHabits(picks.habits || f.habits), picks.habitChoice);
  const strongThree = hplan.ie;
  const hslot: Record<string, string> = {};
  const hslotKeys: Record<string, string[]> = {};
  const hslotToks: Record<string, CbTok[] | null> = {};
  Object.keys(HABIT_SLOTS).forEach(function (slot) {
    const part = _planPart(hplan, slot);
    const toks = part ? habitListTokens(part.keys, HABIT_SLOTS[slot].form, f.family || '') : null;
    hslot[slot] = toks ? _habitListText(toks, f) : '';
    hslotKeys[slot] = part ? part.keys : [];
    hslotToks[slot] = toks;
  });
  return { hsum, buildWords, strongThree, hslot, hslotKeys, hslotToks };
}

/* The next step, the class's lines, the grade and the story. */
function _pathReadings(f: CbFacts, picks: CbPicks, habits: Record<string, number>) {
  // The next step as a skill, and the class's lines (plan PR 8).
  const next = nextSkillOf(f);
  // The next step at the student's level, for a bank competency (levelStepOf).
  const lstep = levelStepOf(f);
  const support = supportChoice(f, habits);
  const goal = languageGoalChoice(f);
  const lines = f.classLines || {};
  const gr = gradeOf(f);
  const gslots = gradeSlots(gr);
  // The story's facts (angleFacts) as slots a sentence can need without
  // printing them (bank expansion, Nov 1): the marks climbed over the
  // term, strong in one skill and a full proficiency lower in another,
  // strong submitted work behind work labelled Missing, and joined the
  // class late. Each is 'yes' or '', so the sentences bound to a story
  // are offered only while it holds, and verify() re-reads them.
  const af = angleFacts(f, picks);
  const hiddenNow = af.missing >= 2 && af.missing * 5 >= af.total && af.strongWork;
  return { next, lstep, support, goal, lines, gr, gslots, af, hiddenNow };
}

/* In this order: a skill named for a tie depends on what classmates have been told so far. */
export function readingsOf(f: CbFacts, picks: CbPicks) {
  const habits = effectiveHabits(picks.habits || f.habits);
  const changes = _changeReadings(f, picks);
  const skills = _skillReadings(f);
  const work = _workReadings(f);
  const focusWork = _focusWork(changes.focus);
  const said = _habitReadings(f, picks, habits);
  const conf = f.confidence;
  const selfStrong = conf.length > 1 && conf[0].c >= 3 ? conf[0] : null;
  const selfLow = conf.length > 1 && conf[conf.length - 1].c <= 2 ? conf[conf.length - 1] : null;
  const path = _pathReadings(f, picks, habits);
  return {
    f,
    picks,
    p: f.pronouns,
    habits,
    ...changes,
    ...skills,
    ...work,
    ...focusWork,
    ...said,
    selfStrong,
    selfLow,
    ...path,
  };
}
export type Readings = ReturnType<typeof readingsOf>;
