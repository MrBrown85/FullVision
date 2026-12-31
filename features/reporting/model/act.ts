// What a press on Write Comments does to the comment. Each saves at once and answers with what to tell the teacher, and
// how to take it back when it can be.
import { sentencesOf } from '../../../data-api/commentEngine.ts';
import type { Attendance, CommentPlace } from '../../../data-api/commentSaved.ts';
import { readSavedComment, saveAttendance, saveCommentChange } from '../../../data-api/commentSaved.ts';
import { toAssessmentId } from '../../../data-api/ids.ts';
import { alignRows } from './align.ts';
import type { Change } from './checks.ts';
import { stopsApproval } from './checks.ts';
import type { ClassLineKind } from './classLines.ts';
import { sayLine } from './classLines.ts';
import type { Desk } from './desk.ts';
import { backTo, commit, keep, readDesk, recordOf, saveOwn, usesOf } from './desk.ts';
import { generated, hasNoMarks, redrawn } from './generate.ts';
import { choiceWith, habitSwitch, namingHabit, ratingsWith, REDRAWN } from './habits.ts';
import type { BoxKey } from './parts.ts';
import { BOX_STEPS, insertAt, isBestPiece, placeFor } from './parts.ts';
import type { Row } from './rows.ts';
import { asWritten, bankRow, classRow, compose, ended, isTheirs, sameWords, sentenceNamed, typedRow } from './rows.ts';
import type { SayThis } from './say.ts';
import { namingPiece, sentenceFor } from './say.ts';
import { underNewName } from './who.ts';

/** Said once, with a way to take it back. */
export interface Told {
  readonly words: string;
  readonly undo: (() => void) | null;
}
const NOTHING_FITS: Told = { words: 'No other sentence fits.', undo: null };

/** Sentences Generate took out that were nobody's, by comment: one that comes back is nobody's again. */
const takenOut = new Map<string, Set<string>>();
const takenFrom = ({ classId, studentId, report }: CommentPlace): Set<string> => {
  const key = `${classId}|${studentId}|${report}`;
  const had = takenOut.get(key) ?? new Set<string>();
  takenOut.set(key, had);
  return had;
};

const plural = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

/** null: nothing to say. noMarks: there is nothing to draft from. */
export function generate(desk: Desk): Told | 'noMarks' | null {
  if (hasNoMarks(desk.facts)) return 'noMarks';
  const next = generated(desk);
  if (!next) return null;
  desk.rows.filter(({ isEarlier }) => isEarlier).forEach(({ text }) => takenFrom(desk.place).add(text));
  const undo = backTo(desk);
  commit(desk, next.rows, { seed: next.seed });
  if (!desk.words) return null;
  const theirs = new Set(desk.rows.filter(isTheirs).map(({ text }) => text));
  const kept = next.rows.filter(({ text }) => theirs.has(text)).flatMap(({ text }) => sentencesOf(text)).length;
  const words = kept
    ? `Replaced, with ${plural(kept, 'sentence')} from the earlier comment.`
    : 'Replaced with a new version.';
  return { words, undo };
}

/** What each typing last saved, so one that changed nothing saves nothing over a newer comment from another device. */
const typed = new WeakMap<Desk, string>();

/** Saves what is in the typing box, for the comment it was opened on. `begun`: that comment as typing began. */
export function saveTyped(begun: Desk, text: string): void {
  const words = text.trimEnd();
  if (words === (typed.get(begun) ?? begun.words)) return;
  typed.set(begun, words);
  const desk = { ...begun, saved: readSavedComment(begun.place) };
  const rows = sameWords(words, begun.words) ? begun.rows : alignRows(begun.rows, words, takenFrom(begun.place));
  keep(desk, rows);
  saveOwn(desk.place, { words, record: recordOf(desk, rows) });
}

/** Typing is over. Undo puts the comment back as it was before. */
export function endTyping(begun: Desk, text: string): Told | null {
  saveTyped(begun, text);
  return text.trim() === begun.words.trim() ? null : { words: 'Comment changed.', undo: backTo(begun) };
}

/** Escape: the comment as it was before typing. */
export function dropTyped(begun: Desk): void {
  if (typed.has(begun)) backTo(begun)();
}

const without = (rows: readonly Row[], at: number): readonly Row[] => rows.filter((_, i) => i !== at);
const withRow = (rows: readonly Row[], at: number, row: Row): readonly Row[] =>
  rows.map((each, i) => (i === at ? row : each));

export function removeSentence(desk: Desk, at: number): Told {
  const undo = backTo(desk);
  commit(desk, without(desk.rows, at), { isOrdered: true });
  return { words: 'Removed from the comment.', undo };
}

/** A sentence changed in its box is the teacher's. Emptied, it stays as it was: only ✕ takes one out. */
export function changeSentence(desk: Desk, at: number, typed: string): void {
  const [row, text] = [desk.rows[at], ended(typed)];
  if (!row || !text || text === row.text) return;
  const isEdited = text !== row.drafted || row.isEarlier;
  const changed = { ...row, text, isEdited, isEarlier: false, isKept: false, words: '' };
  const drafted = row.isEarlier || row.words ? null : row.drafted;
  commit(desk, withRow(desk.rows, at, row.words ? typedRow(text, { box: 'voice' }) : { ...changed, drafted }));
}

/** Moves a sentence in front of another, or after it. */
export function moveSentence(desk: Desk, at: number, to: number): Told | null {
  const [row, target] = [desk.rows[at], desk.rows[to]];
  if (!row || !target || row === target) return null;
  const undo = backTo(desk);
  const rest = without(desk.rows, at);
  commit(desk, insertAt(rest, rest.indexOf(target) + (to > at ? 1 : 0), row), { isOrdered: true });
  return { words: 'Moved.', undo };
}

export const takeWay = (desk: Desk, at: number, row: Row): void => commit(desk, withRow(desk.rows, at, row));

/** The id of the row put in, so its sentence can be ringed. */
export type Added = { readonly added: string } | Told | null;

export function say(desk: Desk, asked: SayThis): Added {
  const uses = usesOf(desk);
  const at = asked.box === 'best' ? desk.rows.findIndex(isBestPiece) : -1;
  const named = desk.rows[at];
  if (named) return nameInstead(desk, at, named, asked.fact);
  const row = sentenceFor(desk, asked, uses);
  if (!row) return NOTHING_FITS;
  if (asked.box === 'best' && asked.fact) savePiece(desk, asked.fact);
  commit(desk, insertAt(desk.rows, placeFor(desk.rows, asked.box), row), { isOrdered: true });
  return { added: row.id };
}

function savePiece({ place, facts }: Desk, fact: string): void {
  const piece = facts.work.find(({ id }) => `work:${id}` === fact);
  if (piece) saveCommentChange(place, { piece: toAssessmentId(piece.id) });
}

/** Undo names the first piece again, in the comment and for the next Generate. */
function nameInstead(desk: Desk, at: number, row: Row, fact: string): Told {
  const next = namingPiece(desk, row, fact, usesOf(desk));
  if (!next) return NOTHING_FITS;
  const undo = backTo(desk);
  const before = desk.saved.piece ?? desk.facts.work.find(({ id }) => row.rests?.factKeys.includes(`work:${id}`))?.id;
  savePiece(desk, fact);
  commit(desk, withRow(desk.rows, at, next));
  const putBack = () => {
    if (before) saveCommentChange(desk.place, { piece: toAssessmentId(before) });
    undo();
  };
  return { words: 'Named instead.', undo: putBack };
}

export function sayClassLine(desk: Desk, kind: ClassLineKind): void {
  const rows = sayLine(desk, kind);
  if (rows !== desk.rows) commit(desk, rows);
}

/** A sentence of the teacher's own, in the box it was written in. `step`: the Required part it was written for. */
export function writeSentence(desk: Desk, box: BoxKey, typed: string, step: string | null = null): Added {
  const text = ended(typed);
  if (!text) return null;
  const row = typedRow(
    text,
    step ? { step } : { box: box in BOX_STEPS || box === 'voice' || box === 'class' ? box : null },
  );
  commit(desk, insertAt(desk.rows, placeFor(desk.rows, box), row), { isOrdered: true });
  return { added: row.id };
}

/** An earlier comment's sentence becomes the teacher's, so Generate leaves it. */
export function keepSentence(desk: Desk, at: number): void {
  const row = desk.rows[at];
  if (row) commit(desk, withRow(desk.rows, at, { ...row, isEarlier: false, isEdited: true, drafted: null }));
}

const addTo = (list: readonly string[] | undefined, text: string): string[] => [...(list ?? []), text];

/** The old pronouns stay in this sentence. */
export function dismissPronouns({ place, saved, rows }: Desk, at: number): void {
  const text = rows[at]?.text;
  if (text && saved.record)
    saveCommentChange(place, { record: { ...saved.record, pronoun_ok: addTo(saved.record.pronoun_ok, text) } });
}

/** Keep as Written. The sentence is the teacher's now, and isn't checked again. */
function keepDraft(desk: Desk, change: Change): void {
  const { record } = desk.saved;
  const rows = desk.rows.map((row): Row => {
    if (row.text !== change.before) return row;
    return row.isEarlier ? { ...row, isEarlier: false, isEdited: true, drafted: null } : { ...row, isKept: true };
  });
  commit(
    desk,
    rows,
    {},
    {
      ...(change.kind === 'name' && { name_kept: addTo(record?.name_kept, change.before) }),
      ...(change.kind === 'grade' && { grade_kept: addTo(record?.grade_kept, change.before) }),
    },
  );
}

/** Keep as Approved. The comment stays approved. A class line is said again only if it changes again. */
function keepApproved({ place, saved }: Desk, change: Change): void {
  const { record } = saved;
  if (!record) return;
  const { before, after, kind, line } = change;
  const sentences = (record.sentences ?? []).map(each => (each.text === before ? { ...each, kept: true } : each));
  const settled =
    kind === 'pronouns'
      ? { pronoun_kept: addTo(record.pronoun_kept, before) }
      : kind === 'name'
        ? { name_kept: addTo(record.name_kept, before) }
        : kind === 'class'
          ? { class_seen: { ...record.class_seen, [line]: after } }
          : { sentences };
  saveCommentChange(place, { record: { ...record, ...settled } });
}

export const keepAsIs = (desk: Desk, change: Change): void =>
  desk.isApproved ? keepApproved(desk, change) : keepDraft(desk, change);

function nowTrue(desk: Desk, row: Row, { kind, after, id }: Change, isFirst: boolean): Row | null {
  if (!after) return null;
  if (kind === 'class') return classRow(row.step ?? '', after);
  const sentence = id && kind === 'marks' ? sentenceNamed(id, desk.context) : null;
  if (sentence) return { ...bankRow(sentence, desk.context, row.step ?? '', isFirst), text: after, drafted: after };
  return row.isEdited ? { ...row, text: after } : asWritten(row, after);
}

/** Puts what is true now in the comment, which then needs approving again. A new name or pronouns goes in every sentence
    with the old one at once, but for those the teacher kept. `all`: every change there is. */
export function takeNewSentence(desk: Desk, change: Change, all: readonly Change[]): Told | null {
  const isWho = ({ kind }: Change) => kind === 'name' || kind === 'pronouns';
  const doing = desk.isApproved && isWho(change) ? all.filter(isWho) : [change];
  const undo = change.kind === 'grade' ? backTo(desk) : null;
  const rows = desk.rows.flatMap((row, i) => {
    const own = doing.find(({ before }) => before === row.text);
    if (!own) return row;
    return own.kind === 'grade' ? [] : (nowTrue(desk, row, own, i === 0) ?? []);
  });
  commit(desk, underNewName(rows, desk));
  return undo && { words: 'Removed from the comment.', undo };
}

/** Saves the approval with the comment as it stands, unless something in it would print wrong: then says what. */
export function approve(place: CommentPlace): 'approved' | 'deadline' | 'sentence' | null {
  const desk = readDesk(place);
  if (!desk) return null;
  const stopped = stopsApproval(desk);
  if (stopped) return stopped;
  const at = new Date().toISOString();
  const { text } = compose(desk.rows);
  const words = sameWords(text, desk.saved.words) ? desk.saved.words : text;
  saveCommentChange(place, { words, approvedAt: at, record: recordOf(desk, desk.rows, at) });
  return 'approved';
}

function redraw(place: CommentPlace, steps: Readonly<Record<string, boolean>>): void {
  const desk = readDesk(place);
  const rows = desk && redrawn(desk, steps);
  if (rows && !sameWords(compose(rows).text, desk.words)) commit(desk, rows);
}

/** 1 to 4, or 0 to clear it. */
export function rate(desk: Desk, key: string, rating: number): void {
  if (saveCommentChange(desk.place, { habits: ratingsWith(desk, key, rating) })) redraw(desk.place, REDRAWN.habits);
}

/** In the Comment, on or off, for one habit. */
export function switchHabit(desk: Desk, key: string, isOn: boolean): Told | null {
  const choice = choiceWith(desk, key, isOn);
  const rows = habitSwitch(desk, key).isOn === isOn ? desk.rows : namingHabit(desk, key, isOn, usesOf(desk));
  if (!rows) return NOTHING_FITS;
  commit(desk, rows, {}, { habit_choice: choice });
  return null;
}

/** Keep It on the note about habits, for as much work as is missing now. */
export const keepHabitNote = ({ place, saved, facts }: Desk): void =>
  void saveCommentChange(place, {
    record: { v: 1, sentences: [], ...saved.record, habit_note: facts.notHandedIn.count },
  });

export function setAttendance(place: CommentPlace, { absences, lates }: Pick<Attendance, 'absences' | 'lates'>): void {
  if (saveAttendance(place, absences, lates)) redraw(place, REDRAWN.attendance);
}
