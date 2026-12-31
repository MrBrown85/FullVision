/* Which comment a student gets: the usual one, Insufficient Evidence, Language Goals or IEP goals. */
import { isUnderPass } from '../../layer/grades/scale.ts';
import { _missingCount } from './not-handed-in.ts';

/* Whether the student is on the IE path with work that has no mark yet:
   that work is part of the IE problem, so no on-time claim may stand
   beside it unless the teacher rated Completes Work. */
export function _unmarkedIe(f: CbFacts) {
  if (!f || reportPath(f) !== 'ie') return false;
  const m = (f.grade && f.grade.marked) || {};
  return m.all > 0 && (m.mine || 0) < m.all;
}

/* The teacher may choose IE when the student has marks on fewer than half
   the work the class has marks on (a Letter or Both class, grades 10–12). */
export function ieOffered(f: CbFacts) {
  const g = (f && f.grade) || {};
  const m = g.marked || {};
  return g.ieAllowed !== false && (g.mode === 'letter' || g.mode === 'both') && m.all > 0 && m.mine * 2 < m.all;
}

/* The goals the student can be assessed against instead of a letter: an
   ELL designation offers language goals, an IEP designation IEP goals.
   Only where there is a letter to replace (a Letter or Both class). */
export function goalsOffered(f: CbFacts) {
  const g = (f && f.grade) || {};
  if (g.mode !== 'letter' && g.mode !== 'both') return [];
  const out = [];
  if (g.ell) out.push('language_goals');
  if (g.iep) out.push('iep_goals');
  return out;
}

/* The path the comment takes: 'language_goals' or 'iep_goals' when the
   teacher chose goals; 'ie' when the teacher chose IE, or the mark is
   IE (under 50% before the course ends); '' for the grade sentence. */
export function reportPath(f: CbFacts) {
  const g = (f && f.grade) || {};
  if (g.mode !== 'letter' && g.mode !== 'both') return '';
  if (g.basis === 'language_goals' || g.basis === 'iep_goals') return g.basis;
  if (g.ieAllowed !== false && (g.basis === 'ie' || g.letter === 'IE')) return 'ie';
  return '';
}

/* Where an IE comes from: 'teacher' (the stored choice) or 'calc'. */
export function ieSource(f: CbFacts) {
  return reportPath(f) !== 'ie' ? '' : f.grade.basis === 'ie' ? 'teacher' : 'calc';
}

/* What an IE comment names as the problem: work labelled Missing first,
   then marks on less of the work than the class has ('noMarks' with
   none), then a mark under 50%. '' when none of these holds. */
export function ieProblemOf(f: CbFacts) {
  if (reportPath(f) !== 'ie') return '';
  if (_missingCount(f) > 0) return 'missing';
  const m = (f.grade && f.grade.marked) || {};
  if (m.all > 0 && !m.mine) return 'noMarks';
  if (m.all > 0 && m.mine < m.all) return 'marks';
  if (f.grade.pct != null && isUnderPass(Number(f.grade.pct))) return 'low';
  return '';
}
