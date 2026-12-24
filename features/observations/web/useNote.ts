import { useEffect, useMemo, useRef, useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { onChange } from '../../../data-api/changes.ts';
import type { ClassId, RowId, StudentId, TagId } from '../../../data-api/ids.ts';
import type { Added, NewStarter, Starter } from '../../../data-api/observations.ts';
import { readStarters, readTags } from '../../../data-api/observations.ts';
import { keepUnsaved } from '../../../data-api/saving.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor, useWritingKept } from '../../../data-api/useDoor.ts';
import type { Draft, Written } from '../model/draft.ts';
import {
  draftAdded,
  draftNow,
  draftTook,
  draftTyped,
  isBegun,
  keyOf,
  openDraft,
  pickedInto,
  starterKept,
  withNewTag,
} from '../model/draft.ts';
import type { Note } from '../model/note.ts';
import { toggled } from '../model/filters.ts';
import { refusedWords } from '../model/note.ts';
import type { Token } from '../model/shorthand.ts';
import type { Suggestion } from '../model/suggestions.ts';

/** Who, and what work, an observation is about. The teacher can't change the work. */
export interface About {
  readonly students: readonly Student[];
  readonly assessment: Pick<Assessment, 'id' | 'title'> | null;
  /** They were a list to start from: the teacher can take some off and add others. */
  readonly canChange?: boolean;
  /** The line of the learning map it starts linked to. */
  readonly mapLineId?: RowId | null;
  /** The box is always on the page, so the keyboard doesn't go to it as the page opens. */
  readonly isAlwaysOpen?: boolean;
}

/** A press on a name in the class list beside the page. */
export interface Pressed {
  /** Who is picked there now, and who was. */
  readonly picked: readonly StudentId[];
  readonly was: readonly StudentId[];
  /** Shift was down. */
  readonly isAdding: boolean;
}

/** Notes not added yet, each with the line of the learning map its box started on. They wait here while FullVision is open. */
let unsent: readonly { readonly draft: Draft; readonly line: RowId | null }[] = [];
const isAbout = (about: Draft['about'], line: RowId | null) => (each: (typeof unsent)[number]) =>
  keyOf(each.draft.about) === keyOf(about) && each.line === line;

/** Linked to the line it starts on. One that waited keeps what it was linked to. */
function draftOf(about: Draft['about'], line: RowId | null): Draft {
  const waited = unsent.find(isAbout(about, line));
  const draft = openDraft(about, waited?.draft ?? null);
  return waited ? draft : { ...draft, note: { ...draft.note, mapLineId: line } };
}

/** Nothing but the link it started with. */
const isUntouched = ({ about, ...draft }: Draft) =>
  !isBegun({ ...draft, about, note: { ...draft.note, mapLineId: null } });

/** What is in the box. A caret moves there, and the box takes the keyboard. */
function useDraft(classId: ClassId, asked: About) {
  const { students, assessment, canChange = false, isAlwaysOpen, mapLineId: line = null } = asked;
  const box = useRef<HTMLTextAreaElement>(null);
  const [written, setWritten] = useState<Written>(() => {
    const about = { classId, studentIds: students.map(({ id }) => id), workId: assessment?.id ?? null, canChange };
    const draft = draftOf(about, line);
    return { draft, caret: isAlwaysOpen ? null : draft.text.length };
  });
  const write = (next: Written) => {
    const isThis = isAbout(next.draft.about, line);
    const isKept = isBegun(next.draft) && !(line && isUntouched(next.draft));
    setWritten(next);
    unsent = [...unsent.filter(each => !isThis(each)), ...(isKept ? [{ draft: next.draft, line }] : [])];
    keepUnsaved('observation', unsent.length > 0);
  };
  useWritingKept(`observation|${keyOf(written.draft.about)}|${line ?? ''}`, written.draft.text);
  const follow = () => setWritten(({ draft }) => ({ draft: draftNow(draft), caret: null }));
  useEffect(() => onChange(({ moved }) => moved.length && follow()), []);
  return { box, written, write, focus: () => box.current?.focus() };
}

/** What the class's tags and the teacher's starters are now. */
function useChoices(classId: ClassId) {
  const groups = useDoor(() => readTags(classId));
  const starters = useDoor(readStarters);
  return { groups, starters, tags: useMemo(() => groups.flatMap(group => group.tags), [groups]) };
}

/** The students it is for, and the ones to choose from. */
function useWho(classId: ClassId, first: readonly Student[], draft: Draft, change: (more: Partial<Draft>) => void) {
  const everyone = useDoor(() => readStudents(classId, 'lastName'));
  const [isPicking, setIsPicking] = useState(false);
  const { studentIds, about } = draft;
  const students = studentIds.flatMap(id => [...everyone, ...first].find(each => each.id === id) ?? []);
  const toggle = ({ id }: { readonly id: StudentId }) =>
    change({ studentIds: studentIds.includes(id) ? studentIds.filter(each => each !== id) : [...studentIds, id] });
  // Where they are fixed, @name stays in the words.
  const named = about.canChange ? everyone : [];
  return { students, toggle, canChange: about.canChange, everyone, named, isPicking, setIsPicking };
}

/** What a pick does to the note, and to the words. */
function picksOf({ box, written, write }: ReturnType<typeof useDraft>) {
  const { draft } = written;
  const { text, note } = draft;
  const change = (more: Partial<Draft>) => write({ draft: { ...draft, ...more }, caret: null });
  const set = (more: Partial<Note>) => change({ note: { ...note, ...more } });
  /** What was picked from the shorthand's list, which takes the shorthand's place. */
  const take = (line: Suggestion, at: Pick<Token, 'start' | 'end'>) => write(draftTook(draft, line, at));
  /** Its sentence goes at the caret. */
  const putStarter = (starter: Starter) => {
    const { selectionStart: start = text.length, selectionEnd: end = start } = box.current ?? {};
    take({ does: 'starter', starter }, { start, end });
  };
  const makeTag = (name: string) => change(withNewTag(draft, name));
  const toggleTag = (id: TagId) => set({ tagIds: toggled(note.tagIds, id) });
  /** Those just pressed in the class list. The keyboard stays there. */
  const press = ({ picked, was, isAdding }: Pressed) =>
    write({ draft: pickedInto(draft, picked, was, isAdding), caret: null });
  return { change, putStarter, makeTag, take, set, toggleTag, press };
}

/** What came of adding it: why it wasn't kept, and, after a concern, the students to offer to flag. */
function useOutcome() {
  const [problem, setProblem] = useState<{ readonly isBlank: boolean; readonly words: string } | null>(null);
  const [toFlag, setToFlag] = useState<readonly Student[]>([]);
  const refuse = (added: Added) => setProblem({ isBlank: added === 'no words', words: refusedWords(added) });
  return { problem, refuse, forgive: () => setProblem(null), toFlag, setToFlag };
}

/** An observation being written, and adding it. */
export function useNote(classId: ClassId, about: About, onDone: () => void) {
  const outcome = useOutcome();
  const typing = useDraft(classId, about);
  const choices = useChoices(classId);
  const { written, write } = typing;
  const { draft } = written;
  const { note } = draft;
  const picks = picksOf(typing);
  const who = useWho(classId, about.students, draft, picks.change);
  /** Answers whether what was typed finished a shorthand. */
  const type = (text: string, caret: number): boolean => {
    outcome.forgive();
    const next = draftTyped({ ...draft, text }, caret);
    write(next);
    return next.caret !== null;
  };
  const add = () => {
    const { draft: left, added, toFlag } = draftAdded(draft, outcome.toFlag);
    outcome.setToFlag(toFlag);
    // The next one in this box starts linked to the same line.
    const line = added === 'added' ? about.mapLineId : null;
    const next = line ? { ...left, note: { ...left.note, mapLineId: line } } : left;
    write({ draft: next, caret: next.text.length });
    if (!added) return who.setIsPicking(!toFlag.length);
    outcome.refuse(added);
    if (added === 'added' && !toFlag.length) onDone();
  };
  const saveStarter = (starter: NewStarter) => {
    const kept = starterKept(draft, starter);
    if (kept) picks.change(kept);
    else outcome.refuse('no room');
  };
  const tagged = note.tagIds.flatMap(id => choices.tags.filter(tag => tag.id === id));
  const { assessment } = about;
  return { ...typing, ...choices, ...picks, ...outcome, note, tagged, who, assessment, type, add, saveStarter };
}

export type Writing = ReturnType<typeof useNote>;
