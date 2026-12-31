/* The story of a student's term, which decides the facts a draft states. */
import { isProficient, isProficientPercent } from '../../layer/grades/scale.ts';
import { effectiveHabits } from './habits.ts';
import { _days, _median } from './lookups.ts';
import { _missingCount } from './not-handed-in.ts';
import { reportPath } from './report-path.ts';
import { _withClassSteps, _withHabitSteps } from './step-order.ts';
import { climbed, slid, strongestOf } from './strengths.ts';
import { tenths } from './words.ts';

/* Before any sentence is chosen, angle() picks the story the comment
   tells, from the facts alone. Each story sets which steps run, their
   order and which leads; the grade sentence always comes first. Only
   facts FullVision has: the scored pieces and their %, the
   levels per competency, the work labelled Missing, the teacher's habit
   ratings, and the enrolment date.
   The lowest tier that holds wins; inside a tier, the story used least in
   the class, then this order. "Angle" is never shown. */
const NEW_DAYS = 14; // joined two weeks or more after the class began

const THIN = 3; // fewer scored pieces than this is too little to judge

/* The order every comment off the IE path takes (the sample voice,
   Colin, Nov 4: "what was the point of the plan if you're going to
   change it?"). The story only decides which facts a part states (the
   growth for a climb, say); it never moves or drops a part. The grade
   comes first (_sequence), and the class's lines go in by
   _withClassSteps. The IE comment keeps its own path, with the best
   piece after the problem (the sample for an IE). */
const CORE_ORDER = ['spread', 'growth', 'example', 'overall', 'habits', 'attendance', 'nextStep', 'home', 'closer'];

export const ANGLES: { id: string; tier: number; when: (a: CbAngleFacts) => boolean; order: string[] }[] = [
  {
    // The mark is IE (under 50% before the course ends, or the
    // teacher chose IE): the Required parts of the approved IE comment,
    // the problem, the habits that are strong, the plan, the deadline and
    // a chance to meet (plan PR 3).
    id: 'ie',
    tier: 1,
    when: function (a) {
      return a.ie;
    },
    order: ['ieProblem', 'example', 'strongHabits', 'iePlan', 'ieDeadline', 'ieMeeting'],
  },
  {
    // Too few scored pieces to say much: the habits and one example.
    id: 'thin',
    tier: 2,
    when: function (a) {
      return a.scored < THIN;
    },
    order: CORE_ORDER,
  },
  {
    // Joined the class two weeks or more after it began, during this
    // term: no growth over a term that was not all theirs.
    id: 'newcomer',
    tier: 2,
    when: function (a) {
      return a.joinedLate;
    },
    order: CORE_ORDER,
  },
  {
    // Strong handed-in work behind a grade pulled down by work labelled
    // Missing: the best piece leads, then what is not in.
    id: 'hidden',
    tier: 3,
    when: function (a) {
      return a.missing >= 2 && a.missing * 5 >= a.total && a.strongWork;
    },
    order: CORE_ORDER,
  },
  {
    // The marks climbed over the term, past the "improved" gate
    // (climbed()): the best piece leads, then the strengths.
    id: 'climb',
    tier: 4,
    when: function (a) {
      return a.climb;
    },
    order: CORE_ORDER,
  },
  {
    // The marks slid over the term, by the same trend (slid()): the best
    // piece first, then the habits before the strengths.
    id: 'slide',
    tier: 4,
    when: function (a) {
      return a.slide;
    },
    order: CORE_ORDER,
  },
  {
    // Strong in one skill (past the "strongest" gate), weak in another a
    // full proficiency below it on three or more pieces: the strengths and
    // the area to build lead.
    id: 'split',
    tier: 4,
    when: function (a) {
      return a.split;
    },
    order: CORE_ORDER,
  },
  {
    // Good marks, with two or more habits rated Sometimes or Rarely: the
    // work first, then the habits to build.
    id: 'habits',
    tier: 4,
    when: function (a) {
      return a.growing >= 2 && a.good;
    },
    order: CORE_ORDER,
  },
  {
    // An A or B (or Proficient and up), nothing missing, no slide: the
    // best piece leads.
    id: 'strength',
    tier: 5,
    when: function (a) {
      return a.high && !a.missing && !a.slide;
    },
    order: CORE_ORDER,
  },
  {
    // A C or C- (or below Proficient): what is working leads.
    id: 'building',
    tier: 5,
    when: function (a) {
      return a.low;
    },
    order: CORE_ORDER,
  },
  {
    // No story stands out: the steps in their usual order.
    id: 'steady',
    tier: 6,
    when: function () {
      return true;
    },
    order: CORE_ORDER,
  },
];

/* What the stories are told from, all read off the facts. */
export function angleFacts(f: CbFacts, picks: CbPicks) {
  const g = f.grade || {};
  const pieces = g.pieces || [];
  const work = f.work || [];
  const rec = f.record || {};
  const habits = effectiveHabits((picks && picks.habits) || f.habits);
  const letterMode = g.mode === 'letter' || g.mode === 'both';
  const level = Number(f.overall) || 0;
  // Strong in one skill (the "strongest" gate) and a full proficiency
  // lower in another judged on three or more pieces.
  const top = strongestOf(f.comps)[0];
  const split =
    !!top &&
    (f.comps || []).some(function (c) {
      return (c.scores || []).length >= THIN && tenths(top.level) - tenths(c.level) >= 10;
    });
  // The handed-in work on its own: its median % (a B or better), else its median level.
  const workPct = _median(pieces.map(p => Number(p.pct)));
  const strongWork = pieces.length
    ? pieces.length >= THIN && isProficientPercent(workPct)
    : work.length >= THIN &&
      _median(
        work.map(function (w) {
          return Number(w.v);
        }),
      ) >= 3;
  const joinedLate =
    !!f.enrolled &&
    !!f.classStart &&
    !!f.termStart &&
    f.enrolled > f.termStart &&
    _days(f.classStart, f.enrolled) >= NEW_DAYS;
  return {
    letter: g.letter || '',
    ie: reportPath(f) === 'ie',
    scored: Math.max(pieces.length, work.length),
    missing: _missingCount(f),
    total: rec.total || 0,
    strongWork: strongWork,
    // The climb and slide are this term's movement (g.termPieces).
    climb: climbed(g.termPieces || pieces),
    slide: slid(g.termPieces || pieces),
    split: split,
    growing: Object.keys(habits).filter(function (k) {
      return habits[k] === 1 || habits[k] === 2;
    }).length,
    good: letterMode ? ['A', 'B', 'C+'].indexOf(g.letter as string) >= 0 : isProficient(level),
    high: letterMode ? g.letter === 'A' || g.letter === 'B' : tenths(level) >= 30,
    low: letterMode ? g.letter === 'C' || g.letter === 'C-' : level > 0 && !isProficient(level),
    joinedLate: joinedLate,
  };
}

/* The story for one student: { id, order, lead }. order is the steps
   after the grade sentence; lead is the first of them. opts.uses: how
   many classmates' drafts told each story ({ id: n }), for the tie. */
/* The stories that fit, at the best tier: angle() picks one of them. */
function _topAngles(a: CbAngleFacts) {
  const fit = ANGLES.filter(function (x) {
    return x.when(a);
  });
  const tier = Math.min.apply(
    null,
    fit.map(function (x) {
      return x.tier;
    }),
  );
  return fit.filter(function (x) {
    return x.tier === tier;
  });
}

export function angle(f: CbFacts, picks: CbPicks, opts?: CbOpts) {
  const a = angleFacts(f, picks);
  const uses = (opts && opts.uses) || {};
  const pick = _topAngles(a)
    .slice()
    .sort(function (x, y) {
      return (uses[x.id] || 0) - (uses[y.id] || 0) || ANGLES.indexOf(x) - ANGLES.indexOf(y);
    })[0];
  return {
    id: pick.id,
    order: _withClassSteps(_withHabitSteps(pick.order), pick.id === 'ie'),
    lead: pick.order[0],
  };
}

/* The stories told in each class this session, per student, for the
   least-used tie: { cid: { sid: angle id } }. Kept in memory only. */
export const _told: Record<string, Record<string, string>> = {};

export function _usesFor(cid: string, sid: string) {
  const mine = _told[cid] || {};
  const out: Record<string, number> = {};
  Object.keys(mine).forEach(function (k) {
    if (k !== String(sid)) out[mine[k]] = (out[mine[k]] || 0) + 1;
  });
  return out;
}
