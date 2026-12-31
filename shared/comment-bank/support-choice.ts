/* The support line that fits a student. */
import { HABITS } from './habits.ts';
import { SKILLS } from './skill-table.ts';
import { nextSkillOf } from './strengths.ts';

/* What a support line fits for this student: the next step's skill when
   the line names it, else a habit rated Sometimes or Rarely that it
   names; null when neither. */
export function supportFit(line: { fits?: string[] } | null | undefined, f: CbFacts, habits: Record<string, number>) {
  const fits = (line && line.fits) || [];
  const next = nextSkillOf(f);
  if (next && fits.indexOf(next.key) >= 0) return next.key;
  return (
    fits.find(function (k) {
      return habits && (habits[k] === 1 || habits[k] === 2);
    }) || null
  );
}

/* A skill or habit key in words: the student's own competency for the
   next step's skill, else the table's name, else the habit's. */
export function fitName(key: string, f: CbFacts) {
  const next = nextSkillOf(f);
  if (next && next.key === key) return next.comp.name;
  const row = (SKILLS[f.family] || []).find(function (r) {
    return r.key === key;
  });
  if (row) return row.name;
  const h = HABITS.find(function (x) {
    return x.key === key;
  });
  return h ? h.name : '';
}

/* The support line in this student's comment: their own pick for this
   report, else the class's ticked line that fits them (supportFit). null
   when none is ticked, none fits, or the teacher left the sentence out
   for this student. { line, fit, mine }. */
export function supportChoice(f: CbFacts, habits: Record<string, number>) {
  const cl = (f && f.classLines) || {};
  const lines = cl.support || [];
  if (cl.pick === 'none') return null;
  const mine = cl.pick
    ? lines.find(function (l) {
        return l.id === cl.pick;
      })
    : null;
  if (mine) return { line: mine, fit: supportFit(mine, f, habits), mine: true };
  if (!lines.length) return null;
  const fitted = lines
    .map(function (l) {
      return { line: l, fit: supportFit(l, f, habits) };
    })
    .filter(function (x) {
      return x.fit;
    });
  const next = nextSkillOf(f);
  const bySkill = fitted.find(function (x) {
    return next && x.fit === next.key;
  });
  // No ticked line fits this student: the sentence is left out (the
  // Support row shows "Choose…"), never the first ticked line.
  const pick = bySkill || fitted[0] || null;
  return pick ? { line: pick.line, fit: pick.fit, mine: false } : null;
}
