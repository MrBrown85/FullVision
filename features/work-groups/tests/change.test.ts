import { expect, it } from 'vitest';
import type { OwnWork, TeamWork } from '../../../data-api/changeGroups.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { columnsOf, draftOf, inWay, movedTo, notesOf, withNewGroup } from '../model/change.ts';

const id = toStudentId;
const student = (name: string, pronouns = ''): Student => ({
  id: id(name),
  name,
  shortName: name,
  firstName: name,
  lastName: '',
  pronouns,
  number: '',
  flagged: false,
  initials: '',
  colour: '',
  designations: [],
});
const NOTHING: OwnWork = { isGraded: false, photos: 0, hasWriting: false, parts: 0 };
const everyone = ['Ana', 'Ben', 'Cam', 'Dee', 'Eli', 'Fay', 'Gus'];
const students = everyone.map(name => student(name, name === 'Fay' ? 'she/her' : ''));

/** Ana, Ben and Cam; Dee and Eli; Fay, who is graded; Gus in none. */
const work: TeamWork = {
  title: 'Lab',
  way: 'group',
  teams: [['Ana', 'Ben', 'Cam'].map(id), ['Dee', 'Eli'].map(id), [id('Fay')]],
  studentIds: everyone.map(id),
  own: { ...Object.fromEntries(everyone.map(name => [name, NOTHING])), [id('Fay')]: { ...NOTHING, isGraded: true } },
  made: [{ team: 't1', studentIds: ['Eli', 'Dee'].map(id) }],
};

it('moves a student, and Individual and Pair leave a graded one where they are', () => {
  const first = draftOf(work);
  const moved = movedTo(first, id('Cam'), 1);
  expect(moved.teams).toEqual([['Ana', 'Ben'], ['Dee', 'Eli', 'Cam'], ['Fay']]);
  expect(movedTo(moved, id('Cam'), 'new').teams.at(-1)).toEqual(['Cam']);
  expect(movedTo(moved, id('Cam'), 'none').teams.flat()).not.toContain('Cam');
  expect(inWay(work, first, 'individual').teams).toEqual([['Fay']]);
  // The last of an odd number joins the pair before.
  const pairs = inWay(work, first, 'pair');
  expect(pairs.teams).toEqual([['Ana', 'Ben', 'Cam'], ['Dee', 'Eli'], ['Fay']]);
  expect(inWay(work, pairs, 'group').teams).toEqual(work.teams);
  expect(withNewGroup(first).teams).toHaveLength(4);
});

it('says who each column holds, and which are the students’ own', () => {
  const columns = columnsOf(work, draftOf(work), students, 't1');
  expect(columns.map(({ name, isTheirs, isAsked }) => [name, isTheirs, isAsked])).toEqual([
    ['Group 1', false, false],
    ['Group 2', true, true],
    ['Group 3', false, false],
    ['Not in a Group', false, false],
  ]);
  expect(columns[2]?.members[0]).toMatchObject({ sent: 'Graded', isHeld: true });
  expect(columns[3]?.members.map(({ name }) => name)).toEqual(['Gus']);
});

it('says what a save does: work that joins, who stays, and a group of one', () => {
  const started: TeamWork = {
    ...work,
    own: { ...work.own, [id('Gus')]: { ...NOTHING, photos: 2 }, [id('Dee')]: { ...NOTHING, hasWriting: true } },
  };
  const said = notesOf(started, movedTo(draftOf(started), id('Gus'), 1), students).map(({ who, words }) =>
    `${who} ${words}`.trim(),
  );
  expect(said).toEqual([
    "Dee and Gus each started their own work. Putting them together shares what they sent, Dee's first. They can change it after.",
    'Fay is graded, so she stays on her own.',
    'A group of one is saved as Not in a Group.',
  ]);
});
