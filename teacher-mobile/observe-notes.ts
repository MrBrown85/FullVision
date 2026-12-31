// @ts-check
/* observe-notes.ts: a class's observations as the Observe tab, Sweep and the follow-ups read them, and adding one. */
import type { ClassObservation } from '../data-api/classObservations.ts';
import { coverOf, readClassObservations, readToday } from '../data-api/classObservations.ts';
import { readTerms } from '../data-api/classes.ts';
import type { ClassId, ObservationId, StudentId } from '../data-api/ids.ts';
import { observationIdNow, studentIdNow, toClassId, toObservationId, toStudentId } from '../data-api/ids.ts';
import type { Added, NewObservation } from '../data-api/observations.ts';
import { addObservation, readMap } from '../data-api/observations.ts';
import { readStudents } from '../data-api/students.ts';
import type { NoteCard } from '../features/observations/model/feed.ts';
import { cardMaker } from '../features/observations/model/feed.ts';
import { obsPrivateLabelHtml, REFLECTION_OBS_CONTEXT } from '../shared/constants.ts';

/** The class a screen was given. Null for a teacher with none yet. */
export const classOf = (cid: string | null): ClassId | null => (cid ? toClassId(cid) : null);

export const studentsOf = (cid: string | null) => {
  const classId = classOf(cid);
  return classId ? readStudents(classId, 'lastName') : [];
};

export interface Notes {
  /** The last written first. */
  readonly notes: readonly ClassObservation[];
  /** What a note's card says: a private one's words only once Show is pressed. */
  readonly toCard: (note: ClassObservation) => NoteCard;
}

/** The private notes showing, by key. */
let showing: ReadonlySet<string> = new Set();

/** Shows a private note's words, or hides them. */
export function toggleWords(note: ClassObservation): void {
  const { key } = coverOf(note, showing);
  const next = new Set(showing);
  if (!next.delete(key)) next.add(key);
  showing = next;
}

/** All of them hidden again, as a screen opens. */
export function hideWords(): void {
  showing = new Set();
}

export function readNotes(cid: string | null): Notes {
  const classId = classOf(cid);
  const all = classId ? readClassObservations(classId) : [];
  const about = {
    notes: all,
    students: studentsOf(cid),
    terms: classId ? readTerms(classId) : [],
    map: classId ? readMap(classId) : [],
    today: classId ? readToday(classId) : '',
  };
  const notes = [...all].sort((a, b) => Date.parse(b.written) - Date.parse(a.written));
  return { notes, toCard: cardMaker(about, [...showing]) };
}

/** One student's copy of a note, by an id that the server may have changed since. */
export function findNote({ notes }: Notes, studentId: string, id: string): ClassObservation | null {
  const [who, which] = [studentIdNow(toStudentId(studentId)), observationIdNow(toObservationId(id))];
  return notes.find(note => note.studentId === who && note.id === which) ?? null;
}

const dated = (more: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-CA', { weekday: 'short', month: 'short', day: 'numeric', ...more });
const [DAY, DAY_YEAR] = [dated({}), dated({ year: 'numeric' })];
const TIME = new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit' });

/** "Fri, Oct 16", with the year when it is not this one: the day it was written, by the phone's own clock. */
export function dayWords({ written }: ClassObservation): string {
  const at = new Date(written);
  return (at.getFullYear() === new Date().getFullYear() ? DAY : DAY_YEAR).format(at);
}

/** "Fri, Oct 16 · 12:00 p.m." */
export const whenWords = (note: ClassObservation): string =>
  note.time ? `${dayWords(note)} · ${TIME.format(new Date(note.written))}` : dayWords(note);

/** The Private label, or '' for one that can leave the teacher. */
export const privateLabel = ({ type, isFromReflection }: Pick<ClassObservation, 'type' | 'isFromReflection'>): string =>
  obsPrivateLabelHtml({ sentiment: type, context: isFromReflection ? REFLECTION_OBS_CONTEXT : null });

export interface Kept {
  readonly added: Added;
  /** For Undo. Null when it wasn't kept. */
  readonly id: ObservationId | null;
}

/** What the phone says when one wasn't added. */
export const notSaved = (said: Added): string =>
  said === 'no room'
    ? "Couldn't save — local storage full. Try again after freeing space."
    : 'Failed to save — try again';

type Words = Omit<NewObservation, 'studentId' | 'assessmentId' | 'mapLineId'>;
type About = Partial<Pick<NewObservation, 'assessmentId' | 'mapLineId'>>;

/** Adds one observation about one student. */
export function addOne(classId: ClassId, about: StudentId, words: Words & About): Kept {
  const studentId = studentIdNow(about);
  const own = () => readClassObservations(classId).filter(note => note.studentId === studentId);
  const before = new Set(own().map(({ id }) => id));
  const added = addObservation(classId, { assessmentId: null, mapLineId: null, ...words, studentId });
  return { added, id: own().find(({ id }) => !before.has(id))?.id ?? null };
}
