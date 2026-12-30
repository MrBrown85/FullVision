/** The parts of a new report (features/print-reports/model/parts.ts) in the shape the old report's answers were kept in
 * (tests/fixtures/old-answers/report-cards.json): one line of text for each row it prints. */
const line = cells => cells.join(' | ');

const categoryLine = ({ name, weight, assessments, grade }) =>
  line([name, ...(weight ? [weight] : []), `${assessments}`, grade]);

function standingLines({ hasChange, hasPieces, beforeTitle, overall, groups }) {
  const row = ({ name, count, before, now, change, pieces }) =>
    line([
      ...[[name, count].filter(Boolean).join(' · '), before, now],
      ...[...(hasChange ? [change] : []), ...(hasPieces ? [`${pieces}`] : [])],
    ]);
  return {
    before: beforeTitle,
    overall: overall && row(overall),
    competencies: groups.flatMap(({ heading, rows }) => [...(heading ? [`# ${heading}`] : []), ...rows.map(row)]),
  };
}

/** Missing Work's lines name no piece, as they can't be left off. */
const workLines = ({ title, groups }) =>
  groups.flatMap(({ heading, grade, rows }) => [
    ...(heading ? [`# ${[heading, grade].filter(Boolean).join(' / ')}`] : []),
    ...rows.map(({ id, status, cells }) =>
      line([title === 'Missing Work' ? '-' : id, ...(status === 'missing' ? ['missing'] : []), ...cells]),
    ),
  ]);

export const printed = ({ letterhead, courseGrade, categories, competencies, facts, assessments }) => ({
  name: letterhead.name,
  courseGrade: courseGrade.grade,
  categories: (categories?.rows ?? []).map(categoryLine),
  ...(competencies && standingLines(competencies)),
  lines: facts.map(({ title, words }) => `${title} ${words}`),
  work: assessments ? workLines(assessments) : [],
});
