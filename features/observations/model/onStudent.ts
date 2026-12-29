// What the teacher has noticed about one student, for their Profile on the iPhone: every note in full, a private one too,
// as the teacher holds the phone.
import { coverOf, readClassObservations, readToday } from '../../../data-api/classObservations.ts';
import { readTerms } from '../../../data-api/classes.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readMap } from '../../../data-api/observations.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { NoteCard } from './feed.ts';
import { cardMaker } from './feed.ts';
import type { FollowUpNamed } from './followUps.ts';
import { FOLLOW_UPS, longDay } from './followUps.ts';

interface PhoneNote {
  readonly card: NoteCard;
  /** "Fri, Oct 16 · 9:05 p.m." */
  readonly when: string;
  /** What it is about, under its words: "Private", the setting, the work, the competency, where it is quoted, its tags. */
  readonly about: readonly string[];
}

interface PhoneNotes {
  /** The newest first. */
  readonly notes: readonly PhoneNote[];
  readonly concerns: number;
  /** What a follow-up may say happened. */
  readonly kinds: readonly FollowUpNamed[];
}

export function readPhoneNotes(classId: ClassId, studentId: StudentId): PhoneNotes {
  const [all, today] = [readClassObservations(classId), readToday(classId)];
  const own = all.filter(note => note.studentId === studentId);
  const students = readStudents(classId, 'lastName');
  const about = { notes: all, students, terms: readTerms(classId), map: readMap(classId), today };
  const toCard = cardMaker(
    about,
    own.map(note => coverOf(note, new Set()).key),
  );
  return {
    notes: own.map(note => {
      const card = toCard(note);
      const { privacy, context, work, competency, quoted, tags } = card;
      return {
        card,
        when: [longDay(note.day, today), note.time].filter(Boolean).join(' · '),
        about: [privacy, context, work, competency, quoted, ...tags.map(({ name }) => name)].filter(Boolean),
      };
    }),
    concerns: own.filter(note => note.isOpenConcern).length,
    kinds: FOLLOW_UPS,
  };
}
