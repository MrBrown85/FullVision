/* What the grade sentence says. */
import { _median } from './lookups.ts';
import { reportPath } from './report-path.ts';
import { aOrAn } from './words.ts';

/* The standing words of the Letter Grades Order (M192/94). IE and F have
   none, so they get no grade sentence here. */
export const STANDING: Record<string, string> = {
  A: 'excellent',
  B: 'very good',
  'C+': 'good',
  C: 'satisfactory',
  'C-': 'minimally acceptable',
};

/* "Close to" the next letter: at most this many points below its band,
   with at least this many scored pieces. */
const CLOSE_POINTS = 2;

const CLOSE_PIECES = 6;

/* Whether the marks are going down: the scored pieces in date order, and
   the median % of the latest third below the median of the earliest
   third. Fewer than three pieces show no trend. */
function trendingDown(pieces: CbPiece[] | undefined) {
  const xs = (pieces || []).slice().sort(function (a, b) {
    return String(a.d).localeCompare(String(b.d));
  });
  const n = Math.floor(xs.length / 3);
  if (n < 1) return false;
  const pct = function (p: CbPiece) {
    return Number(p.pct);
  };
  return _median(xs.slice(-n).map(pct)) < _median(xs.slice(0, n).map(pct));
}

/* The next letter up when the student is close to it: { letter, min,
   gap }, or null. Only upward, only within CLOSE_POINTS of the band, with
   CLOSE_PIECES or more scored pieces and no downward trend. */
export function closeTo(g: CbGrade) {
  const nx = g && g.next;
  if (!nx || g.pct == null) return null;
  const gap = Math.round((nx.min - Number(g.pct)) * 10) / 10;
  if (!(gap > 0) || gap > CLOSE_POINTS) return null;
  if ((g.pieces || []).length < CLOSE_PIECES || trendingDown(g.pieces)) return null;
  return { letter: nx.letter, min: nx.min, gap: gap };
}

/* What the grade sentence says, from the facts: { kind, letter,
   standing, next } in a Letter or Both class, { kind: 'proficiency',
   word } in a Proficiency class, { kind: 'ie' } on the IE path, {
   kind: 'languageGoals' | 'iepGoals' } when the teacher chose goals, or
   null when there is no grade sentence (no marks yet, or F). kind picks
   the bank sentence: letter, letterClose, cminus, cminusClose,
   proficiency, ie, languageGoals, iepGoals. */
/** @type {(f: CbFacts) => CbGradeSay | null} */
export function gradeOf(f: CbFacts): CbGradeSay | null {
  const g = (f && f.grade) || {};
  const path = reportPath(f);
  if (path === 'ie') return { kind: 'ie' };
  if (path === 'language_goals') return { kind: 'languageGoals' };
  if (path === 'iep_goals') return { kind: 'iepGoals' };
  if (g.mode === 'proficiency') return f.standing ? { kind: 'proficiency', word: f.standing } : null;
  if (g.mode !== 'letter' && g.mode !== 'both') return null;
  const standing = g.letter && STANDING[g.letter];
  if (!standing) return null;
  const close = closeTo(g);
  return {
    kind: (g.letter === 'C-' ? 'cminus' : 'letter') + (close ? 'Close' : ''),
    letter: g.letter as string,
    standing: standing,
    next: close ? close.letter : '',
  };
}

/* The grade sentence's slot values for a gradeOf result. */
/** @type {(gr: CbGradeSay | null) => Record<string, string>} */
export function gradeSlots(gr: CbGradeSay | null): Record<string, string> {
  return {
    gradeLetter: gr && gr.letter ? aOrAn(gr.letter) : '',
    gradeStanding: (gr && gr.standing) || '',
    gradeNext: gr && gr.next ? aOrAn(gr.next) : '',
    gradeWord: (gr && gr.word) || '',
  };
}
