// Marks as a screen gives them: who else a press reaches, what may not be given, and what Undo puts back. Every answer
// is read back from the database by a device that has never opened the class. The rules are Colin's: group work
// (docs/decisions/2026-12-02-group-rows-and-student-rows.md, 2026-12-25-clearing-a-shared-score-clears-the-group.md)
// and Missing and Excused (2026-12-16-status-on-scored-work.md).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { markKey } from '../../layer/change.ts';
import { openChanges } from '../../layer/changes.ts';
import { openMarks } from '../../layer/marks.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { fineClock } from './fine-clock.mjs';
import { server } from './server.mjs';
import { addStudent, addTeacher, addClass, stored } from './world.mjs';

let stop = () => {};
before(() => {
  stop = server.start();
});
after(() => stop());

const both = (...paragraphs) => paragraphs.join('\n\n');

/** Group work on a rubric of two rows, with four students, and a quiz out of 10 that each does alone. */
async function groupWork({ eachStudent = [], holds = false, isPair = false } = {}) {
  const room = await addClass(await addTeacher());
  const [cal, dee] = [await addStudent(room, 'Cal'), await addStudent(room, 'Dee')];
  const team = [room.ada, room.ben, cal, dee];
  const withdrawn = await addStudent(room, 'Eve');
  const changes = openChanges({
    store: memoryStore(randomUUID()),
    now: fineClock,
    newId: randomUUID,
    server: { exchange: sent => server.exchange(room.owner, sent) },
  });
  await changes.open(room.id);
  const lab = {
    scoring: 'levels',
    total: null,
    hasOwnLevels: false,
    rows: [room.method, room.results],
    boxes: { [room.box]: room.method },
    groups: [isPair ? team.slice(0, 2) : [...team, withdrawn]],
    eachStudent: eachStudent.map(row => room[row]),
  };
  const quiz = { scoring: 'points', total: 10, hasOwnLevels: false, rows: [], boxes: {}, groups: [], eachStudent: [] };
  const marks = openMarks({
    changes,
    workOf: (_class, id) => ({ [room.lab]: lab, [room.quiz]: quiz })[id] ?? null,
    isOnRoster: (_class, student) => team.includes(student),
    holdsGrades: () => holds,
  });
  const about = row => (row ? { criterion: room[row] } : {});
  const cell = student => ({ student, work: room.lab });
  const give = (student, part, put, row) => marks.give(room.id, [{ ...cell(student), part, put, ...about(row) }]);
  return {
    room,
    team,
    withdrawn,
    marks,
    changes,
    cell,
    level: (student, row, number) => give(student, 'level', number && { level: number, sign: 0 }, row),
    comment: (student, words) => give(student, 'comment', words),
    status: (student, status) => give(student, 'status', status),
    give,
    /** What each of the four has stored, in order: a row's level, or the words of a part. */
    async all(part, row) {
      await changes.send();
      const puts = await Promise.all(
        team.map(student => stored(room, student, part, { work: room.lab, ...about(row) })),
      );
      return puts.map(put => put?.level ?? put);
    },
  };
}

test('a group’s level and comment reach everyone still with the group, and nobody apart, Missing or withdrawn', async () => {
  const { room, team, withdrawn, marks, cell, level, comment, status, all } = await groupWork({
    eachStudent: ['results'],
  });
  const [ada, ben, cal, dee] = team;
  marks.separate(room.id, cell(cal), true);
  marks.separate(room.id, cell(dee), true, { criterion: room.method });
  level(ada, 'method', 3);
  level(ada, 'results', 4);
  comment(ada, 'Clear steps');
  assert.deepEqual(await all('level', 'method'), [3, 3, null, null]);
  assert.deepEqual(await all('level', 'results'), [4, null, null, null]);
  assert.deepEqual(await all('comment'), ['Clear steps', 'Clear steps', null, 'Clear steps']);
  assert.equal(await stored(room, withdrawn, 'comment'), null);
  status(ben, 'missing');
  level(ada, 'method', 2);
  assert.deepEqual(await all('level', 'method'), [2, null, null, null]);
});

test('a member with a grade of their own keeps it and is graded separately; Undo takes back both', async () => {
  const { team, changes, level, marks, room, all } = await groupWork();
  const [ada, ben] = team;
  // Ben was graded before the group was made.
  changes.add(room.id, [
    { student: ben, work: room.lab, part: 'level', criterion: room.method, put: { level: 1, sign: 0 } },
  ]);
  level(ada, 'method', 3);
  assert.deepEqual(await all('level', 'method'), [3, 1, 3, 3]);
  assert.deepEqual(await all('separate'), [null, true, null, null]);
  marks.undo(room.id);
  assert.deepEqual(await all('level', 'method'), [null, 1, null, null]);
  assert.deepEqual(await all('separate'), [null, null, null, null]);
});

test('a grade of a member’s own is still theirs after Missing has come and gone', async () => {
  const { team, changes, cell, status, all, room } = await groupWork();
  const [ada, ben] = team;
  const own = (student, number) => ({
    ...cell(student),
    ...{ part: 'level', criterion: room.method, put: { level: number, sign: 0 } },
  });
  changes.add(room.id, [own(ada, 3), own(ben, 1)]);
  status(ben, 'missing');
  status(ben, null);
  assert.deepEqual(await all('level', 'method'), [3, 1, null, null]);
});

test('a member with nothing yet takes the group’s whole grade with the next press', async () => {
  const { team, room, changes, level, comment, all } = await groupWork();
  const [ada, , , dee] = team;
  level(ada, 'method', 3);
  comment(ada, 'Clear steps');
  // Dee comes into the group with nothing.
  changes.add(room.id, [{ student: dee, work: room.lab, part: 'cleared_all', put: true }]);
  level(ada, 'results', 4);
  assert.deepEqual(await all('level', 'method'), [3, 3, 3, 3]);
  assert.deepEqual(await all('level', 'results'), [4, 4, 4, 4]);
  assert.deepEqual(await all('comment'), Array(4).fill('Clear steps'));
});

test('a mark given on one who has come into the group with nothing is the group’s, and Undo takes it off everyone', async () => {
  const { team, room, changes, marks, level, comment, status, all } = await groupWork({ eachStudent: ['results'] });
  const [ada, ben, cal, dee] = team;
  level(ada, 'method', 3);
  level(ada, 'results', 4);
  comment(ada, 'Clear steps');
  status(ben, 'missing');
  const comesIn = () => changes.add(room.id, [{ student: dee, work: room.lab, part: 'cleared_all', put: true }]);
  comesIn();
  const before = [await all('level', 'method'), await all('comment')];
  // One of Dee's own rows is Dee's alone, and changes nobody.
  level(dee, 'results', 2);
  assert.deepEqual(await all('level', 'results'), [4, null, null, 2]);
  assert.deepEqual([await all('level', 'method'), await all('comment')], before);
  // Emptying what is empty takes nothing off the others.
  level(dee, 'method', null);
  comment(dee, null);
  assert.deepEqual(
    [await all('level', 'method'), await all('comment'), await all('separate')],
    [...before, Array(4).fill(null)],
  );
  level(dee, 'method', 2);
  assert.deepEqual(await all('level', 'method'), [2, null, 2, 2]);
  assert.deepEqual(await all('comment'), ['Clear steps', null, 'Clear steps', 'Clear steps']);
  assert.deepEqual(await all('separate'), Array(4).fill(null));
  marks.undo(room.id);
  assert.deepEqual([await all('level', 'method'), await all('comment')], before);
  marks.redo(room.id);
  assert.deepEqual(await all('level', 'method'), [2, null, 2, 2]);
  // The same with a comment, and when nobody else is there.
  comesIn();
  comment(dee, 'Good work, all');
  assert.deepEqual(await all('comment'), ['Good work, all', null, 'Good work, all', 'Good work, all']);
  assert.deepEqual(await all('level', 'method'), [2, null, 2, 2]);
  status(cal, 'missing');
  status(ada, 'missing');
  comesIn();
  level(dee, 'method', 4);
  for (const student of [ada, ben, cal]) status(student, null);
  assert.deepEqual([await all('level', 'method'), await all('separate')], [Array(4).fill(4), Array(4).fill(null)]);
});

test('one with a grade of their own that isn’t the group’s is the one graded separately, whatever is given on them; the rest are untouched', async () => {
  const presses = {
    level: ({ level, ben }) => level(ben, 'method', 2),
    'another row': ({ level, ben }) => level(ben, 'results', 2),
    comment: ({ comment, ben }) => comment(ben, 'Your graph is sharp'),
    late: ({ status, ben }) => status(ben, 'late'),
    missing: ({ status, ben }) => status(ben, 'missing'),
    clear: ({ marks, room, cell, ben }) => marks.clear(room.id, [cell(ben)], 'score'),
    everything: ({ marks, room, cell, ben }) => marks.clear(room.id, [cell(ben)], 'everything'),
  };
  for (const [name, press] of Object.entries(presses)) {
    const of = await groupWork();
    const { team, room, changes, marks, cell, level, comment, all } = of;
    const [ada, ben] = team;
    level(ada, 'method', 3);
    comment(ada, 'Clear steps');
    // Ben comes in with what he was given on his own.
    changes.add(room.id, [
      { ...cell(ben), part: 'level', criterion: room.method, put: { level: 1, sign: 0 } },
      { ...cell(ben), part: 'comment', put: null },
    ]);
    const now = async () => [
      await all('level', 'method'),
      await all('level', 'results'),
      await all('comment'),
      await all('status'),
      await all('separate'),
    ];
    const before = await now();
    press({ ...of, ben });
    const after = await now();
    const others = seen => seen.map(each => each.filter((_, i) => i !== 1));
    assert.deepEqual(others(after), others(before), name);
    assert.deepEqual(after[4], [null, true, null, null], name);
    marks.undo(room.id);
    assert.deepEqual(await now(), before, `${name}, undone`);
    marks.redo(room.id);
    assert.deepEqual(await now(), after, `${name}, done again`);
    // The rest are still a group, and Back to Group Grade gives him theirs.
    level(ada, 'method', 4);
    assert.deepEqual(
      (await all('level', 'method')).filter((_, i) => i !== 1),
      [4, 4, 4],
      name,
    );
    if (name === 'missing') continue;
    marks.separate(room.id, cell(ben), false);
    assert.deepEqual(
      [await all('level', 'method'), await all('comment'), await all('separate')],
      [[4, 4, 4, 4], Array(4).fill('Clear steps'), Array(4).fill(null)],
      name,
    );
  }
});

test('the group’s grade is no one’s own while another who is away keeps an older one, and in a pair with two grades the one typed on changes', async () => {
  const { team, level, status, all } = await groupWork();
  const [ada, ben, cal, dee] = team;
  level(ada, 'method', 3);
  for (const student of [ben, cal, dee, ada]) status(student, 'missing');
  // Ada, marked last, keeps the 3. Ben is back, and the group is graded again, twice.
  status(ben, null);
  level(ben, 'method', 4);
  level(ben, 'method', 2);
  for (const student of [ada, cal, dee]) status(student, null);
  assert.deepEqual([await all('level', 'method'), await all('separate')], [Array(4).fill(2), Array(4).fill(null)]);
  const pair = await groupWork({ isPair: true });
  const own = (student, number) => ({
    ...pair.cell(student),
    ...{ part: 'level', criterion: pair.room.method, put: { level: number, sign: 0 } },
  });
  pair.changes.add(pair.room.id, [own(pair.team[0], 3), own(pair.team[1], 1)]);
  pair.level(pair.team[1], 'method', 2);
  assert.deepEqual((await pair.all('level', 'method')).slice(0, 2), [3, 2]);
  assert.deepEqual((await pair.all('separate')).slice(0, 2), [null, true]);
});

test('nobody is given a grade that is one member’s own: off Missing or back in the group, they take the group’s, or none where it can’t be told', async () => {
  const { team, room, changes, marks, cell, level, status, all } = await groupWork();
  const [ada, ben, cal, dee] = team;
  const own = (student, number) => ({
    ...cell(student),
    ...{ part: 'level', criterion: room.method, put: number && { level: number, sign: 0 } },
  });
  level(ada, 'method', 3);
  // Ada comes in with a grade of her own, and is the first of them.
  changes.add(room.id, [own(ada, 1)]);
  status(ben, 'missing');
  status(ben, null);
  assert.deepEqual(await all('level', 'method'), [1, 3, 3, 3]);
  marks.separate(room.id, cell(ben), true);
  level(ben, 'method', 1);
  marks.separate(room.id, cell(ben), false);
  assert.deepEqual(await all('level', 'method'), [1, 3, 3, 3]);
  // Only Cal has the group's beside her now, and nothing says whose is whose.
  status(ben, 'missing');
  changes.add(room.id, [own(dee, null)]);
  status(ben, null);
  assert.deepEqual([await all('level', 'method'), await all('separate')], [[1, null, 3, null], Array(4).fill(null)]);
  // Undo has what he had to go by.
  marks.undo(room.id);
  status(ben, null);
  marks.separate(room.id, cell(ben), true);
  level(ben, 'method', 2);
  marks.separate(room.id, cell(ben), false);
  assert.deepEqual(await all('level', 'method'), [1, null, 3, null]);
  // The group's next mark is his too.
  level(cal, 'method', 4);
  assert.deepEqual(await all('level', 'method'), [1, 4, 4, 4]);
  assert.deepEqual(await all('separate'), [true, null, null, null]);
});

test('Undo of Missing gives a member their group’s grade again, beside one with a grade of their own', async () => {
  const { team, room, changes, marks, cell, level, status, all } = await groupWork();
  const [ada, ben, cal, dee] = team;
  level(ada, 'method', 3);
  const at = student => ({ ...cell(student), part: 'level', criterion: room.method });
  changes.add(room.id, [
    { ...at(ada), put: { level: 1, sign: 0 } },
    { ...at(dee), put: null },
  ]);
  status(ben, 'missing');
  // Something else has happened since, so it can't just be withdrawn.
  changes.add(room.id, [{ ...cell(cal), part: 'note', put: 'Handed in on paper' }]);
  marks.undo(room.id);
  assert.deepEqual(await all('level', 'method'), [1, 3, 3, null]);
});

test('Missing takes a member’s copy; taking it off gives the group’s grade as it is now; the last one marked keeps it', async () => {
  const { team, level, status, all } = await groupWork();
  const [ada, ben, cal, dee] = team;
  level(ada, 'method', 3);
  status(ben, 'missing');
  assert.deepEqual(await all('level', 'method'), [3, null, 3, 3]);
  level(ada, 'method', 4);
  status(ben, null);
  assert.deepEqual(await all('level', 'method'), [4, 4, 4, 4]);
  for (const student of [ben, cal, dee, ada]) status(student, 'excused');
  assert.deepEqual(await all('level', 'method'), [4, null, null, null]);
  status(cal, null);
  assert.deepEqual(await all('level', 'method'), [4, null, 4, null]);
});

test('a comment written to one who is Missing is theirs: the others take the group’s grade without it, now or once they are back', async () => {
  const { team, level, comment, status, all } = await groupWork();
  const [ada, ben, cal, dee] = team;
  level(ada, 'method', 3);
  comment(ada, 'Clear steps');
  // Dee is the last one marked, and keeps the group's grade and comment.
  for (const student of team) status(student, 'missing');
  comment(ada, 'Come and see me, Ada');
  comment(dee, 'Call home');
  comment(dee, 'Call home, Dee');
  status(ben, null);
  assert.deepEqual(await all('comment'), [
    'Come and see me, Ada',
    'Clear steps',
    null,
    both('Clear steps', 'Call home, Dee'),
  ]);
  assert.deepEqual(await all('level', 'method'), [null, 3, null, 3]);
  // Back herself, Dee still has hers, after the group's (Colin, Dec 29, 2026: "Keep it with them", then "Yes, keep both").
  status(dee, null);
  status(cal, null);
  assert.deepEqual(await all('comment'), [
    'Come and see me, Ada',
    'Clear steps',
    'Clear steps',
    both('Clear steps', 'Call home, Dee'),
  ]);
  assert.deepEqual(await all('level', 'method'), [null, 3, 3, 3]);
});

test('from before such comments were told apart, the group’s grade still comes from the one who kept it, not from a comment', async () => {
  const { team, room, changes, level, status, all } = await groupWork();
  const [ada, ben] = team;
  level(ada, 'method', 3);
  for (const student of team) status(student, 'missing');
  changes.add(room.id, [{ student: ada, work: room.lab, part: 'comment', put: 'Come and see me, Ada' }]);
  status(ben, null);
  assert.deepEqual(await all('level', 'method'), [null, 3, null, 3]);
  assert.deepEqual(await all('comment'), ['Come and see me, Ada', null, null, null]);
});

test('a comment written to one who was Missing stays with them when the group has none, and they are still graded with it', async () => {
  const { team, level, comment, status, all, marks, room, cell } = await groupWork();
  const [ada, ben, , dee] = team;
  for (const student of team) status(student, 'missing');
  comment(ada, 'Come and see me, Ada');
  for (const student of [ben, ada]) status(student, null);
  assert.deepEqual(await all('comment'), ['Come and see me, Ada', null, null, null]);
  level(ben, 'method', 3);
  status(dee, null);
  assert.deepEqual(await all('level', 'method'), [3, 3, null, 3]);
  assert.deepEqual(await all('separate'), Array(4).fill(null));
  assert.deepEqual(await all('comment'), ['Come and see me, Ada', null, null, null]);
  // Missing again, she keeps it. Written to the group once she is back, it is the group's.
  status(ada, 'missing');
  assert.deepEqual(await all('comment'), ['Come and see me, Ada', null, null, null]);
  status(ada, null);
  comment(ada, 'Come and see me, Ada');
  assert.deepEqual(await all('comment'), [
    'Come and see me, Ada',
    'Come and see me, Ada',
    null,
    'Come and see me, Ada',
  ]);
  comment(ada, '');
  // Graded Separately and back, the line she had in the group is still hers.
  status(ada, 'missing');
  comment(ada, 'Only Ada');
  status(ada, null);
  marks.separate(room.id, cell(ada), true);
  marks.separate(room.id, cell(ada), false);
  assert.deepEqual(await all('comment'), ['Only Ada', null, null, null]);
});

test('Clear Score on one clears everyone who shares the grade; one with their own keeps it, and nobody moves', async () => {
  const { room, team, marks, cell, changes, level, comment, all } = await groupWork();
  const [ada, ben] = team;
  level(ada, 'method', 3);
  marks.give(room.id, [{ ...cell(ada), part: 'tick', checkbox: room.box, put: true }]);
  comment(ada, 'Clear steps');
  changes.add(room.id, [{ ...cell(ben), part: 'comment', put: 'Your graph is sharp' }]);
  marks.clear(room.id, [cell(ada)], 'score');
  // A rubric's boxes come off with the score.
  assert.deepEqual(await all('tick'), [null, true, null, null]);
  assert.deepEqual(await all('level', 'method'), [null, 3, null, null]);
  assert.deepEqual(await all('comment'), ['Clear steps', 'Your graph is sharp', 'Clear steps', 'Clear steps']);
  assert.deepEqual(await all('separate'), [null, null, null, null]);
  marks.clear(room.id, [cell(ada)], 'everything');
  assert.deepEqual(await all('comment'), [null, 'Your graph is sharp', null, null]);
});

test('Back to Group Grade gives a member the group’s grade again, except on a row they are apart on', async () => {
  const { room, team, marks, changes, cell, level, all } = await groupWork();
  const [ada, ben] = team;
  level(ada, 'method', 3);
  level(ada, 'results', 3);
  marks.separate(room.id, cell(ben), true);
  marks.separate(room.id, cell(ben), true, { criterion: room.results });
  level(ben, 'method', 1);
  level(ben, 'results', 1);
  marks.separate(room.id, cell(ben), false);
  assert.deepEqual(await all('level', 'method'), [3, 3, 3, 3]);
  assert.deepEqual(await all('level', 'results'), [3, 1, 3, 3]);
  // Back on that one row leaves a level of their own on another.
  changes.add(room.id, [{ ...cell(ben), part: 'level', criterion: room.method, put: { level: 2, sign: 0 } }]);
  marks.separate(room.id, cell(ben), false, { criterion: room.results });
  assert.deepEqual(await all('level', 'results'), [3, 3, 3, 3]);
  assert.deepEqual(await all('level', 'method'), [3, 2, 3, 3]);
});

test('Back to Group Grade before the group has a grade takes a member’s own off, and the group’s next level is theirs', async () => {
  const { room, team, marks, cell, level, comment, all } = await groupWork();
  const [ada, ben] = team;
  marks.separate(room.id, cell(ben), true);
  level(ben, 'method', 1);
  comment(ben, 'Your graph is sharp');
  marks.separate(room.id, cell(ben), false);
  assert.deepEqual(await all('level', 'method'), [null, null, null, null]);
  assert.deepEqual(await all('comment'), [null, null, null, null]);
  marks.undo(room.id);
  assert.deepEqual(await all('level', 'method'), [null, 1, null, null]);
  assert.deepEqual(await all('comment'), [null, 'Your graph is sharp', null, null]);
  marks.redo(room.id);
  level(ada, 'method', 3);
  assert.deepEqual(await all('level', 'method'), [3, 3, 3, 3]);
  assert.deepEqual(await all('separate'), [null, null, null, null]);
});

test('Back to Group Grade with everyone else excused gives the grade the last of them kept, beside a row of one’s own', async () => {
  const { room, team, marks, cell, level, status, all } = await groupWork();
  const [ada, ben, cal, dee] = team;
  level(ada, 'method', 3);
  marks.separate(room.id, cell(ben), true, { criterion: room.results });
  level(ben, 'results', 1);
  marks.separate(room.id, cell(ben), true);
  level(ben, 'method', null);
  for (const student of [cal, dee, ada]) status(student, 'excused');
  marks.separate(room.id, cell(ben), false);
  assert.deepEqual(await all('level', 'method'), [3, 3, null, null]);
  assert.deepEqual(await all('level', 'results'), [null, 1, null, null]);
});

test('Missing work takes no score and says why, while the rest of the press lands; it can still be cleared', async () => {
  const { room, team, marks, changes } = await groupWork();
  const [ada, ben] = team;
  const points = (student, number, outOf = null) => ({
    ...{ student, work: room.quiz, part: 'score' },
    put: number === null ? null : { points: number, outOf },
  });
  const held = async () => {
    await changes.send();
    const puts = await Promise.all([ada, ben].map(student => stored(room, student, 'score', { work: room.quiz })));
    return puts.map(put => put?.points ?? null);
  };
  marks.give(room.id, [points(ada, 7)]);
  marks.give(room.id, [{ student: ada, work: room.quiz, part: 'status', put: 'missing' }]);
  const { refused } = marks.give(room.id, [points(ada, 9), points(ben, 8)]);
  assert.deepEqual(refused, [{ student: ada, work: room.quiz, why: 'locked' }]);
  assert.deepEqual(await held(), [7, 8]);
  marks.give(room.id, [points(ada, null)]);
  assert.deepEqual(await held(), [null, 8]);
  // Extra credit stops at twice the total (D4), the student's own total when they have one; a score isn't below 0.
  for (const bad of [points(ben, 20.5), points(ben, -1), points(ben, 19, 9)]) {
    assert.equal(marks.give(room.id, [bad]).refused[0]?.why, 'not possible');
  }
  assert.deepEqual(await held(), [null, 8]);
  marks.give(room.id, [points(ben, 20)]);
  assert.deepEqual(await held(), [null, 20]);
  // Undo knows its own score again once the database has it.
  marks.undo(room.id);
  assert.deepEqual(await held(), [null, 8]);
});

test('a level off the scale, a row not on the work and a note over 300 characters are not taken', async () => {
  const { room, team, give, all } = await groupWork();
  room.anotherRubric = randomUUID();
  const [ada] = team;
  const why = given => given.refused[0]?.why;
  assert.equal(why(give(ada, 'level', { level: 4, sign: 1 }, 'method')), 'not possible');
  assert.equal(why(give(ada, 'level', { level: 5, sign: 0 }, 'method')), 'not possible');
  assert.equal(why(give(ada, 'level', { level: 3, sign: 0 })), 'not here');
  assert.equal(why(give(ada, 'level', { level: 3, sign: 0 }, 'anotherRubric')), 'not here');
  assert.equal(why(give(ada, 'note', '😀'.repeat(301))), 'not possible');
  give(ada, 'note', '😀'.repeat(300));
  assert.deepEqual(await all('note'), ['😀'.repeat(300), null, null, null]);
  assert.deepEqual(await all('level', 'method'), [null, null, null, null]);
});

test('Undo and Redo go one step at a time, a comment typed in bits is one step, and newer work stays', async () => {
  const { room, team, marks, changes, cell, level, comment, all } = await groupWork();
  const [ada, ben] = team;
  level(ada, 'method', 3);
  comment(ada, 'Clear');
  comment(ada, 'Clear steps');
  marks.undo(room.id);
  assert.deepEqual(await all('comment'), [null, null, null, null]);
  assert.deepEqual(await all('level', 'method'), [3, 3, 3, 3]);
  marks.redo(room.id);
  assert.deepEqual(await all('comment'), Array(4).fill('Clear steps'));
  // Once the Grader has been opened over the page, emptying it is a step of its own. It comes back at once, before the
  // server has answered.
  marks.beginUndo();
  comment(ada, '');
  marks.undo(room.id);
  assert.equal(changes.read(room.id, markKey(cell(ada))).parts['comment/'].put, 'Clear steps');
  marks.undo(room.id);
  // Someone gives Ben another level from elsewhere: Undo leaves it.
  changes.add(room.id, [{ ...cell(ben), part: 'level', criterion: room.method, put: { level: 4, sign: 0 } }]);
  marks.undo(room.id);
  assert.deepEqual(await all('level', 'method'), [null, 4, null, null]);
  assert.equal(marks.undo(room.id), null);
  // New work: what was undone before it can't be done again over it.
  level(team[2], 'results', 2);
  assert.equal(marks.redo(room.id), null);
  // While it is Missing its score waits, and so does the step to undo it.
  changes.add(room.id, [{ ...cell(team[2]), part: 'status', put: 'missing' }]);
  assert.equal(marks.undo(room.id), null);
  assert.equal(changes.read(room.id, markKey(cell(team[2]))).parts[`level/${room.results}`].put.level, 2);
});

/* Undo after something else has happened (docs/decisions/2026-12-29-undo-after-something-changed.md). */
/** Grade Separately, which the pages make no step to undo. */
const alone = ({ room, changes, cell }, student, put = true, about = {}) =>
  changes.add(room.id, [{ ...cell(student), part: 'separate', ...about, put }]);
const levelOn = async (all, row = 'method') => all('level', row);

test('Undo of a group’s score: whoever is graded separately since keeps it, and the rest go back', async () => {
  for (const apart of ['the one it was typed on', 'another']) {
    const work = await groupWork();
    const { room, team, marks, level, comment, all } = work;
    const [ada, ben] = team;
    level(ada, 'method', 2);
    level(ada, 'method', 3);
    alone(work, apart === 'another' ? ben : ada);
    marks.undo(room.id);
    const back = apart === 'another' ? [2, 3, 2, 2] : [3, 2, 2, 2];
    assert.deepEqual(await levelOn(all), back, apart);
    marks.redo(room.id);
    assert.deepEqual(await levelOn(all), [3, 3, 3, 3], apart);
    marks.undo(room.id);
    assert.deepEqual(await levelOn(all), back, apart);
    // A score typed once they are on their own is theirs, and goes back alone.
    const own = apart === 'another' ? ben : ada;
    level(own, 'method', 1);
    comment(team[2], 'Clear steps');
    marks.undo(room.id);
    marks.undo(room.id);
    assert.deepEqual(await levelOn(all), back, apart);
  }
});

test('Undo of a group’s score on one row: graded separately on that row keeps it, on another row does not', async () => {
  const work = await groupWork();
  const { room, team, marks, level, all } = work;
  const [ada, ben, cal] = team;
  level(ada, 'method', 2);
  level(ada, 'method', 3);
  alone(work, ben, true, { criterion: room.method });
  alone(work, cal, true, { criterion: room.results });
  marks.undo(room.id);
  assert.deepEqual(await levelOn(all), [2, 3, 2, 2]);
});

test('Undo of a group’s score reaches one who was Missing, or on their own, and is back with the group since', async () => {
  const { room, team, marks, cell, level, status, changes, all } = await groupWork();
  const [ada, ben, cal] = team;
  level(ada, 'method', 2);
  status(ben, 'missing');
  marks.separate(room.id, cell(cal), true);
  const quietly = (student, held) => changes.add(room.id, [{ ...cell(student), ...held }]);
  level(ada, 'method', 3);
  // Both come back on another device, and have what the group has.
  const three = { part: 'level', criterion: room.method, put: { level: 3, sign: 0 } };
  quietly(ben, { part: 'status', put: null });
  quietly(ben, three);
  quietly(cal, { part: 'separate', put: null });
  quietly(cal, three);
  marks.undo(room.id);
  assert.deepEqual(await levelOn(all), [2, 2, 2, 2]);
});

test('Undo of Missing gives the group’s grade as it is now, and their own where it was their own', async () => {
  const { room, team, marks, changes, cell, level, status, all } = await groupWork();
  const [ada, ben] = team;
  level(ada, 'method', 2);
  status(ada, 'missing');
  for (const student of team.slice(1))
    changes.add(room.id, [{ ...cell(student), part: 'level', criterion: room.method, put: { level: 4, sign: 0 } }]);
  marks.undo(room.id);
  assert.deepEqual(await levelOn(all), [4, 4, 4, 4]);
  assert.deepEqual(await all('status'), [null, null, null, null]);
  marks.redo(room.id);
  assert.deepEqual(await levelOn(all), [null, 4, 4, 4]);
  marks.undo(room.id);
  // Nobody else has it: theirs comes back as it was.
  marks.separate(room.id, cell(ben), true);
  level(ben, 'method', 1);
  status(ben, 'excused');
  marks.undo(room.id);
  assert.deepEqual(await levelOn(all), [4, 1, 4, 4]);
});

test('a grade returned since, to anyone the press reached, is not undone; taken back again it is', async () => {
  const { room, team, marks, changes, cell, level, all } = await groupWork({ holds: true });
  changes.add(room.id, [
    { thing: 'class', id: room.id, part: 'studentPage', put: true },
    { thing: 'class', id: room.id, part: 'returns', put: 'on_return' },
  ]);
  const [ada, ben] = team;
  level(ada, 'method', 2);
  level(ada, 'method', 3);
  const give = put => changes.add(room.id, [{ ...cell(ben), part: 'return', put }]);
  give(true);
  assert.equal(marks.undo(room.id), null);
  assert.deepEqual(await levelOn(all), [3, 3, 3, 3]);
  level(ada, 'method', 4);
  give(true);
  give(false);
  marks.undo(room.id);
  assert.deepEqual(await levelOn(all), [3, 3, 3, 3]);
});

test('Back to Group Grade is not undone once the group has another grade', async () => {
  const { room, team, marks, changes, cell, level, all } = await groupWork();
  const [ada] = team;
  level(ada, 'method', 2);
  marks.separate(room.id, cell(ada), true);
  level(ada, 'method', 1);
  marks.separate(room.id, cell(ada), false);
  for (const student of team)
    changes.add(room.id, [{ ...cell(student), part: 'level', criterion: room.method, put: { level: 4, sign: 0 } }]);
  marks.undo(room.id);
  assert.deepEqual(await levelOn(all), [4, 4, 4, 4]);
  assert.deepEqual(await all('separate'), [null, null, null, null]);
});

test('a score given twice, or cleared twice, and undone stays undone once the server has answered', async () => {
  const { room, team, marks, changes, cell, all } = await groupWork();
  const [ada] = team;
  const at = { student: ada, work: room.quiz };
  const points = put => marks.give(room.id, [{ ...at, part: 'score', put: put && { points: put, outOf: null } }]);
  const kept = async () => {
    await changes.send();
    return (await stored(room, ada, 'score', { work: room.quiz }))?.points ?? null;
  };
  points(8);
  points(3);
  await changes.send();
  points(3);
  marks.undo(room.id);
  assert.equal(await kept(), 8);
  marks.redo(room.id);
  assert.equal(await kept(), 3);
  marks.undo(room.id);
  assert.equal(await kept(), 8);
  marks.clear(room.id, [at], 'score');
  marks.clear(room.id, [at], 'score');
  marks.undo(room.id);
  assert.equal(await kept(), 8);
  marks.undo(room.id);
  assert.equal(await kept(), null);
  assert.deepEqual(await all('status'), [null, null, null, null]);
  assert.equal(changes.read(room.id, markKey(cell(ada))).parts['score/'], undefined);
});

test('Undo leaves a newer score from another device that this one has not seen', async () => {
  const { room, team, marks, changes } = await groupWork();
  const at = { student: team[0], work: room.quiz };
  const points = put => marks.give(room.id, [{ ...at, part: 'score', put: { points: put, outOf: null } }]);
  points(8);
  points(3);
  await changes.send();
  const phone = openChanges({
    store: memoryStore(randomUUID()),
    now: fineClock,
    newId: randomUUID,
    server: { exchange: sent => server.exchange(room.owner, sent) },
  });
  await phone.open(room.id);
  phone.add(room.id, [{ ...at, part: 'score', put: { points: 5, outOf: null } }]);
  await phone.send();
  marks.undo(room.id);
  await changes.send();
  assert.equal((await stored(room, team[0], 'score', { work: room.quiz })).points, 5);
});

test('nothing is undone on work, or for a student, no longer here', async () => {
  const { room, team, marks, level, all } = await groupWork();
  const ada = team[0];
  level(ada, 'method', 2);
  level(ada, 'method', 3);
  team.shift();
  assert.equal(marks.undo(room.id), null);
  team.unshift(ada);
  assert.deepEqual(await levelOn(all), [3, 3, 3, 3]);
});

/* The group's comment and one student's own line are kept side by side (Colin, Dec 29, 2026: "Yes, keep both";
   docs/decisions/2026-12-29-a-comment-for-one-student-stays-theirs.md). The student has the group's, then theirs as a new
   paragraph, and nobody else has theirs. */
const ownLine = ({ marks, room, cell }, student, put, row = {}) =>
  marks.give(room.id, [{ ...cell(student), part: row.criterion ? 'line' : 'comment', put, whose: 'student', ...row }]);

test('a line for one student stands under the group’s comment, and each is changed and emptied without the other', async () => {
  const work = await groupWork();
  const { team, level, comment, status, all } = work;
  const [ada, ben] = team;
  const rest = words => Array(3).fill(words);
  level(ada, 'method', 3);
  ownLine(work, ada, 'See me, Ada.');
  assert.deepEqual(await all('comment'), ['See me, Ada.', ...rest(null)]);
  comment(ben, 'Good group work.');
  assert.deepEqual(await all('comment'), [both('Good group work.', 'See me, Ada.'), ...rest('Good group work.')]);
  // Changed from her own side too: what is typed for the group is the group's.
  comment(ada, both('Better.', 'Keep going.'));
  ownLine(work, ada, both('See me.', 'Bring the graph.'));
  assert.deepEqual(await all('comment'), [
    both('Better.', 'Keep going.', 'See me.', 'Bring the graph.'),
    ...rest(both('Better.', 'Keep going.')),
  ]);
  comment(ben, null);
  assert.deepEqual(await all('comment'), [both('See me.', 'Bring the graph.'), ...rest(null)]);
  comment(ben, 'Good group work.');
  ownLine(work, ada, null);
  assert.deepEqual(await all('comment'), Array(4).fill('Good group work.'));
  // The same words in both are read once, and each is still changed alone.
  ownLine(work, ada, 'Good group work.');
  assert.deepEqual(await all('comment'), Array(4).fill('Good group work.'));
  comment(ben, null);
  assert.deepEqual(await all('comment'), ['Good group work.', ...rest(null)]);
  // The grade goes on reaching everyone, and Missing takes off the group's alone.
  comment(ben, 'Clear steps.');
  level(ben, 'method', 2);
  assert.deepEqual(await all('level', 'method'), [2, 2, 2, 2]);
  status(ada, 'missing');
  assert.deepEqual(await all('comment'), ['Good group work.', ...rest('Clear steps.')]);
  status(ada, null);
  assert.deepEqual(await all('comment'), [both('Clear steps.', 'Good group work.'), ...rest('Clear steps.')]);
  assert.deepEqual(await all('separate'), Array(4).fill(null));
});

test('Undo and Redo of the group’s comment, or of one student’s line, change only that one, whichever came last', async () => {
  const work = await groupWork();
  const { room, team, marks, comment, all } = work;
  const [ada, ben] = team;
  comment(ben, 'Good group work.');
  ownLine(work, ada, 'See me, Ada.');
  marks.undo(room.id);
  assert.deepEqual(await all('comment'), Array(4).fill('Good group work.'));
  marks.redo(room.id);
  assert.deepEqual((await all('comment'))[0], both('Good group work.', 'See me, Ada.'));
  // An older press taken back by its own message, with the other changed since.
  const made = marks.give(room.id, [{ ...work.cell(ben), part: 'comment', put: 'Clear steps.' }]).change;
  const back = marks.backFrom(room.id, [made], work.cell(ben));
  ownLine(work, ada, 'Come at lunch.');
  assert.equal(back.stands(), true);
  back.turn();
  assert.deepEqual(await all('comment'), [
    both('Good group work.', 'Come at lunch.'),
    ...Array(3).fill('Good group work.'),
  ]);
  const hers = ownLine(work, ada, 'Never mind.').change;
  const hersBack = marks.backFrom(room.id, [hers], work.cell(ada));
  comment(ben, 'Well measured.');
  assert.equal(hersBack.stands(), true);
  hersBack.turn();
  assert.deepEqual(await all('comment'), [
    both('Well measured.', 'Come at lunch.'),
    ...Array(3).fill('Well measured.'),
  ]);
});

test('changed on two devices at once, neither reaches the wrong student, and the next grade goes to everyone', async () => {
  const work = await groupWork();
  const { room, team, changes, level, comment, all } = work;
  const [ada, ben] = team;
  level(ada, 'method', 3);
  comment(ben, 'Good group work.');
  ownLine(work, ada, 'See me, Ada.');
  await changes.send();
  const phone = openChanges({
    store: memoryStore(randomUUID()),
    now: fineClock,
    newId: randomUUID,
    server: { exchange: sent => server.exchange(room.owner, sent) },
  });
  await phone.open(room.id);
  await phone.send();
  // The group's on this one, then hers on the phone, which hasn't seen it.
  comment(ben, 'Clear steps.');
  const onPhone = openMarks({
    changes: phone,
    workOf: () => ({
      scoring: 'levels',
      total: null,
      hasOwnLevels: false,
      rows: [room.method, room.results],
      besides: [],
      boxes: {},
      groups: [team],
      eachStudent: [],
    }),
    isOnRoster: () => true,
    holdsGrades: () => false,
  });
  ownLine({ ...work, marks: onPhone }, ada, 'Come at lunch.');
  await changes.send();
  await phone.send();
  await changes.send();
  assert.deepEqual(await all('comment'), [
    both('Good group work.', 'Come at lunch.'),
    ...Array(3).fill('Clear steps.'),
  ]);
  level(ada, 'method', 4);
  assert.deepEqual(await all('level', 'method'), [4, 4, 4, 4]);
  assert.deepEqual(await all('separate'), Array(4).fill(null));
  assert.deepEqual(await all('comment'), [both('Clear steps.', 'Come at lunch.'), ...Array(3).fill('Clear steps.')]);
});

test('changed by an app that knows only one text, what is hers still never goes to the others', async () => {
  const work = await groupWork();
  const { room, team, changes, cell, level, comment, all } = work;
  const [ada, ben] = team;
  const asOneText = put => changes.add(room.id, [{ ...cell(ada), part: 'comment', put }]);
  level(ada, 'method', 3);
  comment(ben, 'Good group work.');
  ownLine(work, ada, 'See me, Ada.');
  // Hers changed in it, then the group's, then the group's taken out.
  for (const [text, hers] of [
    [both('Good group work.', 'See me at lunch, Ada.'), 'See me at lunch, Ada.'],
    [both('Good work.', 'See me at lunch, Ada.'), 'See me at lunch, Ada.'],
    ['See me at lunch, Ada.', 'See me at lunch, Ada.'],
  ]) {
    asOneText(text);
    level(ben, 'method', 2);
    level(ben, 'method', 3);
    assert.deepEqual(await all('comment'), [both('Good group work.', hers), ...Array(3).fill('Good group work.')]);
    assert.deepEqual(await all('level', 'method'), [3, 3, 3, 3]);
  }
});

test('Graded Separately she keeps both in one comment; Back to Group Grade takes off what she got since, not her line', async () => {
  const work = await groupWork();
  const { room, team, marks, cell, level, comment, all } = work;
  const [ada, ben] = team;
  const apart = isApart => marks.separate(room.id, cell(ada), isApart);
  const hers = async () => (await all('comment'))[0];
  level(ada, 'method', 3);
  comment(ben, 'Good group work.');
  ownLine(work, ada, 'See me, Ada.');
  apart(true);
  assert.equal(await hers(), both('Good group work.', 'See me, Ada.'));
  comment(ben, 'Clear steps.');
  assert.equal(await hers(), both('Good group work.', 'See me, Ada.'));
  comment(ada, both('Good group work.', 'See me, Ada.', 'Your graph is sharp.'));
  apart(false);
  assert.deepEqual(await all('comment'), [both('Clear steps.', 'See me, Ada.'), ...Array(3).fill('Clear steps.')]);
  marks.undo(room.id);
  assert.equal(await hers(), both('Good group work.', 'See me, Ada.', 'Your graph is sharp.'));
  // Taken out of her comment while she was on her own, it is gone.
  comment(ada, 'Your graph is sharp.');
  apart(false);
  assert.deepEqual(await all('comment'), Array(4).fill('Clear steps.'));
});

test('a line kept on a row stands under the group’s comment there too', async () => {
  const work = await groupWork();
  const { room, team, give, all } = work;
  const [ada, ben] = team;
  ownLine(work, ada, 'Ada, plan first.', { criterion: room.method });
  give(ben, 'line', 'Plan together.', 'method');
  assert.deepEqual(await all('line', 'method'), [
    both('Plan together.', 'Ada, plan first.'),
    ...Array(3).fill('Plan together.'),
  ]);
});

test('Undo never gives one who is back what was another’s own: from while they were on their own, or on a row each has', async () => {
  // Ben, on his own, had a comment and a level; the group had none. Cal was Missing, and is back.
  const work = await groupWork({ eachStudent: ['results'] });
  const { room, team, marks, cell, level, comment, status, all } = work;
  const [ada, ben, cal] = team;
  status(cal, 'missing');
  marks.separate(room.id, cell(ben), true);
  level(ben, 'method', 1);
  comment(ben, 'Call home, Ben.');
  const back = marks.separate(room.id, cell(ben), false).change;
  const undoBack = marks.backFrom(room.id, [back], cell(ben));
  status(cal, null);
  undoBack.turn();
  assert.deepEqual(await all('comment'), [null, 'Call home, Ben.', null, null]);
  assert.deepEqual(await all('level', 'method'), [null, 1, null, null]);
  // Each student's own row.
  status(cal, 'missing');
  level(ada, 'results', 4);
  const cleared = level(ada, 'results', null).change;
  const undoClear = marks.backFrom(room.id, [cleared], cell(ada));
  status(cal, null);
  undoClear.turn();
  assert.deepEqual(await all('level', 'results'), [4, null, null, null]);
});
