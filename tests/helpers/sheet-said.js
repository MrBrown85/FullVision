/** A printed rubric or score sheet (data-api/rubricSheets.ts) in the shape the old sheet's answers were kept in
 * (tests/fixtures/old-answers/rubric-sheets.json). What a sheet has none of is left out. */
const line = parts => parts.filter(Boolean).join(' | ');

const rowSaid = ({ id, given, cells, comment, beyond, codes }) => {
  const boxes = [...cells].sort((a, b) => a.key - b.key).flatMap(({ ticks }) => ticks);
  return line([
    ...[id, given || 'nothing given', boxes.map(({ words, isOn }) => `${isOn ? '✓' : '·'}${words}`).join(' ')],
    ...[comment, beyond && `beyond: ${beyond}`, codes.length && `about ${codes.join(', ')}`],
  ]);
};

export const sheetSaid = ({ student, mark, status, feedback, rows }) => ({
  student,
  mark: line([mark?.text, mark?.word]) || 'none',
  ...(status && { status }),
  ...(feedback && { feedback }),
  ...(rows.length && { rows: rows.map(rowSaid) }),
});
