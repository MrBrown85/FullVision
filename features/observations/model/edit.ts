// One note open to change: what its window says of it, and what a change may keep. Nothing is saved until Save.
import { kept } from '../../../data-api/changes.ts';
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { readClassObservations, readToday } from '../../../data-api/classObservations.ts';
import { readTerms } from '../../../data-api/classes.ts';
import type { ClassId, ObservationId, StudentId } from '../../../data-api/ids.ts';
import { observationIdNow, studentIdNow, toObservationId, toStudentId } from '../../../data-api/ids.ts';
import type { NewStarter, TagGroup } from '../../../data-api/observations.ts';
import { readMap, readTags } from '../../../data-api/observations.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { ContextNamed, TypeNamed } from './box.ts';
import type { NoteCard } from './feed.ts';
import { cardMaker } from './feed.ts';
import type { FollowUpNamed } from './followUps.ts';
import { FOLLOW_UPS, longDay } from './followUps.ts';
import { CONTEXTS, TYPES } from './kinds.ts';

export interface OpenNote {
  readonly note: ClassObservation;
  /** What its card says, its words with it when `uncovered` names it. */
  readonly card: NoteCard;
  /** "Fri, Oct 16". */
  readonly day: string;
  /** "Fri, Oct 16 · 12:00 p.m." */
  readonly when: string;
  /** Said of one a report quotes, in two parts. Null for none. */
  readonly notice: readonly string[] | null;
}

export function noticeOf(quoted: string): OpenNote['notice'] {
  if (!quoted) return null;
  const lead = quoted === 'Quoted' ? 'Quoted in a report.' : `${quoted}.`;
  return [lead, `Changes here show in ${quoted.includes('Reports ') ? 'those reports' : 'that report'}.`];
}

/** One student's copy of a note. Null once it is gone. `uncovered` holds its key once its private words are asked for. */
export const readNote = kept(
  (classId: ClassId, studentId: StudentId, id: ObservationId, uncovered: readonly string[]): OpenNote | null => {
    const [who, which] = [studentIdNow(studentId), observationIdNow(id)];
    const notes = readClassObservations(classId);
    const note = notes.find(each => each.id === which && each.studentId === who);
    if (!note) return null;
    const today = readToday(classId);
    const students = readStudents(classId, 'lastName');
    const about = { notes, students, terms: readTerms(classId), map: readMap(classId), today };
    const card = cardMaker(about, uncovered)(note);
    const day = longDay(note.day, today);
    return { note, card, day, when: note.time ? `${day} · ${note.time}` : day, notice: noticeOf(card.quoted) };
  },
);

/** The key its card goes by now (`coverOf`), once the server has named it or its student. */
export const keyNow = ({ studentId, id }: { readonly studentId: StudentId; readonly id: ObservationId }): string =>
  `${studentIdNow(studentId)}|${observationIdNow(id)}`;

/** The same keys, once the server has named what they are of. */
export const keysNow = (keys: readonly string[]): readonly string[] =>
  keys.map(key => {
    const [student, note] = key.split('|');
    return student && note ? keyNow({ studentId: toStudentId(student), id: toObservationId(note) }) : key;
  });

/** What its window, and a follow-up's, are given to choose from. */
interface EditChoices {
  readonly types: readonly TypeNamed[];
  readonly contexts: readonly ContextNamed[];
  readonly tags: readonly TagGroup[];
  readonly followUps: readonly FollowUpNamed[];
}

export const readEditChoices = kept((classId: ClassId): EditChoices => ({
  types: TYPES.map(({ id, name }) => ({ id, name })),
  contexts: CONTEXTS,
  tags: readTags(classId),
  followUps: FOLLOW_UPS,
}));

/** What can be changed of it. */
export const changeable = ({ text, type, context, tags }: ClassObservation): NewStarter => ({
  text,
  type,
  context,
  tagIds: tags.map(({ id }) => id),
});

export const isChanged = (was: NewStarter, now: NewStarter): boolean =>
  was.text !== now.text ||
  was.type !== now.type ||
  was.context !== now.context ||
  was.tagIds.join('|') !== now.tagIds.join('|');

/** Its first line, for the window of a follow-up. */
export function firstLine(text: string): string {
  const [line = ''] = text.split('\n');
  return line.length > 140 ? `${line.slice(0, 139)}…` : line;
}
