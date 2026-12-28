// A piece's rubric, and the comments kept on it, for the comments on writing.
import { first, levelName, pieceOf, studentOf } from './parts.mjs';

/** The piece's own rubric, when it is scored by level. */
export function rubricOf(cid, a) {
  if (!a || !a.rubricId || isPointsScored(a) || isCompletionScored(a)) return null;
  return getRubricById(cid, a.rubricId) || null;
}
const sixOf = rubric => (RubricScale.has(rubric) ? rubric : null);
const critOf = (cid, a, id) => ((rubricOf(cid, a) || {}).criteria || []).find(c => c.id === id) || null;

/** The rubric's kept comments for a criterion, or for the whole piece, filled with the student's name, most used first. */
export function bank(cid, aid, sid, critId) {
  const a = pieceOf(cid, aid);
  const name = first(studentOf(cid, sid));
  const crit = critId ? critOf(cid, a, critId) : null;
  const used = crit ? RubricComments.uses(cid, a.rubricId, crit) : a.rubricId ? RubricComments.overallUses(cid, a.rubricId) : {};
  const kept = crit
    ? RubricComments.all(crit).map(c => ({ text: c.text, level: c.level, uses: used[c.level + '|' + c.text] || 0 }))
    : ((getRubricById(cid, a.rubricId) || {}).overallComments || []).map(t => ({ text: t, level: 0, uses: used[t] || 0 }));
  const six = crit && sixOf(rubricOf(cid, a));
  return kept
    .sort((x, y) => y.uses - x.uses)
    .map(c => ({
      text: RubricComments.fill(c.text, name),
      label: crit ? (six ? RubricScale.label(six, c.level) : levelName(c.level)) + ' · ' + crit.name : 'Overall',
      tone: six ? RubricScale.tone(six, c.level) : c.level,
    }));
}
