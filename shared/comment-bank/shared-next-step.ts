/* The next step most of a class shares. */
import { facts } from './facts.ts';
import { levelStepOf, nextSkillOf } from './strengths.ts';

/* The next step most of the class shares (Colin, 2026-11-02), for the
   teacher's own closing line: each student's next step at their level
   (levelStepOf, a bank competency) or as the table's skill (nextSkillOf),
   counted across the students. { text, count, total }, or null when no
   step is shared by two or more. opts: { termId, students }. */
export function sharedNextStep(cid: string, opts: CbOpts) {
  var counts: Record<string, number> = {};
  var order: string[] = [];
  var total = 0;
  ((opts && opts.students) || []).forEach(function (st) {
    var f = facts(cid, st, opts.termId as string);
    total++;
    var ls = levelStepOf(f);
    var ns = ls ? null : nextSkillOf(f);
    var text = ls ? ls.text : ns ? ns.skill : '';
    if (!text) return;
    if (!counts[text]) order.push(text);
    counts[text] = (counts[text] || 0) + 1;
  });
  var best = null as string | null;
  order.forEach(function (t) {
    if (!best || counts[t] > counts[best]) best = t;
  });
  if (!best || counts[best] < 2) return null;
  return { text: best, count: counts[best], total: total };
}
