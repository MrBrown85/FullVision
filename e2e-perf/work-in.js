// Demo Mode's class with about 620 pieces of student work in, two photos each, as History 12 was on Nov 13, 2026, when
// filed scans made every page that shows work slow. Written into Demo Mode's own log (layer/demo/log.ts), as if a teacher had
// added it with Add Work, so the class is put together by the app's own rules.
import { readFileSync } from 'node:fs';

const { things } = JSON.parse(readFileSync('data-api/sampleClass.json', 'utf8'));
const idsOf = kind => things.filter(({ thing }) => thing === kind).map(({ id }) => id);
const here = (thing, id, fields) =>
  Object.entries({ here: true, ...fields }).map(([part, put]) => ({ thing, id, part, put }));

/** Each photo is the sample's small one, so a browser has room for them all. */
const PAGE = {
  kind: 'page',
  type: 'image/jpeg',
  bytes: 8645,
  smallBytes: 8645,
  width: 1546,
  height: 2000,
  rotation: 0,
};

/** The piece the pages are timed on: everyone has work in. */
export const PIECE = { id: 'sci8a20', title: 'Science Fair Proposal', row: 'Variable Identification' };

/** The log's two entries: the work sent, and its photos arrived. Every piece takes photos, and four students in nine have
    some in, beside what the sample has already. */
export function workIn(at) {
  const [students, pieces] = [idsOf('student'), idsOf('assessment')];
  const isIn = new Set(
    things.filter(({ thing }) => thing === 'handin').map(({ fields: f }) => `${f.student}/${f.work}`),
  );
  const work = pieces.flatMap((piece, p) =>
    students
      .filter((student, s) => (piece === PIECE.id || (s * 4 + p) % 9 < 4) && !isIn.has(`${student}/${piece}`))
      .map(student => ({ student, work: piece, id: `perf-${piece}-${student}` })),
  );
  const files = work.flatMap(({ id }) =>
    [0, 1].map(page => ({ id: `${id}-p${page}`, handin: id, position: page + 1 })),
  );
  const edits = [
    ...pieces.map(id => ({ thing: 'assessment', id, part: 'takes', put: ['photos'] })),
    ...work.flatMap(({ id, ...of }) => here('handin', id, { ...of, version: 1, onPaper: false })),
    ...files.flatMap(({ id, ...of }) => here('file', id, { ...PAGE, ...of })),
  ];
  const sent = { device: 'perf', changes: [{ id: 'perf-work-in', age: 0, edits }] };
  const entries = [
    { at, classId: 'sci8', sent },
    { at, classId: 'sci8', arrived: files.map(({ id }) => id) },
  ];
  return { entries, count: work.length };
}
