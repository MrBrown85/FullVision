// A half-written note: what it holds, where it waits, and what typing, picking and adding do to it. The web's hook
// (web/useNote.ts) and the Mac both ask here, so a note is kept and sent the same way on each.
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { assessmentIdNow, studentIdNow } from '../../../data-api/ids.ts';
import type { Added, NewStarter } from '../../../data-api/observations.ts';
import { addObservation, addStarter, addTag, readStarters, readTags } from '../../../data-api/observations.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { Note, Picks } from './note.ts';
import { blankNote, withPicks, withStarter } from './note.ts';
import type { Token } from './shorthand.ts';
import { finished, parsed, replaced } from './shorthand.ts';
import { holds, starterFrom, starterIn } from './starters.ts';
import type { Suggestion } from './suggestions.ts';

export const DOOR = { readStudents, readTags, readStarters, addObservation, addTag, addStarter };
export type DraftDoor = typeof DOOR;

/** What the box was opened on. */
export interface Subject {
  readonly classId: ClassId;
  readonly studentIds: readonly StudentId[];
  /** The teacher can't change this work. */
  readonly workId: AssessmentId | null;
  /** They were a list to start from: the teacher can take some off and add others. */
  readonly canChange: boolean;
}

export interface Draft {
  readonly about: Subject;
  readonly text: string;
  readonly note: Note;
  readonly studentIds: readonly StudentId[];
}

/** A draft, and where the caret goes in it. Null leaves the caret where it is. */
export interface Written {
  readonly draft: Draft;
  readonly caret: number | null;
}

const subjectNow = (about: Subject): Subject => ({
  ...about,
  studentIds: about.studentIds.map(studentIdNow),
  workId: about.workId && assessmentIdNow(about.workId),
});

/** The same draft, once the server has named a student or the work it was begun on. */
export const draftNow = (draft: Draft): Draft => ({
  ...draft,
  about: subjectNow(draft.about),
  note: { ...draft.note, assessmentId: draft.note.assessmentId && assessmentIdNow(draft.note.assessmentId) },
  studentIds: joined(draft.studentIds.map(studentIdNow), []),
});

/** A half-written note waits by the student it is about or, begun from a list, by the work. */
export function keyOf(about: Subject): string {
  const { classId, canChange, studentIds, workId } = subjectNow(about);
  return [classId, canChange ? 'list' : studentIds[0], workId].join('|');
}

/** The box as it opens: blank, or all of what waited. Of a list that has changed since, those taken off stay off, and
    those added stay. */
export function openDraft(about: Subject, kept: Draft | null): Draft {
  if (!kept) return { about, text: '', note: blankNote(about.workId), studentIds: about.studentIds };
  const last = draftNow(kept);
  const [was, now] = [last.about.studentIds, last.studentIds];
  const stay = about.studentIds.filter(id => now.includes(id) || !was.includes(id));
  return {
    ...last,
    about,
    studentIds: joined(
      stay,
      now.filter(id => !was.includes(id)),
    ),
  };
}

/** With the students just pressed in the class list, which the box takes from it: `was` is who was picked there before.
    Those added in the box stay when Shift adds one more. */
export function pickedInto(
  draft: Draft,
  picked: readonly StudentId[],
  was: readonly StudentId[],
  isAdding: boolean,
): Draft {
  const own = draft.studentIds.filter(id => !was.includes(id) && !picked.includes(id));
  const studentIds = isAdding ? [...picked, ...own] : picked;
  return { ...draft, about: { ...draft.about, studentIds: picked }, studentIds };
}

/** Whether closing the box would lose anything. */
export function isBegun(draft: Draft): boolean {
  const { about, text, note, studentIds } = draft;
  const isPicked = note.type || note.context || note.tagIds.length || note.mapLineId;
  const isSame = studentIds.join() === about.studentIds.join() && note.assessmentId === about.workId;
  return text !== '' || Boolean(isPicked) || !isSame;
}

const joined = (ids: readonly StudentId[], more: readonly StudentId[]) => [...new Set([...ids, ...more])];

export const tagsFor = ({ about }: Draft, door: DraftDoor) => door.readTags(about.classId).flatMap(({ tags }) => tags);

/** Those @name can add. Where they are fixed, it stays in the words. */
export const namedFor = ({ about }: Draft, door: DraftDoor) =>
  about.canChange ? door.readStudents(about.classId, 'lastName') : [];

const withAll = (draft: Draft, picks: Picks & { readonly students: readonly Student[] }): Draft => ({
  ...draft,
  note: withPicks(draft.note, picks),
  studentIds: joined(
    draft.studentIds,
    picks.students.map(({ id }) => id),
  ),
});

/** Once something is typed: a shorthand a space has just finished becomes a pick. */
export function draftTyped(draft: Draft, caret: number, door: DraftDoor = DOOR): Written {
  const done = finished(draft.text, caret, tagsFor(draft, door), namedFor(draft, door));
  if (!done) return { draft, caret: null };
  return { draft: { ...withAll(draft, done), text: done.typed.text }, caret: done.typed.caret };
}

/** With a tag of the class's own, made if it is new. */
export function withNewTag(draft: Draft, name: string, door: DraftDoor = DOOR): Draft {
  const id = door.addTag(draft.about.classId, name);
  return id ? { ...draft, note: { ...draft.note, tagIds: [...new Set([...draft.note.tagIds, id])] } } : draft;
}

function withLine(draft: Draft, line: Suggestion, door: DraftDoor): Draft {
  const none = { students: [], tags: [], type: null };
  switch (line.does) {
    case 'starter':
      return { ...draft, note: withStarter(draft.note, line.starter) };
    case 'student':
      return withAll(draft, { ...none, students: [line.student] });
    case 'tag':
      return withAll(draft, { ...none, tags: [line.tag] });
    case 'type':
      return withAll(draft, { ...none, type: line.type });
    case 'newTag':
      return withNewTag(draft, line.name, door);
    case 'edit':
      return draft;
  }
}

/** With a suggestion picked, in place of the words from `start` to `end`: a starter's sentence goes there. */
export function draftTook(
  draft: Draft,
  line: Suggestion,
  { start, end }: Pick<Token, 'start' | 'end'>,
  door: DraftDoor = DOOR,
): Written {
  const { text, caret } = replaced(draft.text, { start, end }, line.does === 'starter' ? line.starter.text : '');
  return { draft: { ...withLine(draft, line, door), text }, caret };
}

/** The note as a sentence for anyone. A class's own tags stay with the class. */
export function starterOf(draft: Draft, door: DraftDoor = DOOR): NewStarter {
  const { classId } = draft.about;
  const students = door.readStudents(classId, 'lastName').filter(({ id }) => draft.studentIds.includes(id));
  const { text, ...picks } = starterFrom(draft.text, students, tagsFor(draft, door), namedFor(draft, door));
  const { type, context, tagIds } = withPicks(draft.note, picks);
  return { text, type, context, tagIds: tagIds.filter(id => !id.startsWith('tag:')) };
}

/** Keeps a starter. The words in the box now count as written from it. Null when the device is full. */
export function starterKept(draft: Draft, starter: NewStarter, door: DraftDoor = DOOR): Draft | null {
  if (!door.addStarter(starter)) return null;
  const sentence = holds(draft.text, starter.text) ? starter.text : draft.note.sentence;
  return { ...draft, note: { ...draft.note, sentence } };
}

export interface Sent {
  /** What is left in the box: nothing, or the note for those it wasn't kept for. */
  readonly draft: Draft;
  /** Null when nothing was tried, and nothing is wrong. */
  readonly added: Added | null;
  /** After a concern, the ones it was kept for who aren't flagged. */
  readonly toFlag: readonly Student[];
}

/** Adds it, one observation for each student. With no words, a flag already `offered` stays on offer. */
export function draftAdded(draft: Draft, offered: readonly Student[], door: DraftDoor = DOOR): Sent {
  const now = draftNow(draft);
  const { text, ...picks } = parsed(now.text, tagsFor(now, door), namedFor(now, door));
  const full = { ...withAll(now, picks), text };
  const { about, note, studentIds } = full;
  if (!text && offered.length) return { draft: full, added: null, toFlag: offered };
  if (!studentIds.length) return { draft: full, added: null, toFlag: [] };
  const starterId = starterIn(text, note.sentence, door.readStarters())?.id ?? null;
  const all = studentIds.map(studentId => ({
    studentId,
    added: door.addObservation(about.classId, { ...note, text, starterId, studentId }),
  }));
  // With no room on the device it is still sent.
  const isKept = (added: Added) => added === 'added' || added === 'no room';
  const kept = all.filter(({ added }) => isKept(added)).map(({ studentId }) => studentId);
  const isDone = kept.length === all.length;
  // Only the ones it wasn't kept for are tried again.
  const left = about.canChange ? studentIds.filter(id => !kept.includes(id)) : studentIds;
  const flagless = door
    .readStudents(about.classId, 'lastName')
    .filter(({ id, flagged }) => !flagged && kept.includes(id));
  return {
    draft: isDone ? openDraft({ ...about, studentIds: left }, null) : { ...full, studentIds: left },
    added: all.find(({ added }) => added !== 'added')?.added ?? 'added',
    toFlag: note.type === 'concern' ? flagless : [],
  };
}
