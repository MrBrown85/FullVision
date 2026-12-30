/** A Grades sheet (features/grades-print/model/sheet.ts) in the shape the old sheet's answers were kept in
 * (tests/fixtures/old-answers/printed-grades.json): each row's cells put back together from every page across. For a class
 * whose students fit on one page down. A box with no title only fills the page. */
const line = parts => parts.join(' | ');

const cellSaid = ({ lines, isLate }) => lines.join(' · ') + (isLate ? ' (late)' : '');

export function gradesSaid({ pages, key }) {
  const columns = pages.flatMap(({ heads }) => heads.filter(({ title, isFinal }) => title.length && !isFinal));
  const rowSaid = id => {
    const cells = pages.flatMap(({ heads, rows }) => {
      const row = rows.find(each => each.id === id);
      return heads.map((head, at) => ({ ...head, said: cellSaid(row.cells[at]) }));
    });
    return {
      scores: line(cells.filter(({ title, isFinal }) => title.length && !isFinal).map(({ said }) => said)),
      final: cells.find(({ isFinal }) => isFinal)?.said ?? 'not printed',
    };
  };
  const students = pages[0].rows.filter(({ kind }) => kind === 'student');
  return {
    columns: line(columns.map(({ title }) => title.join(' '))),
    students: Object.fromEntries(students.map(({ id, name }) => [name, rowSaid(id)])),
    average: rowSaid('average'),
    key: key.replace('Key: ', ''),
  };
}
