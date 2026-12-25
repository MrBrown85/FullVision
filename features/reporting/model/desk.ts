// One student's comment for one report, as Write Comments works on it: its sentences, the facts they rest on, and how a
// change to them is saved. The sentences are kept here while the page is open, and read back from what is saved when it
// opens, or when another device has saved something newer.
import { dataVersion, kept, noteChoice } from '../../../data-api/changes.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import type { Context, Facts, Pronouns } from '../../../data-api/commentEngine.ts';
import { commentBank } from '../../../data-api/commentEngine.ts';
import {
  asOfReport,
  contextFor,
  readClassComments,
  readFacts,
  readFactsState,
} from '../../../data-api/commentFacts.ts';
import type { CommentChange, CommentPlace, CommentRecord, SavedComment } from '../../../data-api/commentSaved.ts';
import { readSavedComment, saveCommentChange } from '../../../data-api/commentSaved.ts';
import { withDeadline } from '../../../data-api/commentShown.ts';
import type { Answer } from '../../../data-api/commentVoice.ts';
import { readAnswers } from '../../../data-api/commentVoice.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { withQuotes } from './quotes.ts';
import { recoverRows } from './recover.ts';
import type { Row } from './rows.ts';
import { bankFor, compose, inParagraphs, pickedTexts, sameWords, teacherTexts } from './rows.ts';
import { factsThen, isSamePronouns, saidNow, writtenWith } from './who.ts';

/** What is kept of a comment while the page is open. */
interface Work {
  readonly rows: readonly Row[];
  /** What Generate wrote it from on this visit, null when it hasn't. */
  readonly seed: number | null;
  /** The teacher has moved a sentence, so Generate keeps the order. */
  readonly isOrdered: boolean;
  readonly pronouns: Pronouns;
}

/** One student's comment, and all it is made from, read at one moment. */
export interface Desk extends Work {
  readonly place: CommentPlace;
  readonly facts: Facts;
  readonly saved: SavedComment;
  readonly context: Context;
  /** The comment as it is shown: a deadline that has passed is left out until another is picked. */
  readonly words: string;
  readonly isApproved: boolean;
  /** What it is reported on, when that isn't a letter grade: its comment must then hold certain parts. */
  readonly path: string | null;
  readonly answers: readonly Answer[];
  /** The pronouns the bank's sentences still say, when they aren't the student's now. `settlePronouns` puts them right. */
  readonly oldPronouns: Pronouns | null;
  /** When it was read. The boxes also show what isn't in it, such as the teacher's bank, so any change draws them again. */
  readonly readAt: number;
}

const works = new Map<string, Work>();
const keyOf = ({ classId, studentId, report }: CommentPlace): string => `${classId}|${studentId}|${report}`;

const quotedBy = ({ first, name, pronouns }: Facts) => ({ name: name || first, pronouns });

function openWork(place: CommentPlace, facts: Facts, saved: SavedComment, words: string): Work {
  const had = works.get(keyOf(place));
  if (had && sameWords(had.rows.map(({ text }) => text).join(' '), words)) return had;
  const readAs = (then: Facts) => contextFor(place, then, saved);
  const was = words ? writtenWith(words, facts, saved.record, readAs) : null;
  const then = was && !saved.approvedAt ? factsThen(facts, was, null) : facts;
  const rows = words ? recoverRows(words, readAs(then), saved.record) : [];
  const answers = readAnswers(place.classId, place.studentId);
  const work = {
    rows: withQuotes(rows, quotedBy(then), answers),
    seed: null,
    isOrdered: false,
    pronouns: was ?? facts.pronouns,
  };
  works.set(keyOf(place), work);
  return work;
}

const readKept = kept((classId: ClassId, studentId: StudentId, report: string, _today: string): Desk | null => {
  const place = { classId, studentId, report: Number(report) };
  const facts = readFactsState(classId) === 'here' ? readFacts(place) : null;
  if (!facts) return null;
  const saved = readSavedComment(place);
  const isApproved = saved.approvedAt !== '';
  const words = (isApproved ? saved.words : withDeadline(classId, saved.words, saved.deadline)).trim();
  const work = openWork(place, facts, saved, words);
  const isOld = work.rows.length > 0 && !isSamePronouns(work.pronouns, facts.pronouns);
  // An approved comment is never changed for the teacher: its record is told, once, what it was written with.
  const isTold = isApproved && saved.record?.pronouns && !isSamePronouns(saved.record.pronouns, facts.pronouns);
  return {
    ...work,
    place,
    facts,
    saved,
    context: contextFor(place, facts, saved),
    words,
    isApproved,
    path: commentBank().reportPath(facts),
    answers: readAnswers(classId, studentId),
    oldPronouns: isOld && !isTold ? work.pronouns : null,
    readAt: dataVersion(),
  };
});

/** Null while the class or the wording is on its way, or when the student isn't in the class. */
export const readDesk = ({ classId, studentId, report }: CommentPlace): Desk | null =>
  readKept(classId, studentId, String(report), readToday(classId));

/** The comment being typed in, as the page last drew it, and the words saved from here. */
let typing: { readonly key: string; words: string; desk: Desk } | null = null;

/** Typing begins in the comment or one of its sentences. A newer comment from another device then waits until what this
    answers with is called. */
export function beginTyping(desk: Desk): () => void {
  const mine = { key: keyOf(desk.place), words: desk.saved.words, desk };
  typing = mine;
  return () => {
    if (typing !== mine) return;
    typing = null;
    noteChoice();
  };
}

/** `readDesk` for the page to draw. */
export function readShown(place: CommentPlace): Desk | null {
  const desk = readDesk(place);
  if (!desk || typing?.key !== keyOf(place)) return desk;
  if (desk.saved.words !== typing.words) return typing.desk;
  typing.desk = desk;
  return desk;
}

/** A newer comment from another device waits, so what is on screen is not what would be approved. */
export const isNewerWaiting = (place: CommentPlace): boolean =>
  typing?.key === keyOf(place) && readSavedComment(place).words !== typing.words;

/** Saves a change made here to the comment's words. */
export function saveOwn(place: CommentPlace, change: CommentChange): void {
  saveCommentChange(place, change);
  if (typing?.key === keyOf(place)) typing.words = readSavedComment(place).words;
}

/** What the record keeps of what the teacher settled, from one save to the next. */
function settled(record: CommentRecord | null): CommentRecord {
  const { habit_choice, habit_note, grade_kept } = record ?? {};
  return {
    ...(habit_choice !== undefined && { habit_choice }),
    ...(habit_note !== undefined && { habit_note }),
    ...(grade_kept && { grade_kept }),
  };
}

/** The settled things about a name or pronouns, which an approval ends. */
function stillOwed(record: CommentRecord | null): CommentRecord {
  const { pronoun_ok, pronoun_kept, name_kept } = record ?? {};
  return { ...(pronoun_ok && { pronoun_ok }), ...(pronoun_kept && { pronoun_kept }), ...(name_kept && { name_kept }) };
}

/** The rows as the engine's record takes them. */
export const linesOf = (rows: readonly Row[]): CbRow[] =>
  rows.map(row => ({
    id: row.id,
    step: row.step,
    text: row.text,
    edited: row.isEdited,
    kept: row.isKept,
    earlier: row.isEarlier,
    classLine: row.isClassLine,
    raw: row.spoken,
    prov: row.rests,
  }));

/** What a comment was built from, to be saved with it. `approvedAt`: '' for a draft. */
export function recordOf(desk: Desk, rows: readonly Row[], approvedAt = ''): CommentRecord {
  const { place, facts, context } = desk;
  const before = desk.saved.record;
  const own = { teacher_text: teacherTexts(rows), picked: pickedTexts(rows) };
  const name = before?.name ?? facts.name;
  const isMoved = before?.pronouns?.subj && !isSamePronouns(before.pronouns, facts.pronouns);
  // Until it is approved again, a comment written with other pronouns keeps the record that says so.
  if (!approvedAt && isMoved) return { v: 1, sentences: [], ...before, name, ...own };
  const isRecorded = rows.some(({ sentence, isEdited, step }) => sentence || (isEdited && step));
  if (!approvedAt && !isRecorded) return { v: 1, ...before, sentences: [], name, ...own };
  const at = approvedAt || before?.approved_at;
  const full = asOfReport(place.classId, place.report, () =>
    commentBank().draftMeta(linesOf(rows), facts, {
      ...(before && { prev: before }),
      ...(at && { approvedAt: at }),
      bank: bankFor(context),
    }),
  );
  if (approvedAt) return { ...full, ...settled(before), ...own };
  return { ...full, name, ...settled(before), ...stillOwed(before), ...own };
}

type Doing = Partial<Pick<Work, 'seed' | 'isOrdered'>>;

/** Saves the comment these rows make, with what it was built from. New words take the approval off. */
export function commit(desk: Desk, rows: readonly Row[], doing: Doing = {}, record: CommentRecord = {}): void {
  const { rows: now } = compose(rows);
  keep(desk, now, doing);
  const words = inParagraphs(now, desk.words);
  saveOwn(desk.place, { words, record: { ...recordOf(desk, now), ...record } });
}

/** Keeps rows whose words are saved apart, as typing is. */
export function keep(desk: Desk, rows: readonly Row[], doing: Doing = {}): void {
  const { seed, isOrdered, facts } = desk;
  works.set(keyOf(desk.place), { seed, isOrdered, pronouns: facts.pronouns, ...doing, rows });
}

/** Says the bank's sentences with the student's pronouns now, in a comment not yet approved. */
export function settlePronouns(place: CommentPlace): void {
  const desk = readDesk(place);
  if (!desk?.oldPronouns) return;
  const { rows, context, facts, saved, isApproved, oldPronouns } = desk;
  const { pronoun_ok: _, pronoun_kept: __, ...before } = saved.record ?? { v: 1, sentences: [] };
  const record = { ...before, pronouns: { ...oldPronouns } };
  if (isApproved) {
    keep(desk, rows);
    saveCommentChange(place, { record });
    return;
  }
  const was = contextFor(place, factsThen(facts, oldPronouns, null), saved);
  const { rows: now } = compose(saidNow(rows, context, was));
  keep(desk, now);
  saveOwn(place, { words: inParagraphs(now, desk.words), record });
}

/** What Undo goes back to: the words and what they were built from. The approval isn't put back. */
export function backTo(desk: Desk): () => void {
  const { place, rows, seed, isOrdered, words, saved } = desk;
  return () => {
    const now = readDesk(place);
    if (!now) return;
    keep(now, rows, { seed, isOrdered });
    saveOwn(place, { words, ...(saved.record && { record: saved.record }) });
  };
}

/** The class's other comments in this report. */
export const classmatesOf = ({ classId, studentId, report }: CommentPlace) =>
  readClassComments(classId, String(report)).filter(({ sid }) => sid !== studentId);

/** The bank's sentences in the student's last approved report, which this one leaves out. */
export function lastSentences({ classId, studentId, report }: CommentPlace): readonly string[] {
  for (let before = report - 1; before > 0; before -= 1) {
    const { approvedAt, record } = readSavedComment({ classId, studentId, report: before });
    if (approvedAt) return commentBank().approvedIds(record);
  }
  return [];
}

/** How many classmates have each of the bank's sentences. */
export const usesOf = ({ place, context }: Desk): Readonly<Record<string, number>> =>
  commentBank().classUsage(
    bankFor({ ...context, _extra: [] }),
    classmatesOf(place).map(({ sid, text }) => ({ sid, text })),
    place.classId,
    place.studentId,
    context._extra,
  );
