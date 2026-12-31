/* The strength to name when none stands out: a tie at the top, even results, or the highest marks. */
import { CommentRealiser as R } from '../comment-realiser.ts';
import { skillFor } from './skills.ts';
import {
  STRONGEST_GAP,
  STRONGEST_PIECES,
  _atLeast,
  nextSkillOf,
  nextStepOf,
  strengthSkills,
  strongestOf,
} from './strengths.ts';
import { tenths, word } from './words.ts';

/* A tie at the top (strengths for a tie, Nov 1): nothing passes the
   "strongest" gate; two or more competencies, each on 3+ scored pieces,
   sit within half a step of the highest, and every one of them is half a
   step or more over the rest, of which there is at least one. The tied
   competencies, highest first (report order on a tie); [] otherwise. A
   student whose every competency is within half a step is the even
   case (evenComps), not this one. One of the tied skills is named as a
   strength, "among the highest", never "strongest" (topSkillOf).
   A competency in the band on fewer than 3 pieces is left out of the tie
   and is not a blocker (Nov 1, strengths coverage): with 7+ competencies
   tagged four to an assessment, one thin competency near the top
   otherwise stopped every tie. It is not the rest either: the tie's
   lead is measured over the first competency below the band, whatever
   its piece count (as the "strongest" gate measures). */
/** @type {(comps: CbComp[] | undefined) => CbComp[]} */
export function topTieOf(comps: CbComp[] | undefined): CbComp[] {
  if (strongestOf(comps).length) return [];
  const xs = (comps || [])
    .filter(function (c: CbComp) {
      return c.level > 0;
    })
    .sort(function (a: CbComp, b: CbComp) {
      return b.level - a.level;
    });
  if (xs.length < 3) return [];
  const band = xs.filter(function (c: CbComp) {
    return !_atLeast(xs[0].level - c.level, STRONGEST_GAP);
  });
  const rest = xs.filter(function (c: CbComp) {
    return band.indexOf(c) < 0;
  });
  const tie = band.filter(function (c: CbComp) {
    return (c.scores || []).length >= STRONGEST_PIECES;
  });
  if (tie.length < 2 || !rest.length) return [];
  if (!_atLeast(tie[tie.length - 1].level - rest[0].level, STRONGEST_GAP)) return [];
  return tie;
}

/* The tied competencies as skills from the table (one per skill key),
   [{ comp, key, skill }], the next step's competency left out (so the
   strengths sentence and the next step never name one skill). */
/** @type {(f: CbFacts) => CbSkill[]} */
export function topTieSkills(f: CbFacts): CbSkill[] {
  const out: CbSkill[] = [];
  const next = nextStepOf(f.comps);
  topTieOf(f.comps).forEach(function (c) {
    if (c === next) return;
    const sk = skillFor(f, c);
    if (
      !sk ||
      out.some(function (x) {
        return x.key === (sk as CbSkillRow).key;
      })
    )
      return;
    out.push({ comp: c, key: sk.key, skill: sk.skill });
  });
  return out;
}

/* The skills named as a strength that was a choice, not a fact (one of a
   tie at the top, or one of a student's even results) in each class this
   session, per student: { cid: { sid: skill key } }. Kept in memory only,
   as _told. */
export const _topTold: Record<string, Record<string, string>> = {};

function _topUsesFor(cid: string, sid: string) {
  const mine = (cid != null && _topTold[cid]) || {};
  const out: Record<string, number> = {};
  Object.keys(mine).forEach(function (k) {
    if (k !== String(sid)) out[mine[k]] = (out[mine[k]] || 0) + 1;
  });
  return out;
}

/* The student's strength as one skill: the strongest skill past the gate
   (strengthSkills), else one of a tie at the top (topTieSkills): the
   skill named for the fewest classmates this session, then the shortest
   wording, then the highest competency. { comp, key, skill } or null.
   The order is strongest, then the tie, then even results. */
export function topSkillOf(f: CbFacts) {
  const strong = strengthSkills(f);
  if (strong.length) return strong[0];
  const uses = _topUsesFor(f.cid, f.sid);
  const xs = topTieSkills(f);
  if (!xs.length) return null;
  return xs
    .map(function (x, i) {
      return { x: x, i: i };
    })
    .sort(function (a, b) {
      return (
        (uses[a.x.key] || 0) - (uses[b.x.key] || 0) || R.wordCount(a.x.skill) - R.wordCount(b.x.skill) || a.i - b.i
      );
    })[0].x;
}

/* Even results (bank expansion, round two): nothing passes the
   "strongest" gate; every competency with a level, whatever its piece
   count, is within half a proficiency step (the gap the gate needs) of
   the others and rounds to the overall proficiency word; and two or more
   are judged on 3+ scored pieces. So the frames' "every skill", "no
   skill far above another" and "{evenWord} across the skills" are true
   as written (the review of #613). The competencies, highest first
   (report order on a tie); [] when the results are not even. The
   even-results strengths frames (bank n5xx) are offered on this alone,
   so a student with level marks still gets a strengths sentence. */
export function evenComps(comps: CbComp[] | undefined, overall: number) {
  if (strongestOf(comps).length) return [];
  const xs = (comps || []).filter(function (c) {
    return c.level > 0;
  });
  const judged = xs.filter(function (c) {
    return (c.scores || []).length >= STRONGEST_PIECES;
  });
  if (judged.length < 2) return [];
  const levels = xs.map(function (c) {
    return c.level;
  });
  if (_atLeast(Math.max.apply(null, levels) - Math.min.apply(null, levels), STRONGEST_GAP)) return [];
  const w = overall > 0 ? word(overall) : '';
  if (
    !w ||
    xs.some(function (c) {
      return word(c.level) !== w;
    })
  )
    return [];
  return xs.slice().sort(function (a, b) {
    return b.level - a.level;
  });
}

/* The even competencies as skills from the table (one per skill key),
   [{ comp, key, skill }]; the frames print the first ({evenSkill}). The
   next step's competency (nextStepOf) is left out, so the strengths
   sentence and the next step never name one skill. Every even competency
   is within half a step of the others, so any is a fair example: as for
   a tie (topSkillOf), the skill named for the fewest classmates this
   session comes first, then the shortest wording (which keeps the
   realised sentence within 20 words for more students), then the
   highest competency. Before Nov 1 the shortest always came first, so a
   class printed one clause for most of its even students. A frame too
   long with the first skill takes the next that fits (ctxFor). */
/** @type {(f: CbFacts) => CbSkill[]} */
export function evenSkills(f: CbFacts): CbSkill[] {
  const out: CbSkill[] = [];
  const next = nextStepOf(f.comps);
  const uses = _topUsesFor(f.cid, f.sid);
  evenComps(f.comps, f.overall).forEach(function (c) {
    // Only a competency judged on 3+ pieces is named as what the
    // student can do.
    if (c === next || (c.scores || []).length < STRONGEST_PIECES) return;
    const sk = skillFor(f, c);
    if (
      !sk ||
      out.some(function (x) {
        return x.key === (sk as CbSkillRow).key;
      })
    )
      return;
    out.push({ comp: c, key: sk.key, skill: sk.skill });
  });
  return out
    .map(function (x, i) {
      return { x: x, i: i };
    })
    .sort(function (a, b) {
      return (
        (uses[a.x.key] || 0) - (uses[b.x.key] || 0) || R.wordCount(a.x.skill) - R.wordCount(b.x.skill) || a.i - b.i
      );
    })
    .map(function (p) {
      return p.x;
    });
}

/* "{evenSkill}": the first even skill alone, '' with none. */
export function evenSkillText(f: CbFacts) {
  const xs = evenSkills(f);
  return xs.length ? xs[0].skill : '';
}

/* The student's own highest-marked skill (strengths for a staircase,
   Nov 2): no other route holds (strongest, a tie at the top, even
   results), and two or more competencies are judged on 3+ scored pieces
   (one skill is not a pattern). The competencies at the highest
   proficiency among the judged ones, as it prints (tenths), the next
   step's left out; report order. [] otherwise. A fact about the student's
   own work, never a ranking against anyone else and never "strongest"
   (the frames say what the work shows in that skill at its proficiency
   word, `when.highestWord`). */
function highestOf(comps: CbComp[] | undefined, overall: number) {
  if (strongestOf(comps).length || topTieOf(comps).length || evenComps(comps, overall).length) return [];
  const judged = (comps || []).filter(function (c) {
    return c.level > 0 && (c.scores || []).length >= STRONGEST_PIECES;
  });
  if (judged.length < 2) return [];
  const next = nextStepOf(comps);
  const pool = judged.filter(function (c) {
    return c !== next;
  });
  if (!pool.length) return [];
  const top = Math.max.apply(
    null,
    pool.map(function (c) {
      return tenths(c.level);
    }),
  );
  return pool.filter(function (c) {
    return tenths(c.level) === top;
  });
}

/* The highest-marked competencies (highestOf) as skills from the table,
   one per skill key and never the next step's skill, [{ comp, key, skill,
   word }], word the competency's own proficiency word. As for a tie
   (topSkillOf), the skill named for the fewest classmates this session
   comes first, then the shortest wording, then report order. A frame too
   long with the first skill takes the next with the same word (ctxFor). */
/** @type {(f: CbFacts) => CbSkill[]} */
export function highestSkills(f: CbFacts): CbSkill[] {
  const next = nextSkillOf(f);
  const uses = _topUsesFor(f.cid, f.sid);
  const out: CbSkill[] = [];
  highestOf(f.comps, f.overall).forEach(function (c) {
    const sk = skillFor(f, c);
    if (
      !sk ||
      (next && next.key === sk.key) ||
      out.some(function (x) {
        return x.key === (sk as CbSkillRow).key;
      })
    )
      return;
    out.push({ comp: c, key: sk.key, skill: sk.skill, word: word(c.level) });
  });
  return out
    .map(function (x, i) {
      return { x: x, i: i };
    })
    .sort(function (a, b) {
      return (
        (uses[a.x.key] || 0) - (uses[b.x.key] || 0) || R.wordCount(a.x.skill) - R.wordCount(b.x.skill) || a.i - b.i
      );
    })
    .map(function (p) {
      return p.x;
    });
}

/* Whether the highest-marked skill is at the top of every competency
   with a level, whatever its piece count: the frames that say "where
   {his} marks are highest" need it (`highestTop`), so a competency
   marked once or twice above it never makes them untrue. */
export function highestIsTop(f: CbFacts, x: CbSkill | undefined) {
  return (
    !!x &&
    !(f.comps || []).some(function (c) {
      return c.level > 0 && tenths(c.level) > tenths(x.comp.level);
    })
  );
}
