/* The student's pieces, best first, what the best one shows, and what thin evidence can say. */
import { isProficient } from '../../layer/grades/scale.ts';
import { percentText } from '../../layer/grades/words.ts';
import { CommentRealiser as R } from '../comment-realiser.ts';
import { SkillWords } from '../comment-skill-words.ts';
import { reportNoteText } from './best-piece-sentence.ts';
import { workMark } from './overall-words.ts';
import { isSensitive, skillFor } from './skills.ts';
import { nextSkillOf, nextStepOf, progressOf, STRONGEST_PIECES, strengthSkills } from './strengths.ts';
import { evenSkills, highestSkills, topTieSkills } from './top-skills.ts';
import { tenths, word, workTitle } from './words.ts';

/* What a best piece with no teacher note shows (Colin, 2026-11-02; the
   sample voice, Nov 4): the competency the piece scored highest on at
   Proficient or above, even with one mark; on a tie the strongest
   competency, then report order. Never a skill the comment names
   elsewhere (the next step, a tentative next step, progress), by key.
   Named by its skill phrase (skillFor: the bank's, else the table's),
   else by its own label in plain words (plainLabel). { comp, key, skill }
   or { comp, key, label }; null with a note, which says what the piece
   shows itself, or when no competency qualifies. */
const PIECE_SKILL_WORDS = 11;

/** @type {(f: CbFacts, w: CbWork | null | undefined) => CbPieceSkill | null} */
export function bestPieceSkillOf(f: CbFacts, w: CbWork | null | undefined): CbPieceSkill | null {
  if (!w || reportNoteText(w.note)) return null;
  const taken: Record<string, boolean> = {};
  [nextSkillOf(f), tentSkillOf(f), progressOf(f)]
    .concat(strengthSkills(f), topTieSkills(f), evenSkills(f), highestSkills(f))
    .forEach(function (x) {
      if (x) taken[x.key] = true;
    });
  const strong = strengthSkills(f)[0];
  let pick = null as CbPieceSkill | null;
  let pickV = 0;
  (f.comps || []).forEach(function (c: CbComp) {
    const sc = (c.scores || []).find(function (x: CbScore) {
      return x.id === w.id;
    });
    if (!sc || !isProficient(Number(sc.v)) || isSensitive(c)) return;
    const sk = skillFor(f, c);
    const key = sk ? sk.key : 'label:' + c.id;
    if (taken[key]) return;
    const v = Number(sc.v);
    const better = !pick || v > pickV || (v === pickV && strong && strong.comp === c && pick.comp !== c);
    if (!better) return;
    if (sk && R.wordCount(sk.skill) <= PIECE_SKILL_WORDS) pick = { comp: c, key: key, skill: sk.skill };
    else if (sk && c.bankId) return;
    else {
      // The label only for a competency with no wording of its own (a
      // class not linked to the bank): "her skill in predictions" reads
      // badly for a linked one whose phrase runs long.
      const label = SkillWords.plainLabel(c.name);
      pick = label ? { comp: c, key: key, label: label } : null;
    }
    pickV = pick ? v : pickV;
  });
  return pick;
}

/* The best piece's title as a comment names it after "her" (the frames
   own it: "her Biodiversity Field Journal"), the lesson number dropped and
   no quotation marks (Colin, Nov 4: "her Thinking It Through: A Changing
   Worldview"). A leading "The", "A" or "An" goes ("her Outsiders Essay");
   a title with its own question mark, exclamation mark or quotation marks
   reads as "her work “…”". '' with no title. */
const TEST_TITLE = /\b(quiz|quizzes|test|tests|exam|check)\b/i;

export function pieceTitle(w: CbWork | null | undefined) {
  const t = w ? workTitle(w.title).replace(/\.+$/, '') : '';
  if (!t) return '';
  if (/[?!“”"]/.test(t)) return 'work ' + R.quoteTitle(t);
  return t.replace(/^(the|a|an)\s+(?=\S)/i, '').replace(/^[a-z]/, function (c: string) {
    return c.toUpperCase();
  });
}

/* Whether a piece is a quiz, test or check by its title: it "scored
   highest", never "is her best piece". */
export function pieceIsTest(w: CbWork | null | undefined) {
  return !!w && TEST_TITLE.test(workTitle(w.title));
}

/* The strength said on its own (Overall), when the best piece shows none:
   the competency with the highest level now, strictly above every other
   (so "highest" holds), of two or more with a level, and not the next
   step's. Named by its skill phrase, else its plain label. { comp, key,
   skill } or { comp, key, label }, or null. */
/** @type {(f: CbFacts) => CbPieceSkill | null} */
export function highestFallbackOf(f: CbFacts): CbPieceSkill | null {
  const xs = (f.comps || [])
    .filter(function (c: CbComp) {
      return c.level > 0;
    })
    .slice()
    .sort(function (a: CbComp, b: CbComp) {
      return tenths(b.level) - tenths(a.level);
    });
  if (xs.length < 2 || !(tenths(xs[0].level) > tenths(xs[1].level))) return null;
  const c = xs[0];
  const step = nextStepOf(f.comps) || (tentSkillOf(f) || {}).comp;
  const named = _namedComp(f, c);
  const piece = _pieceSkill(f);
  if (step === c || (piece && (piece.comp === c || (named && named.key === piece.key)))) return null;
  return named;
}

/* A competency as a strength frame names it: its skill phrase, else its
   plain label. null with neither. */
/** @type {(f: CbFacts, c: CbComp) => CbPieceSkill | null} */
function _namedComp(f: CbFacts, c: CbComp): CbPieceSkill | null {
  if (isSensitive(c)) return null;
  const sk = skillFor(f, c);
  if (sk && R.wordCount(sk.skill) <= PIECE_SKILL_WORDS) return { comp: c, key: sk.key, skill: sk.skill };
  if (sk && c.bankId) return null;
  const label = SkillWords.plainLabel(c.name);
  return label ? { comp: c, key: 'label:' + c.id, label: label } : null;
}

/* What the best piece's sentence names (bestPieceSkillOf), or null. */
/** @type {(f: CbFacts) => CbPieceSkill | null} */
export function _pieceSkill(f: CbFacts): CbPieceSkill | null {
  const top = bestPieceOf(f);
  return top ? bestPieceSkillOf(f, top) : null;
}

/* Another strength, when the gated routes prove none (Colin, Nov 4: a
   strength in every comment): the competency with the highest level at
   Proficient or above (rounded), not the next step's, not the one the
   best piece shows and not the one the highest-competency sentence names.
   Its skill phrase or label. "Is a strength" needs the pieces "strongest"
   does (Colin, 2026-12-31); `pieces` 1 checks a comment saved before that.
   null when none qualifies. */
export function altStrengthOf(f: CbFacts, pieces = STRONGEST_PIECES): CbPieceSkill | null {
  const step = nextStepOf(f.comps) || (tentSkillOf(f) || {}).comp;
  const hi = highestFallbackOf(f);
  const piece = _pieceSkill(f);
  let pick = null as CbPieceSkill | null;
  (f.comps || []).forEach(function (c: CbComp) {
    if (!isProficient(c.level) || (c.scores || []).length < pieces) return;
    if (c === step || (piece && piece.comp === c) || (hi && hi.comp === c)) return;
    const named = _namedComp(f, c);
    // Never the skill another sentence names, by its key.
    if (!named || (piece && named.key === piece.key) || (hi && named.key === hi.key)) return;
    if (!pick || tenths(c.level) > tenths(pick.comp.level)) pick = named;
  });
  return pick;
}

/* The next step when no competency has the 2+ pieces a settled one needs
   (Colin, Nov 4: marks spread thinly): the lowest competency with a
   scored piece, of two or more, said tentatively. Its bank step at its
   level when it came from the bank, else the table's skill; null when
   neither names it (a generic next step stands in). { comp, key, text }. */
/** @type {(f: CbFacts) => CbSkill | null} */
export function tentSkillOf(f: CbFacts): CbSkill | null {
  if (nextStepOf(f.comps)) return null;
  const xs = (f.comps || []).filter(function (c: CbComp) {
    return c.level > 0 && (c.scores || []).length >= 1 && !isSensitive(c);
  });
  if (xs.length < 2) return null;
  const low = xs.reduce(function (m: CbComp, c: CbComp) {
    return tenths(c.level) < tenths(m.level) ? c : m;
  }, xs[0]);
  const sk = skillFor(f, low);
  if (!sk) return null;
  const text = sk.steps ? sk.steps[word(low.level)] || sk.skill : sk.skill;
  return text ? { comp: low, key: sk.key, skill: sk.skill, text: text } : null;
}

/* The skill the comment's next step is about: the settled one, else the
   tentative one. The family line follows it. */
export function stepSkillOf(f: CbFacts) {
  return nextSkillOf(f) || tentSkillOf(f);
}

/* Whether the marks are spread thinly (Colin, Nov 4): three or more
   competencies with a level, most of them on one or two scored pieces.
   { all: every one is, ids } or null. */
/** @type {(f: CbFacts) => { ids: string[], all: boolean } | null} */
export function spreadOf(f: CbFacts): { ids: string[]; all: boolean } | null {
  const xs = (f.comps || []).filter(function (c: CbComp) {
    return c.level > 0;
  });
  const thin = xs.filter(function (c: CbComp) {
    return (c.scores || []).length <= 2;
  });
  if (xs.length < 3 || thin.length * 2 <= xs.length) return null;
  return {
    all: thin.length === xs.length,
    ids: xs.map(function (c: CbComp) {
      return c.id;
    }),
  };
}

/* The work this term, best first: the one rule for "best piece" that the
   comment and At a Glance both read (bestPieceOf). Of the pieces tied at
   the top mark as it prints (markRank), one scored on the strongest
   competency comes first, so the best piece backs up the strength (Colin,
   2026-11-02); then the higher mark, then the most recent. Only the
   "strongest" gate counts: a tie at the top names its skill by rotation
   across classmates (topSkillOf), which would move the best piece between
   sessions and flag approved comments as changed. */
/* A piece's mark as the report prints it, to rank pieces: in a Letter or
   Both class its % (points work's own, other work its level's), so 82% is
   below 85% though both are Proficient (Colin, 2026-12-31); else its level
   in tenths. */
export function markRank(f: CbFacts, w: CbWork) {
  if (f.grade && f.grade.mode !== 'proficiency') {
    const printed = w.pct != null ? percentText(w.pct) : workMark(f, w);
    const pct = /([\d.]+)%/.exec(printed);
    if (pct) return Number(pct[1]);
  }
  return tenths(w.v);
}

export function _maxMark(f: CbFacts) {
  return (f.work || []).reduce(function (m, w) {
    return Math.max(m, markRank(f, w));
  }, -Infinity);
}

/** @type {(f: CbFacts) => CbWork[]} */
export function bestOrderOf(f: CbFacts): CbWork[] {
  const picked = f.bestPickId
    ? (f.work || []).find(function (w: CbWork) {
        return w.id === f.bestPickId;
      })
    : null;
  const rest = bestOrderRest(f);
  return picked
    ? [picked].concat(
        rest.filter(function (w) {
          return w !== picked;
        }),
      )
    : rest;
}

function bestOrderRest(f: CbFacts) {
  const strongSk = strengthSkills(f)[0];
  const strongComp = strongSk ? strongSk.comp : null;
  const onStrength = function (w: CbWork) {
    return strongComp &&
      (strongComp.scores || []).some(function (s) {
        return s.id === w.id;
      })
      ? 1
      : 0;
  };
  return (f.work || []).slice().sort(function (a, b) {
    return (
      markRank(f, b) - markRank(f, a) || onStrength(b) - onStrength(a) || b.v - a.v || String(b.d).localeCompare(a.d)
    );
  });
}

/* The best piece this term (bestOrderOf), or null with no scored work. */
/** @type {(f: CbFacts) => CbWork | null} */
function bestPieceOf(f: CbFacts): CbWork | null {
  return bestOrderOf(f)[0] || null;
}
