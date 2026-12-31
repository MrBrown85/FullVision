// Who has seen a bulletin, and who gave which reaction. For the teacher alone.
import { BULLETIN_REACTIONS, reactionWord } from '../shared/bulletin-reactions.ts';
import { askReaders, readAudience, seenBy } from './bulletinReaders.ts';
import type { BulletinId, ClassId, StudentId } from './ids.ts';
import { readStudents } from './students.ts';

interface Person {
  readonly id: StudentId;
  readonly name: string;
  readonly initials: string;
  readonly colour: string;
}

interface ReactionGiven {
  readonly emoji: string;
  readonly name: string;
  readonly by: readonly Person[];
}

export interface WhoHasSeen {
  readonly notSeen: readonly Person[];
  readonly seen: readonly Person[];
  /** Each one given. */
  readonly reactions: readonly ReactionGiven[];
  readonly paused: number;
  readonly withoutCard: number;
  /** Those of them still in the class. */
  readonly pausedStudents: readonly Person[];
  readonly studentsWithoutCard: readonly Person[];
}

/** The six a student can give, in their order. */
export const REACTIONS: readonly string[] = BULLETIN_REACTIONS.map(({ emoji }) => emoji);

/** Null when it could not be read. */
export async function whoHasSeen(classId: ClassId, id: BulletinId): Promise<WhoHasSeen | null> {
  const audience = (await askReaders(classId)) ? readAudience(classId) : null;
  if (!audience?.asked.includes(id)) return null;
  const students = new Map(readStudents(classId, 'lastName').map(student => [student.id, student]));
  const people = (ids: readonly StudentId[]): WhoHasSeen['seen'] =>
    ids.flatMap(each => {
      const student = students.get(each);
      return student ? { id: student.id, name: student.name, initials: student.initials, colour: student.colour } : [];
    });
  const by = seenBy(audience, id);
  const seen = by.map(({ student }) => student);
  return {
    notSeen: people(audience.canSee.filter(student => !seen.includes(student))),
    seen: people(seen),
    reactions: BULLETIN_REACTIONS.map(({ id: word, emoji, name }) => ({
      emoji,
      name,
      by: people(by.filter(({ reaction }) => reactionWord(reaction) === word).map(({ student }) => student)),
    })).filter(({ by: gave }) => gave.length > 0),
    paused: audience.paused.length,
    withoutCard: audience.withoutCard.length,
    pausedStudents: people(audience.paused),
    studentsWithoutCard: people(audience.withoutCard),
  };
}
