// Who has seen a bulletin, and who gave which reaction. For the teacher alone.
import { fieldsOf } from './check.ts';
import type { BulletinId, ClassId } from './ids.ts';
import './layer.ts';
import { BULLETIN_REACTIONS } from '../shared/bulletin-reactions.ts';
import { getBulletinSeen } from '../shared/data-bulletins.ts';
import type { Student } from './students.ts';
import { readStudents } from './students.ts';

type Person = Pick<Student, 'id' | 'name' | 'initials' | 'colour'>;

export interface WhoHasSeen {
  readonly notSeen: readonly Person[];
  readonly seen: readonly Person[];
  /** Each one given. */
  readonly reactions: readonly { readonly emoji: string; readonly name: string; readonly by: readonly Person[] }[];
  readonly paused: number;
  readonly withoutCard: number;
}

/** The six a student can give, in their order. */
export const REACTIONS: readonly string[] = BULLETIN_REACTIONS.map(({ emoji }) => emoji);

/** Null when it could not be read. */
export async function whoHasSeen(classId: ClassId, id: BulletinId): Promise<WhoHasSeen | null> {
  const answer = await getBulletinSeen(classId, id);
  if (!answer.ok) return null;
  const students = new Map<string, Student>(readStudents(classId, 'lastName').map(each => [each.id, each]));
  const people = (ids: readonly string[]): readonly Person[] =>
    ids.flatMap(each => {
      const student = students.get(each);
      return student ? { id: student.id, name: student.name, initials: student.initials, colour: student.colour } : [];
    });
  const given = fieldsOf(answer.reactions);
  return {
    notSeen: people(answer.not_seen),
    seen: people(answer.seen),
    reactions: BULLETIN_REACTIONS.map(({ id: word, emoji, name }) => ({
      emoji,
      name,
      by: people(Array.isArray(given[word]) ? given[word].map(String) : []),
    })).filter(({ by }) => by.length > 0),
    paused: answer.paused.length,
    withoutCard: answer.no_card.length,
  };
}
