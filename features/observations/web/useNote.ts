import { useMemo, useRef, useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { ClassId, TagId } from '../../../data-api/ids.ts';
import type { Added, NewStarter, Starter } from '../../../data-api/observations.ts';
import { addStarter, addTag, readStarters, readTags } from '../../../data-api/observations.ts';
import { keepUnsaved } from '../../../data-api/saving.ts';
import type { Student } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Note } from '../model/note.ts';
import { blankNote, refusedWords, toggled, withPicks, withStarter } from '../model/note.ts';
import type { Token, Typed } from '../model/shorthand.ts';
import { finished, parsed, replaced } from '../model/shorthand.ts';
import { holds, starterIn } from '../model/starters.ts';
import type { Suggestion } from '../model/suggestions.ts';
import { useWho } from './useWho.ts';

/** Who, and what work, an observation is about. The teacher can't change the work. */
export interface About {
  readonly students: readonly Student[];
  readonly assessment: Pick<Assessment, 'id' | 'title'> | null;
  /** They were a list to start from: the teacher can take some off and add others. */
  readonly canChange?: boolean;
}

/** Words not added yet, by what they are about. They wait here while FullVision is open. */
const unsent = new Map<string, string>();

/** What is in the box. A caret moves there, and the box takes the keyboard. */
function useWords(key: string) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [words, setWords] = useState<{ readonly text: string; readonly caret: number | null }>(() => {
    const text = unsent.get(key) ?? '';
    return { text, caret: text.length };
  });
  const write = (text: string, caret: number | null = null) => {
    setWords({ text, caret });
    if (text) unsent.set(key, text);
    else unsent.delete(key);
    keepUnsaved(`observation|${key}`, text !== '');
  };
  return { box, words, write, focus: () => box.current?.focus() };
}

/** What the class's tags and the teacher's starters are now. */
function useChoices(classId: ClassId) {
  const groups = useDoor(() => readTags(classId));
  const starters = useDoor(readStarters);
  return { groups, starters, tags: useMemo(() => groups.flatMap(group => group.tags), [groups]) };
}

/** What a pick does to the note, and to the words. */
function picksOf(
  classId: ClassId,
  { box, words, write }: ReturnType<typeof useWords>,
  change: (more: (note: Note) => Note) => void,
  include: (students: readonly Student[]) => void,
) {
  const put = ({ text, caret }: Typed) => write(text, caret);
  /** Its sentence goes where the shorthand was, or at the caret. */
  const putStarter = (starter: Starter, at?: Token) => {
    const { selectionStart: start = words.text.length, selectionEnd: end = start } = box.current ?? {};
    change(note => withStarter(note, starter));
    put(replaced(words.text, at ?? { start, end }, starter.text));
  };
  const makeTag = (name: string) => {
    const id = addTag(classId, name);
    if (id) change(note => ({ ...note, tagIds: [...new Set([...note.tagIds, id])] }));
  };
  /** What was picked from the shorthand's list, which takes the shorthand's place. */
  const take = (line: Exclude<Suggestion, { does: 'edit' }>, at: Token) => {
    if (line.does === 'starter') return putStarter(line.starter, at);
    if (line.does === 'student') include([line.student]);
    if (line.does === 'newTag') makeTag(line.name);
    if (line.does === 'tag') change(note => withPicks(note, { tags: [line.tag], type: null }));
    if (line.does === 'type') change(note => withPicks(note, { tags: [], type: line.type }));
    put(replaced(words.text, at));
  };
  const set = (more: Partial<Note>) => change(note => ({ ...note, ...more }));
  const toggleTag = (id: TagId) => change(note => ({ ...note, tagIds: toggled(note.tagIds, id) }));
  return { putStarter, makeTag, take, set, toggleTag };
}

/** Words begun wait by the student they are about, or, begun from a list, by the work. */
const keyOf = (classId: ClassId, { students, assessment, canChange }: About): string =>
  [classId, canChange ? 'list' : students[0]?.id, assessment?.id].join('|');

/** What came of adding it: why it wasn't kept, and, after a concern, the students to offer to flag. */
function useOutcome() {
  const [problem, setProblem] = useState<{ readonly isBlank: boolean; readonly words: string } | null>(null);
  const [toFlag, setToFlag] = useState<readonly Student[]>([]);
  const refuse = (added: Added) => setProblem({ isBlank: added === 'no words', words: refusedWords(added) });
  return { problem, refuse, forgive: () => setProblem(null), toFlag, setToFlag };
}

/** An observation being written, and adding it. */
export function useNote(classId: ClassId, about: About, onDone: () => void) {
  const { students, assessment, canChange = false } = about;
  const blank = blankNote(assessment?.id ?? null);
  const [note, setNote] = useState(blank);
  const outcome = useOutcome();
  const typing = useWords(keyOf(classId, about));
  const choices = useChoices(classId);
  const who = useWho(classId, students, canChange);
  const { words, write } = typing;
  /** Answers whether what was typed finished a shorthand. */
  const type = (text: string, caret: number): boolean => {
    outcome.forgive();
    const done = finished(text, caret, choices.tags, who.named);
    if (done) setNote(withPicks(note, done));
    if (done?.students.length) who.include(done.students);
    write(done?.typed.text ?? text, done ? done.typed.caret : null);
    return done !== null;
  };
  const add = () => {
    const { text, ...picks } = parsed(words.text, choices.tags, who.named);
    const full = withPicks(note, picks);
    const whom = who.include(picks.students);
    const starterId = starterIn(text, full.sentence, choices.starters)?.id ?? null;
    const { added, left, flagless } = who.send(whom, { ...full, text, starterId });
    const isKept = whom.length > 0 && !left.length;
    const toFlag = full.type === 'concern' ? flagless : [];
    outcome.refuse(added);
    outcome.setToFlag(toFlag);
    write(isKept ? '' : text, isKept ? 0 : text.length);
    setNote(isKept ? blank : full);
    if (!whom.length) who.setIsPicking(true);
    else if (added === 'added' && !toFlag.length) onDone();
  };
  const saveStarter = (starter: NewStarter) => {
    if (!addStarter(starter)) return outcome.refuse('no room');
    // The words in the box now count as written from it.
    if (holds(words.text, starter.text)) setNote({ ...note, sentence: starter.text });
  };
  const tagged = note.tagIds.flatMap(id => choices.tags.filter(tag => tag.id === id));
  const picks = picksOf(classId, typing, setNote, who.include);
  return { ...typing, ...choices, ...picks, ...outcome, note, tagged, who, assessment, type, add, saveStarter };
}

export type Writing = ReturnType<typeof useNote>;
