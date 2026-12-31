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
  var withLevels = f.comps.filter(function (c) {
    return c.start > 0 && c.now > 0;
  });

  // The picture of the term (pictureOf), what rose and what fell.
  var nowWords = withLevels.map(function (c) {
    return word(c.now);
  });
  // What rose: only competencies past the "improved" gate (improvedComp),
  // the biggest change first.
  var rises = f.comps.filter(improvedComp).sort(function (a, b) {
    // improvedComp passed, so each has a trend
    return (riseOf(b) as number) - (riseOf(a) as number);
  });
  var drops = withLevels.filter(function (c) {
    return tenths(c.now) < tenths(c.start);
  });
  var picture = pictureOf(f.comps);
  var fell = withLevels.filter(function (c) {
    return word(c.start) === 'Extending' && word(c.now) === 'Proficient';
  });

  var options = focusOptions(f, picks.focus);
  var focus =
    options.find(function (c) {
      return c.id === picks.focus;
    }) || options[0];
  var iCan = focus && focus.iCans.length ? _ended(focus.iCans[Math.min(picks.ican || 0, focus.iCans.length - 1)]) : '';
  var fallen = drops.length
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
  var byNow = f.comps.slice().sort(function (a, b) {
    return b.level - a.level;
  });
  var highest = byNow.length ? tenths(byNow[0].level) : 0;
  var lowest = byNow
    .slice()
    .reverse()
    .filter(function (c) {
      return tenths(c.level) < highest;
    })
    .slice(0, 2);
  var strongest = strongestOf(f.comps);
  // The strengths as skills (plan part 3), never the bare labels.
  var strongSkills = strengthSkills(f);
  // Where the student is now in the first strength (Colin, 2026-11-02):
  // the bank's phrase with the Ministry qualifier for its level word, for
  // a competency from the BC bank (strengthNowOf).
  var nowSk = strengthNowOf(f);
  // Progress in levels over the term, for a bank competency (progressOf).
  var prog = progressOf(f);
  // Even results (evenComps): no strongest, every judged competency
  // within half a step; the first two as skills, for the n5xx frames.
  var evenNow = evenComps(f.comps, f.overall);
  var evenSk = evenSkills(f);
  // The strength as one skill (topSkillOf): the strongest, else one of a
  // tie at the top (topTieOf), for the frames under `when.topSkill`.
  var topSk = topSkillOf(f);
  // The student's own highest-marked skill (highestSkills), when no
  // other route names a strength, for the frames under `when.highestWord`.
  var hiSk = highestSkills(f);
  var hiTop = highestIsTop(f, hiSk[0]);
  var levelled = f.comps.filter(function (c) {
    return c.level > 0;
  });
  return { lowest, strongest, strongSkills, nowSk, prog, evenNow, evenSk, topSk, hiSk, hiTop, levelled };
}

/* The pieces: the best, the lowest, and what each shows. */
function _workReadings(f: CbFacts) {
  // Work: best and lowest this term. The best piece follows the one rule
  // At a Glance reads too (bestOrderOf).
  var best = bestOrderOf(f);
  var low = f.work.slice().sort(function (a, b) {
    return a.v - b.v || b.d.localeCompare(a.d);
  });
  var top = best[0];
  // The skill the best piece shows, said when it has no note
  // (bestPieceSkillOf).
  var topPieceSkill = top ? bestPieceSkillOf(f, top) : null;
  var topSkillText = topPieceSkill ? topPieceSkill.skill || '' : '';
  // The best piece owning its title, and whether it is a quiz or test
  // (the sample voice, Nov 4).
  var pieceName = top ? pieceTitle(top) : '';
  var pieceTest = !!pieceName && pieceIsTest(top);
  // The strength said on its own when no gated route proves one: the
  // highest competency (highestFallbackOf), another at Proficient or above
  // (altStrengthOf); neither is the one the best piece shows.
  var hiFall = highestFallbackOf(f);
  var alt = altStrengthOf(f);
  // The tentative next step from thin evidence (tentSkillOf), and the
  // marks spread thinly (spreadOf).
  var tent = tentSkillOf(f);
  var spread = spreadOf(f);
  var weak = low[0] && top && tenths(low[0].v) < tenths(top.v) ? low[0] : null;
  // Titles in quotes, the lesson number dropped (the realiser's rule).
  var the = function (w: CbWork) {
    return R.quoteTitle(w.title);
  };
  var weakTwo = low.filter(function (w) {
    return top && tenths(w.v) < tenths(top.v);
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
  var seeWork = '';
  var aboutWork = '';
  var seeId: string | null = null;
  var aboutId: string | null = null;
  if (focus) {
    var fw: Record<string, CbScore> = {};
    (focus.termScores || focus.scores).forEach(function (s) {
      if (!fw[s.title] || s.v > fw[s.title].v) fw[s.title] = s;
    });
    var fl = Object.keys(fw).map(function (k) {
      return fw[k];
    });
    if (fl.length > 1) {
      var fb = fl.slice().sort(function (a, b) {
        return b.v - a.v || b.d.localeCompare(a.d);
      })[0];
      var fo = fl.slice().sort(function (a, b) {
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
  var hsum = habitSummary(habits);
  var hword = function (k: string, form: string) {
    return habitWords(k, form, f.family || '', p);
  };
  var buildWords = hsum.build.map(function (k) {
    return hword(k, 'build');
  });
  // The habits part for families (habitPlan): its slots, their facts
  // (the habits each names) and their tokens; '' for a slot the plan
  // does not fill.
  var hplan = habitPlan(habits, f.family || '', effectiveHabits(picks.habits || f.habits), picks.habitChoice);
  var strongThree = hplan.ie;
  var hslot: Record<string, string> = {};
  var hslotKeys: Record<string, string[]> = {};
  var hslotToks: Record<string, CbTok[] | null> = {};
  Object.keys(HABIT_SLOTS).forEach(function (slot) {
    var part = _planPart(hplan, slot);
    var toks = part ? habitListTokens(part.keys, HABIT_SLOTS[slot].form, f.family || '') : null;
    hslot[slot] = toks ? _habitListText(toks, f) : '';
    hslotKeys[slot] = part ? part.keys : [];
    hslotToks[slot] = toks;
  });
  return { hsum, buildWords, strongThree, hslot, hslotKeys, hslotToks };
}

/* The next step, the class's lines, the grade and the story. */
function _pathReadings(f: CbFacts, picks: CbPicks, habits: Record<string, number>) {
  // The next step as a skill, and the class's lines (plan PR 8).
  var next = nextSkillOf(f);
  // The next step at the student's level, for a bank competency (levelStepOf).
  var lstep = levelStepOf(f);
  var support = supportChoice(f, habits);
  var goal = languageGoalChoice(f);
  var lines = f.classLines || {};
  var gr = gradeOf(f);
  var gslots = gradeSlots(gr);
  // The story's facts (angleFacts) as slots a sentence can need without
  // printing them (bank expansion, Nov 1): the marks climbed over the
  // term, strong in one skill and a full proficiency lower in another,
  // strong submitted work behind work labelled Missing, and joined the
  // class late. Each is 'yes' or '', so the sentences bound to a story
  // are offered only while it holds, and verify() re-reads them.
  var af = angleFacts(f, picks);
  var hiddenNow = af.missing >= 2 && af.missing * 5 >= af.total && af.strongWork;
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
  var conf = f.confidence;
  var selfStrong = conf.length > 1 && conf[0].c >= 3 ? conf[0] : null;
  var selfLow = conf.length > 1 && conf[conf.length - 1].c <= 2 ? conf[conf.length - 1] : null;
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
