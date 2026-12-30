/** A feedback card (data-api/reportFeedback.ts) in the shape the old card's answers were kept in
 * (tests/fixtures/old-answers/report-feedback.json). */
const line = parts => parts.filter(Boolean).join(' | ');

/** With no score a card prints none, and nothing of what it would have been out of. */
function markSaid({ kind, rubric, score, outOf, percent, isComplete }) {
  if (kind === 'rubric') return `rubric: ${rubric.name}`;
  if (isComplete !== null) return isComplete ? 'complete' : 'incomplete';
  return score ? `${score} of ${outOf}, ${percent}` : 'no score';
}

/** One level is chosen at most: its name with the + or −, and its words. */
function rowSaid({ name, levels, plusMinus, comment, wentBeyond }, names) {
  const chosen = levels.flatMap(({ isChosen, words }, at) => (isChosen ? [[names[at], words]] : []));
  if (chosen.length > 1) throw new Error(`${name} has ${chosen.length} levels chosen`);
  const [[level, words] = ['nothing given', '']] = chosen;
  const boxes = levels.flatMap(({ checks }) => checks).map(check => `${check.isTicked ? '✓' : '·'}${check.words}`);
  return line([
    ...[name, [level, plusMinus].filter(Boolean).join(' '), words],
    ...[boxes.join(' '), comment, wentBeyond && `beyond: ${wentBeyond}`],
  ]);
}

export const cardSaid = card => ({
  piece: line([card.id, card.day || 'undated', card.category || 'no category', markSaid(card)]),
  grade: card.grade,
  status: card.status,
  comment: card.comment.join(' / '),
  rows: (card.rubric?.rows ?? []).map(row => rowSaid(row, card.rubric.levels)),
  order: (card.rubric?.levels ?? []).join(', '),
});
