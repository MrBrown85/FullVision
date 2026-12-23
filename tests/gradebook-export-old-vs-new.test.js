/**
 * The new Gradebook's Export (features/gradebook/model/exportFile.ts) against today's (teacher/gradebook-csv.ts) on the
 * same class: the same text, byte for byte, and the same file name. It goes when the old page does.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportFile } from '../features/gradebook/model/exportFile.ts';
import { appScript } from './helpers/app-source.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { click, mount, unmount } from './helpers/gradebook-dom.js';
import { CID, openClass, signIn } from './helpers/signed-in-class.js';

beforeAll(() => {
  for (const file of ['shared/seed-data.js', 'teacher/gradebook-csv.ts'])
    runInThisContext(appScript(file), { filename: file });
});
afterEach(() => {
  unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** What today's ⋯ › Export saves. */
function today() {
  const link = { click() {} };
  let text = '';
  const keep = function (parts) {
    text = parts.join('');
  };
  vi.stubGlobal('Blob', keep);
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:csv');
  vi.spyOn(URL, 'revokeObjectURL').mockReturnValue();
  const make = document.createElement;
  document.createElement = tag => (tag === 'a' ? link : make(tag));
  click(document.querySelector('[data-action="exportScoresCSV"]'));
  document.createElement = make;
  return { name: link.download, text };
}

const cellsOf = text => text.split('\n').map(line => line.slice(1, -1).split('","'));

describe('Demo Mode’s class', () => {
  const cid = 'sci8';
  const wasDemo = window.isDemoMode;
  afterEach(() => (window.isDemoMode = wasDemo));

  const open = more =>
    mount(
      () => {
        window.isDemoMode = () => true;
        Object.keys(COURSES).forEach(id => _clearCourseLocalState(id));
        CURRICULUM_INDEX = newBankIndex(['SCI8']);
        seedIfNeeded();
        more();
      },
      { course: cid },
    );

  it.each(['proficiency', 'letter', 'both'])('is the same text, graded by %s', style => {
    open(() => (COURSES[cid].gradingSystem = style));
    const file = exportFile(cid);
    expect(file).toEqual(today());
    expect(file.name).toBe('Science 8_scores.csv');
    const rows = cellsOf(file.text);
    expect(rows).toHaveLength(29); // the titles, 27 students and the Class Average
    expect(rows[0].includes('Grade')).toBe(style !== 'proficiency');
    expect(rows[0].some(title => title.endsWith('(Group Avg)'))).toBe(true);
  });

  it('is the same text with every kind of mark, work from one day, and names with quotes', () => {
    open(() => {
      COURSES[cid].gradingSystem = 'both';
      const [first, second, third] = getStudents(cid);
      Object.assign(first, { preferred: 'Kit', lastName: 'O"Neil, Jr' });
      const pieces = getAssignedAssessments(cid);
      pieces.slice(0, 6).forEach(piece => (piece.date = '2026-10-05'));
      pieces[0].title = 'The "Big" One, Again';
      pieces[1].date = '';
      const reading = { id: 'reading', title: 'Reading', scoreMode: 'dibels', tagIds: [], date: '2026-10-05' };
      saveAssessments(cid, [...getAssessments(cid), reading]);
      const points = pieces.find(piece => isPointsScored(piece) && !isCompletionScored(piece));
      const done = pieces.find(isCompletionScored);
      saveDibelsScore(cid, first.id, reading.id, 'boy', { orfWrc: 30 });
      Grader.setPoints(cid, first.id, points.id, 1.5);
      Grader.setMark(cid, second.id, done.id, 'incomplete');
      Grader.setStatus(cid, second.id, points.id, 'NS');
      Grader.setStatus(cid, third.id, points.id, 'EXC');
      Grader.setStatus(cid, first.id, done.id, 'LATE');
    });
    const file = exportFile(cid);
    expect(file).toEqual(today());
    const rows = cellsOf(file.text);
    const reading = rows[0].indexOf('Reading (2026-10-05)');
    expect(rows.slice(1).filter(row => row[reading])).toHaveLength(1);
    const cells = new Set(rows.flat());
    for (const text of ['NS', 'EXC', 'Complete', 'Incomplete', '1.5', 'The ""Big"" One, Again (2026-10-05)'])
      expect(cells, text).toContain(text);
  });
});

describe('a signed-in teacher’s class', () => {
  let server;
  beforeEach(() => (server = signIn()));
  afterEach(() => server.signOut());

  it.each(['letter', 'proficiency'])('is the same text, graded by %s', async style => {
    await openClass(server.fake);
    const kept = { ...localStorage._store };
    COURSES[CID].gradingSystem = style;
    mount(() => Object.assign(localStorage._store, kept), { course: CID });
    const file = exportFile(CID);
    expect(file).toEqual(today());
    const rows = cellsOf(file.text);
    expect(rows).toHaveLength(7); // the titles, five students and the Class Average
    expect(rows.flat()).toContain('NS');
    expect(rows.at(-1).at(-1)).toMatch(/\d/);
  });
});
