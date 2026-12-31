/* What has to be true of a student's grade and skills for a sentence to say so. */
import { isProficient } from '../../layer/grades/scale.ts';
import { CommentRealiser as R } from '../comment-realiser.ts';
import { _setLevel } from './course-sets.ts';
import { gradeOf, gradeSlots } from './grade.ts';
import { _byId, _has, _ids } from './lookups.ts';
import { evidenceOf } from './overall-words.ts';
import { altStrengthOf, highestFallbackOf, spreadOf } from './pieces.ts';
import { setEntry, skillFor } from './skills.ts';
import { angleFacts } from './story.ts';
import {
  STRONGEST_PIECES,
  climbed,
  improvedComp,
  progressOf,
  strengthNowOf,
  strengthSkills,
  strengthText,
  strengthsText,
  strongestOf,
} from './strengths.ts';
import { evenComps, highestIsTop, highestSkills, topTieOf } from './top-skills.ts';
import { NUM, tenths, word } from './words.ts';

const _article = R.aOrAn;
export function _maxTenths<T>(xs: T[], key: keyof T) {
  return xs.reduce(function (m, x) {
    return Math.max(m, tenths(x[key]));
  }, -Infinity);
}

function _setClaim(pv: CbProv, f: CbFacts, prefix: string, want: (c: CbComp, e: CbSetEntry) => string | null) {
  const slot = Object.keys(pv.values || {}).find(function (k) {
    return k.indexOf(prefix) === 0;
  });
  if (!slot) return false;
  const c = _byId(f.comps, slot.slice(prefix.length));
  const e = c && c.bankId ? setEntry(c.bankId) : null;
  if (!e) return false;
  const w = want(c as CbComp, e);
  return !!w && pv.values[slot] === w;
}

export const SKILL_CLAIMS: Record<string, (pv: CbProv, f: CbFacts, ctx: CbCtx) => boolean> = {
  // The overall standing: the letter, the proficiency word, or what the
  // work shows overall.
  grade: function (pv, f) {
    const v = pv.values;
    const now = f.overall > 0 ? word(f.overall) : '';
    const checks = [];
    if (_has(pv, 'letterStanding')) checks.push(!!f.letter && v.letterStanding === f.letter);
    if (_has(pv, 'standing')) checks.push(!!now && f.standing === now && v.standing === _article(now) + ' level');
    if (_has(pv, 'when.standing')) checks.push(!!now && f.standing === now && v['when.standing'] === now);
    if (_has(pv, 'evidence')) checks.push(!!v.evidence && v.evidence === evidenceOf(f));
    // The proficiency word alone, in a teacher's own sentence (plan PR 10).
    if (_has(pv, 'standingWord')) checks.push(!!now && f.standing === now && v.standingWord === now);
    // The grade sentence: the kind it was written for (the letter, C-,
    // close to the next letter, the proficiency word) and each grade
    // slot, against gradeOf on the facts.
    const gr = gradeOf(f);
    if (_has(pv, 'when.grade')) checks.push(!!gr && v['when.grade'] === gr.kind);
    const want = gradeSlots(gr);
    Object.keys(want).forEach(function (k) {
      if (_has(pv, k)) checks.push(!!gr && !!want[k] && v[k] === want[k]);
    });
    return checks.length > 0 && checks.every(Boolean);
  },
  // Results are even: every competency with a start and now is at the
  // same proficiency word now.
  even: function (pv, f) {
    const withLevels = f.comps.filter(function (c) {
      return c.start > 0 && c.now > 0;
    });
    const named = _ids(pv, 'even', 'comp');
    return (
      withLevels.length > 1 &&
      named.length === withLevels.length &&
      withLevels.every(function (c) {
        return named.indexOf(String(c.id)) >= 0 && word(c.now) === word(withLevels[0].now);
      })
    );
  },
  // The strongest competencies, or the one the student feels strongest in
  // when the sentence says the work agrees: each past the "strongest"
  // gate (strongestOf).
  // A strengths slot must also be the skill wording from the table for
  // those competencies (strengthsText), never a bare competency label.
  strength: function (pv, f) {
    const v = pv.values || {};
    const ids = _ids(pv, 'strengths', 'comp')
      .concat(_ids(pv, 'strength', 'comp'))
      .concat(_ids(pv, 'strongSkill', 'comp'))
      .concat(_ids(pv, 'strengthNow', 'comp'))
      .concat(_ids(pv, 'selfStrong', 'confidence'));
    // The first strength at its level now (`when.strengthWord`): still the
    // same competency, phrase and level word.
    if (_has(pv, 'strengthNow') || _has(pv, 'when.strengthWord')) {
      const sn = strengthNowOf(f);
      if (
        !sn ||
        (_has(pv, 'strengthNow') &&
          (v.strengthNow !== sn.skill || _ids(pv, 'strengthNow', 'comp')[0] !== String(sn.comp.id))) ||
        (_has(pv, 'when.strengthWord') && v['when.strengthWord'] !== sn.word)
      )
        return false;
    }
    // A frame for one skill (`when.strongSkill`): the first strength is
    // still that skill, from the same competency.
    if (_has(pv, 'when.strongSkill')) {
      const first = strengthSkills(f)[0];
      if (
        !first ||
        first.key !== v['when.strongSkill'] ||
        (_has(pv, 'strongSkill') &&
          (v.strongSkill !== first.key || _ids(pv, 'strongSkill', 'comp')[0] !== String(first.comp.id)))
      )
        return false;
    }
    const gated = strongestOf(f.comps).map(function (c) {
      return String(c.id);
    });
    // A frame for a strength, not the strongest (`when.topSkill`): the
    // competency behind it is the strongest or one of a tie at the top
    // (topTieOf), now, and the key is the table's skill for it. Which of
    // the tie was named is a choice (topSkillOf), not a fact, so a
    // classmate's draft does not make the sentence stale.
    const tops = _ids(pv, 'topSkill', 'comp');
    if (_has(pv, 'when.topSkill')) {
      const tc = (tops.length ? _byId(f.comps, tops[0]) : null) as CbComp;
      const tsk = skillFor(f, tc);
      const tied = topTieOf(f.comps).map(function (c) {
        return String(c.id);
      });
      if (
        !tsk ||
        tsk.key !== v['when.topSkill'] ||
        (_has(pv, 'topSkill') && v.topSkill !== tsk.key) ||
        (gated.indexOf(String(tc.id)) < 0 && tied.indexOf(String(tc.id)) < 0)
      )
        return false;
    } else if (tops.length) return false;
    // A frame for the student's own highest-marked skill (highestSkills):
    // no other route holds, the competency behind it is at the highest
    // proficiency among the judged ones and not the next step, the skill
    // is the table's wording for it, the proficiency word bound is its
    // own, and "highest" over every competency still holds where the
    // frame needs it (highestTop). Which of a tie was named is a choice,
    // not a fact.
    const highs = _ids(pv, 'highestSkill', 'comp');
    if (highs.length || _has(pv, 'when.highestSkill') || _has(pv, 'when.highestWord')) {
      const hx = highs.length
        ? highestSkills(f).find(function (x) {
            return String(x.comp.id) === highs[0];
          })
        : null;
      if (
        !hx ||
        (_has(pv, 'highestSkill') && v.highestSkill !== hx.skill) ||
        (_has(pv, 'when.highestSkill') && v['when.highestSkill'] !== hx.key) ||
        (_has(pv, 'when.highestWord') && v['when.highestWord'] !== hx.word) ||
        (_has(pv, 'highestTop') && !highestIsTop(f, hx))
      )
        return false;
    }
    const labels = (f.comps || []).map(function (c) {
      return String(c.name || '');
    });
    const wording = function (k: string, wants: string[]) {
      return !_has(pv, k) || (!!v[k] && wants.indexOf(v[k] as string) >= 0 && labels.indexOf(v[k] as string) < 0);
    };
    return (
      ids.length + tops.length + highs.length > 0 &&
      ids.every(function (id) {
        return gated.indexOf(String(id)) >= 0;
      }) &&
      // {strengths} holds both skills, or the strongest alone when two
      // would run the sentence past 20 words (ctxFor).
      wording('strengths', [strengthsText(f), strengthText(f)]) &&
      wording('strength', [strengthText(f)])
    );
  },
  // Even results (evenComps): nothing past the "strongest" gate and every
  // judged competency within half a step, now; the competencies named
  // are those; the skill is the table's wording for one of them (evenSkills);
  // the proficiency word, bound or printed, is the overall one, which every
  // even competency rounds to (printed only where the class shows it,
  // f.standing).
  evenResults: function (pv, f) {
    const v = pv.values || {};
    const ev = evenComps(f.comps, f.overall);
    if (!ev.length) return false;
    const ids = ev.map(function (c) {
      return String(c.id);
    });
    const among = function (slot: string) {
      const named = _ids(pv, slot, 'comp');
      return (
        named.length > 0 &&
        named.every(function (id) {
          return ids.indexOf(id) >= 0;
        })
      );
    };
    const checks = [];
    if (_has(pv, 'evenResults'))
      checks.push(_ids(pv, 'evenResults', 'comp').length === ids.length && among('evenResults'));
    // The skill named is a choice (evenSkills), not a fact: any even
    // competency on 3+ pieces, in the table's wording for it, holds.
    if (_has(pv, 'evenSkill')) {
      const ec = _byId(f.comps, _ids(pv, 'evenSkill', 'comp')[0]) as CbComp;
      const esk = skillFor(f, ec);
      checks.push(
        among('evenSkill') &&
          !!esk &&
          (ec.scores || []).length >= STRONGEST_PIECES &&
          !!v.evenSkill &&
          v.evenSkill === esk.skill,
      );
    }
    const now = f.overall > 0 ? word(f.overall) : '';
    if (_has(pv, 'when.evenWord')) checks.push(!!now && v['when.evenWord'] === now);
    if (_has(pv, 'evenWord')) checks.push(!!now && !!f.standing && f.standing === now && v.evenWord === now);
    return checks.length > 0 && checks.every(Boolean);
  },
  // The strength said on its own (highestFallbackOf): the same
  // competency, strictly highest now, in its phrase or plain label.
  highest: function (pv, f) {
    const h = highestFallbackOf(f);
    const slot = _has(pv, 'hiSkill') ? 'hiSkill' : _has(pv, 'hiComp') ? 'hiComp' : '';
    if (!h || !slot || _ids(pv, slot, 'comp')[0] !== String(h.comp.id)) return false;
    return pv.values[slot] === (slot === 'hiSkill' ? h.skill : h.label);
  },
  // A course set's strength sentence: the competency is from that set,
  // not a sensitive one, and at Proficient or above now.
  setStrength: function (pv, f) {
    return _setClaim(pv, f, 'sets_', function (c, e) {
      return isProficient(c.level) ? e.key : null;
    });
  },
  // Its next-step sentence: the same set, at the level the competency is
  // at now.
  setNext: function (pv, f) {
    return _setClaim(pv, f, 'setn_', function (c, e) {
      return _setLevel(c) ? e.key + '|' + _setLevel(c) : null;
    });
  },
  // Its home line: the same set, which has one.
  setHome: function (pv, f) {
    return _setClaim(pv, f, 'seth_', function (c, e) {
      return e.home && !e.sensitive ? e.key : null;
    });
  },
  // Another skill at Proficient or above (altStrengthOf): the same
  // competency, still there, in its phrase or label. One saved while a
  // single piece was enough still holds.
  altStrength: function (pv, f) {
    const slot = _has(pv, 'altSkill') ? 'altSkill' : _has(pv, 'altComp') ? 'altComp' : '';
    return [altStrengthOf(f), altStrengthOf(f, 1)].some(function (a) {
      if (!a || !slot || _ids(pv, slot, 'comp')[0] !== String(a.comp.id)) return false;
      return pv.values[slot] === (slot === 'altSkill' ? a.skill : a.label);
    });
  },
  // The marks spread thinly (spreadOf): three or more competencies with a
  // level, most on one or two scored pieces (every one, for spreadAll).
  spread: function (pv, f) {
    const sp = spreadOf(f);
    if (!sp || !_has(pv, 'spread')) return false;
    if (_ids(pv, 'spread', 'comp').length !== sp.ids.length) return false;
    return !_has(pv, 'spreadAll') || sp.all;
  },
  // Competencies to build: each below the highest now.
  growthArea: function (pv, f) {
    const ids = _ids(pv, 'growthAreas', 'comp')
      .concat(_ids(pv, 'focusLow', 'comp'))
      .concat(_ids(pv, 'selfLow', 'confidence'));
    const top = _maxTenths(f.comps, 'level');
    return (
      ids.length > 0 &&
      ids.every(function (id) {
        const c = _byId(f.comps, id);
        return !!c && tenths(c.level) < top;
      })
    );
  },
  // A competency that rose: past the "improved" gate (improvedComp).
  improved: function (pv, f) {
    const checks = [];
    const ids = _ids(pv, 'rise', 'comp');
    if (ids.length)
      checks.push(
        ids.every(function (id) {
          return improvedComp(_byId(f.comps, id));
        }),
      );
    // The marks climbed over the term (the climb story): the scored
    // pieces' % past the "improved" gate (climbed).
    if (_has(pv, 'climb')) checks.push(climbed((f.grade && (f.grade.termPieces || f.grade.pieces)) || []));
    // Progress in levels: the same competency, climb and phrase (progressOf).
    if (_has(pv, 'progressSkill')) {
      const pg = progressOf(f);
      checks.push(
        !!pg &&
          _ids(pv, 'progressSkill', 'comp')[0] === String(pg.comp.id) &&
          pv.values.progressSkill === pg.skill &&
          (!_has(pv, 'progressFrom') || pv.values.progressFrom === pg.from) &&
          (!_has(pv, 'progressTo') || pv.values.progressTo === pg.to),
      );
    }
    return checks.length > 0 && checks.every(Boolean);
  },
  // Joined the class two weeks or more after it began, this term (the
  // newcomer story, angleFacts).
  newcomer: function (pv, f) {
    return _has(pv, 'newcomer') && angleFacts(f, {}).joinedLate;
  },
  // Strong in one skill (past the "strongest" gate) and a full
  // proficiency lower in another on three or more pieces (the split
  // story, angleFacts).
  split: function (pv, f) {
    return _has(pv, 'split') && angleFacts(f, {}).split;
  },
  slipped: function (pv, f) {
    const checks = [];
    _ids(pv, 'fall', 'comp').forEach(function (id) {
      const c = _byId(f.comps, id);
      checks.push(!!c && c.start > 0 && c.now > 0 && tenths(c.now) < tenths(c.start));
    });
    if (_has(pv, 'fellCount')) {
      const fell = f.comps.filter(function (c) {
        return c.start > 0 && c.now > 0 && word(c.start) === 'Extending' && word(c.now) === 'Proficient';
      });
      checks.push(fell.length > 1 && pv.values.fellCount === (NUM[fell.length] || String(fell.length)));
    }
    return checks.length > 0 && checks.every(Boolean);
  },
};
