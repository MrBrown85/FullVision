/* When the marks prove a strength, a rise or a next step, and the skill each names. */
import { levelRead } from '../../layer/grades/scale.ts';
import { CommentRealiser as R } from '../comment-realiser.ts';
import { _days, _median } from './lookups.ts';
import { isSensitive, skillFor } from './skills.ts';
import { list, word } from './words.ts';

/* Every "strongest" and "improved" claim passes its gate here, and only
   here (plan PR 6; research report, section D, recommendation 6). The
   story picker (angle()), the slots (context()), selection (fits()), the
   verifier (CLAIMS) and the At a Glance tags all read these. Below a gate
   the claiming sentence is not eligible, and verify() fails it. */
// Strongest needs 3+ scored pieces: the 3-score minimum used in practice (report D6).
export const STRONGEST_PIECES = 3;

// The next step needs 2+ scored pieces in the year to date (Colin, 2026-11-03;
// was 3 inside the term): naming where to go next asks less than a strength.
const NEXT_STEP_PIECES = 2;

// And half a proficiency step over the next competency, a gap larger than one mark's noise (report D6).
export const STRONGEST_GAP = 0.5;

// Improved needs 4+ pieces, so the change is not one mark against another (report D6).
const IMPROVED_PIECES = 4;

// Over 4+ weeks, so a few days of marks are not a trend (report D6).
const IMPROVED_DAYS = 28;

// The smallest change that counts, in proficiency (half a step, as for strongest) or in % (#554's 5 points).
const IMPROVED_LEVEL = 0.5;

const IMPROVED_POINTS = 5;

function _byDate(points: CbPoint[] | undefined) {
  return (points || []).slice().sort(function (a, b) {
    return String(a.d).localeCompare(String(b.d));
  });
}

/* The median of the latest third less the median of the earliest third,
   in date order (thirds of at least one point). */
function _thirdsChange(xs: CbPoint[]) {
  const n = Math.floor(xs.length / 3);
  if (n < 1) return null;
  const val = function (p: CbPoint) {
    return Number(p.v);
  };
  return _median(xs.slice(-n).map(val)) - _median(xs.slice(0, n).map(val));
}

// Compare in thousandths, so 3.3 - 2.8 counts as half a step.
export function _atLeast(change: number | null, step: number) {
  return change != null && Math.round(change * 1000) >= Math.round(step * 1000);
}

/* The change over the term, comparing the medians of the earliest and
   latest thirds by date: 4+ pieces over 4+ weeks (report D6), else null.
   points: [{ d, v }], v a proficiency or a %. */
function trendOf(points: CbPoint[]) {
  const xs = _byDate(points);
  if (xs.length < IMPROVED_PIECES || !(_days(xs[0].d, xs[xs.length - 1].d) >= IMPROVED_DAYS)) return null;
  return _thirdsChange(xs);
}

/* "Improved": the trend is up by `step` or more, and still is with the
   earliest third's lowest score left out, so a gain that rests on one low
   early score (regression to the mean, report D6) is not claimed. */
function improvedGate(points: CbPoint[], step: number) {
  if (!_atLeast(trendOf(points), step)) return false;
  const xs = _byDate(points);
  const early = xs.slice(0, Math.floor(xs.length / 3));
  const low = early.reduce(function (m, p) {
    return Number(p.v) < Number(m.v) ? p : m;
  }, early[0]);
  return _atLeast(
    _thirdsChange(
      xs.filter(function (p) {
        return p !== low;
      }),
    ),
    step,
  );
}

/* A competency's scores as points: { d, v } with v its proficiency. */
export function improvedComp(c: CbComp | null | undefined) {
  if (!c) return false;
  // Since the last report: the year-to-date level then and now.
  if (c.since) return c.start > 0 && c.now > 0 && _atLeast(c.now - c.start, IMPROVED_LEVEL);
  return improvedGate(c.termScores || c.scores, IMPROVED_LEVEL);
}

/* How far a competency rose, on improvedComp's footing. */
export function riseOf(c: CbComp) {
  return c.since ? c.now - c.start : trendOf(c.termScores || c.scores);
}

/* The scored pieces' % as points, for the climb and slide stories. */
function _pctPoints(pieces: CbPiece[] | undefined) {
  return (pieces || []).map(function (p) {
    return { d: p.d, v: Number(p.pct) };
  });
}

export function climbed(pieces: CbPiece[] | undefined) {
  return improvedGate(_pctPoints(pieces), IMPROVED_POINTS);
}

export function slid(pieces: CbPiece[] | undefined) {
  const t = trendOf(_pctPoints(pieces));
  return t != null && _atLeast(-t, IMPROVED_POINTS);
}

/* "Strongest": the top competency, or the top two when the first is not
   half a step clear of the second, resting on 3+ scored pieces each and
   half a proficiency step or more over the next competency (report D6).
   [] when none passes. */
/** @type {(comps: CbComp[] | undefined) => CbComp[]} */
export function strongestOf<C extends CbRanked>(comps: C[] | undefined): C[] {
  const xs = (comps || [])
    .filter(function (c: C) {
      return c.level > 0;
    })
    .sort(function (a: C, b: C) {
      return b.level - a.level;
    });
  for (let k = 1; k <= 2 && xs.length > k; k++) {
    const top = xs.slice(0, k);
    const enough = top.every(function (c: C) {
      return (c.scores || []).length >= STRONGEST_PIECES;
    });
    if (enough && _atLeast(top[k - 1].level - xs[k].level, STRONGEST_GAP)) return top;
  }
  return [];
}

/* The next step (plan PR 8): the lowest competency with enough evidence,
   2+ scored pieces in the year to date as of the report's end
   (NEXT_STEP_PIECES; Colin, 2026-11-03), and not among the strongest; the first in report order on an exact tie. null when
   none has enough. The comment's next-step sentence and the At a Glance
   tag both read it. */
/** @type {(comps: CbComp[] | undefined) => CbComp | null} */
export function nextStepOf<C extends CbRanked>(comps: C[] | undefined): C | null {
  const strong = strongestOf(comps);
  let low = null as C | null;
  (comps || []).forEach(function (c: C) {
    if (!(c.level > 0) || (c.scores || []).length < NEXT_STEP_PIECES || strong.indexOf(c) >= 0) return;
    // Never a sensitive set's competency (Colin, Nov 4): the next one.
    if (isSensitive(c)) return;
    if (!low || c.level < low.level) low = c;
  });
  return low;
}

/* The skill the next step names, from the table: { comp, key, name,
   skill }, or null when there is no next step or the table has no skill
   for it. */
/** @type {(f: CbFacts) => CbSkill | null} */
export function nextSkillOf(f: CbFacts): CbSkill | null {
  const c = nextStepOf(f.comps);
  const sk = skillFor(f, c);
  // skillFor returns null for a null step, so c is set here
  return sk
    ? {
        comp: c as NonNullable<typeof c>,
        key: sk.key,
        name: sk.name,
        skill: sk.skill,
        steps: sk.steps || null,
      }
    : null;
}

/* The next step at the student's level (Colin, 2026-11-02): for a bank
   competency, its cluster's step toward the level above the next-step
   competency's level now; at Extending, the phrase itself. { comp, text }
   or null for a competency with no bank entry. */
/** @type {(f: CbFacts) => { comp: CbComp, text: string } | null} */
export function levelStepOf(f: CbFacts): { comp: CbComp; text: string } | null {
  const n = nextSkillOf(f);
  if (!n || !n.steps) return null;
  return { comp: n.comp, text: n.steps[word(n.comp.level)] || n.skill };
}

/* The strengths (plan, target comment part 3): the competencies past the
   "strongest" gate (strongestOf), each as its skill in plain words from
   the table, [{ comp, key, skill }]. A competency the table has no skill
   for is left out; the comment never prints a bare competency label. */
/** @type {(f: CbFacts) => CbSkill[]} */
export function strengthSkills(f: CbFacts): CbSkill[] {
  // The teacher's pick: the competency named as the strength, when it can be.
  const pick = f.strengthPickId
    ? (f.comps || []).find(function (c: CbComp) {
        return c.id === f.strengthPickId && c.level > 0;
      })
    : null;
  const picked = pick ? skillFor(f, pick) : null;
  if (picked) return [{ comp: pick as CbComp, key: picked.key, skill: picked.skill, steps: picked.steps || null }];
  return strongestOf(f.comps)
    .map(function (c) {
      const sk = skillFor(f, c);
      return sk ? { comp: c, key: sk.key, skill: sk.skill, steps: sk.steps || null } : null;
    })
    .filter(Boolean) as CbSkill[];
}

/* The strengths as the sentences print them: "{strengths}" = one or two
   skills ("A and B"), "{strength}" = the first alone. '' with none. */
export function strengthsText(f: CbFacts) {
  return list(
    strengthSkills(f).map(function (x) {
      return x.skill;
    }),
  );
}

export function strengthText(f: CbFacts) {
  const xs = strengthSkills(f);
  return xs.length ? xs[0].skill : '';
}

/* The first strength where the student is now (Colin, 2026-11-02): for a
   competency from the BC bank, its cluster's phrase and the level word it
   is at, which the frame says with the Ministry qualifier ("is beginning
   to", "with growing consistency", "consistently", "with depth and
   complexity"). The strongest gate already needs 3+ pieces. { comp, key,
   skill, word } or null. */
/* Progress in levels over the term (Colin, 2026-11-02): a competency from
   the BC bank that climbed a level or more from the start of the term to
   now, past the "improved" gate (improvedComp), named by its level words
   and its cluster's phrase: "Maya rose from Developing to Proficient in
   her ability to explain the causes and results of an event." The largest
   climb; never the next step's skill (one sentence per skill); only where
   the class shows proficiency words (f.standing), and only while the
   phrase leaves the sentence within 20 words (9 words at most). { comp,
   key, from, to, skill } or null. */
/** @type {(f: CbFacts) => CbProgress | null} */
export function progressOf(f: CbFacts): CbProgress | null {
  if (!f.standing) return null;
  const next = nextSkillOf(f);
  let pick = null as CbProgress | null;
  (f.comps || []).forEach(function (c: CbComp) {
    const sk = c.bankId ? skillFor(f, c) : null;
    const e = sk ? { key: sk.key, phrase: sk.skill } : null;
    if (!e || (next && next.key === e.key)) return;
    // Start and now on one footing (the last report's level and the level
    // now, or the term's trend), and the level reached must be the one
    // the report prints (c.level: a teacher's override where there is one).
    const from = word(c.start);
    const to = word(c.now);
    if (!from || !to || to !== word(c.level) || !(levelRead(c.now) > levelRead(c.start)) || !improvedComp(c)) return;
    if (R.wordCount(e.phrase) > 9) return;
    const gain = levelRead(c.now) - levelRead(c.start);
    if (!pick || gain > pick.gain) pick = { comp: c, key: e.key, from: from, to: to, skill: e.phrase, gain: gain };
  });
  return pick;
}

/** @type {(f: CbFacts) => CbSkill | null} */
export function strengthNowOf(f: CbFacts): CbSkill | null {
  const x = strengthSkills(f)[0];
  if (!x || !x.steps) return null;
  const w = word(x.comp.level);
  return w ? { comp: x.comp, key: x.key, skill: x.skill, word: w } : null;
}
