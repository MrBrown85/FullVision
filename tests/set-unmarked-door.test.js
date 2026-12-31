/**
 * Grades: Set Unmarked To gives every blank student full marks or Complete at once, on the new layer the live site runs on.
 * Blank is no grade, no status and no comment of the student's own, so a comment can't turn into full marks unseen. The rule:
 * docs/decisions/topics/grades.md, "Missing, Excused, Late and Blank".
 */
import { beforeAll, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const CLASS = 'dune-class';
const STUDENTS = ['ash', 'birch', 'cedar', 'elm'];
let door;
beforeAll(async () => {
  useDoor();
  door = {
    ...(await import('../data-api/fills.ts')),
    ...(await import('../data-api/marks.ts')),
    ...(await import('../data-api/undo.ts')),
  };
});

it.each([
  ['points', { points: 12, outOf: null }, 'points', 20],
  ['complete', { complete: false }, 'complete', 'complete'],
])(
  'on %s work it fills the blank student, and not one with a comment, a grade or a status',
  async (scoring, put, field) => {
    const work = 'quiz';
    await openOnDoor({
      id: CLASS,
      fields: { name: 'Science 8', grade: '8' },
      things: [
        ['assessment', work, { title: 'Quiz', assigned: '2026-10-05', scoring, outOf: 20 }],
        ...STUDENTS.flatMap(id => studentNamed(id, id, 'Dune')),
      ],
      marks: [
        { student: 'birch', work, part: 'comment', put: 'See me about question 3.' },
        { student: 'cedar', work, part: 'score', put },
        { student: 'elm', work, part: 'status', put: 'late' },
      ],
    });
    const said = () =>
      Object.fromEntries(
        STUDENTS.map(studentId => [studentId, door.readMark({ classId: CLASS, studentId, assessmentId: work })[field]]),
      );
    const before = said();
    expect(before).toMatchObject({ ash: null, birch: null, elm: null });

    const { count, change } = door.fillUnmarked(CLASS, work);
    expect(count).toBe(1);
    expect(said()).toEqual({ ...before, ash: said().ash });
    expect(said().ash).not.toBeNull();

    door.undoChange(change);
    expect(said()).toEqual(before);
  },
);
