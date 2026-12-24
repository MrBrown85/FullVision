// Whether a comment is still true. Each of the bank's sentences is checked against the marks as they are now, and every
// sentence for the student's old name or pronouns. A sentence the teacher wrote or kept is theirs, and isn't checked
// against marks. Nothing here changes a comment: the teacher chooses.
import { kept } from '../../../data-api/changes.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import type { RecordedSentence, Stale } from '../../../data-api/commentEngine.ts';
import { commentBank, engine, sentencesOf } from '../../../data-api/commentEngine.ts';
import { asOfReport, contextFor, picksOf, readCourseName, readHeadGrade } from '../../../data-api/commentFacts.ts';
import type { CommentPlace, CommentRecord } from '../../../data-api/commentSaved.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Desk } from './desk.ts';
import { linesOf, readDesk } from './desk.ts';
import { saysAnotherGrade } from './gradeSaid.ts';
import { deadlineOf } from './deadline.ts';
import { recoverRows } from './recover.ts';
import { bankFor, bankRow, compose, sentenceNamed } from './rows.ts';
import { factsThen, holdsName, isSamePronouns, nameThen, renamed, saidNow } from './who.ts';

/** A sentence that no longer holds. */
export interface Change {
  /** marks: what the gradebook has. class: a line of the class's. grade: an earlier comment's own grade. */
  readonly kind: 'marks' | 'class' | 'pronouns' | 'name' | 'grade';
  readonly before: string;
  /** The sentence that is true now. '' when none is, and the sentence is best left out. */
  readonly after: string;
  /** The bank sentence `after` is, '' for none. */
  readonly id: string;
  /** Which class line, '' for any other. */
  readonly line: string;
}

export interface Checked {
  readonly changes: readonly Change[];
  /** The titles of work marked since the approval. */
  readonly pieces: readonly string[];
  /** The gradebook has changed since the approval. */
  readonly hasMoved: boolean;
  /** The grade sentence is there and still true. */
  readonly gradeHolds: boolean;
}

const NONE: Checked = { changes: [], pieces: [], hasMoved: false, gradeHolds: false };

const changeOf = (kind: Change['kind'], before: string, after: string, id = '', line = ''): Change => ({
  kind,
  before,
  after,
  id,
  line,
});

/** Whether a sentence only names the piece the teacher named, as it is today. The engine takes none below the top mark. */
function isNamedPiece({ facts, saved, context }: Desk, { id, text, step }: RecordedSentence): boolean {
  if (step !== 'example' || !saved.piece || facts.bestPickId !== saved.piece) return false;
  const sentence = sentenceNamed(id, context);
  if (!sentence?.claims?.includes('bestPiece') || !commentBank().fits(sentence, context)) return false;
  return [true, false].some(isFirst => bankRow(sentence, context, 'example', isFirst).text === text);
}

/** "Close to a B" once the student isn't. */
function isCloseGone({ facts }: Desk, { id }: RecordedSentence): boolean {
  if (!id.startsWith('close:')) return false;
  return commentBank().closeTo(facts.grade)?.letter !== id.slice('close:'.length);
}

function marksChanged(desk: Desk, record: CommentRecord): Checked {
  const { place, facts, saved, context, words, isApproved } = desk;
  const sentences = record.sentences ?? [];
  const full = {
    slots: {},
    class_sentences: {},
    facts_hash: '',
    marks: {},
    approved_at: null,
    v: 1,
    ...record,
    sentences,
  };
  const stale: Stale | null = asOfReport(place.classId, place.report, () =>
    commentBank().staleness(full, facts, picksOf(saved, facts), {
      bank: bankFor(context),
      ...(isApproved && { text: words }),
    }),
  );
  const closeGone = sentences.filter(each => isCloseGone(desk, each) && !each.kept && words.includes(each.text));
  const found = (stale?.changes ?? []).filter(({ i = -1 }) => {
    const was = sentences[i];
    return !was || !isNamedPiece(desk, was);
  });
  const marks = found.map(({ kind, before, after, id, key }) =>
    changeOf(kind === 'class' ? 'class' : 'marks', before, after ?? '', id ?? '', key ?? ''),
  );
  const isWrong = found.some(({ i = -1 }) => sentences[i]?.step === 'grade');
  return {
    changes: [...marks, ...closeGone.map(({ text }) => changeOf('marks', text, ''))],
    pieces: (stale?.pieces ?? []).map(String),
    hasMoved: Boolean(record.facts_hash) && record.facts_hash !== commentBank().factsHash(facts),
    gradeHolds: !isWrong && sentences.some(({ step }) => step === 'grade'),
  };
}

/** What an approved comment's bank sentences said, and would say with the student's pronouns now. */
function pronounsChanged({ place, facts, saved, context, words }: Desk): readonly Change[] {
  const record = saved.record;
  const was = record?.pronouns;
  if (!was?.subj || isSamePronouns(was, facts.pronouns)) return [];
  const then = contextFor(place, factsThen(facts, was, nameThen(facts, record)), saved);
  const old = recoverRows(words, then, record);
  const { rows: now } = compose(saidNow(old, context, then));
  return old.flatMap((row, i) => {
    const after = now[i]?.text ?? row.text;
    const isLeft = row.isEdited || row.isKept || after === row.text || record?.pronoun_kept?.includes(row.text);
    return isLeft ? [] : changeOf('pronouns', row.text, after, row.sentence?.id);
  });
}

function namesChanged({ facts, saved, words }: Desk, isLeft: (text: string) => boolean): readonly Change[] {
  const was = nameThen(facts, saved.record);
  if (!was) return [];
  return sentencesOf(words)
    .filter(text => holdsName(text, was) && !saved.record?.name_kept?.includes(text) && !isLeft(text))
    .map(text => changeOf('name', text, renamed(text, was, facts.name)));
}

/** An approved comment. One approved before its making was recorded is never flagged for its marks. */
function approvedChanged(desk: Desk): Checked {
  const { record } = desk.saved;
  if (!record) return NONE;
  const checked = record.sentences?.length ? marksChanged(desk, record) : NONE;
  const pronouns = pronounsChanged(desk);
  // A sentence shows once: for its pronouns, when they are all that changed in it.
  const marks = checked.changes.filter(
    ({ kind, before, after }) =>
      kind !== 'marks' || !pronouns.some(each => each.before === before && each.after === after),
  );
  const shown = new Set(marks.map(({ before }) => before));
  const others = pronouns.filter(({ before }) => !shown.has(before));
  others.forEach(({ before }) => shown.add(before));
  return { ...checked, changes: [...marks, ...others, ...namesChanged(desk, text => shown.has(text))] };
}

/** A comment not yet approved. Its class lines follow the class by themselves. */
function draftChanged(desk: Desk): Checked {
  const { rows, saved, facts, place, context } = desk;
  if (!rows.length) return NONE;
  const prev = saved.record ? { prev: saved.record } : {};
  const { sentences } = commentBank().draftMeta(linesOf(rows), facts, { ...prev, bank: bankFor(context) });
  const checked = marksChanged(desk, { sentences });
  const marks = checked.changes.filter(({ kind }) => kind === 'marks');
  const shown = new Set(marks.map(({ before }) => before));
  const kept = new Set(rows.filter(row => row.isKept || row.isClassLine).map(({ text }) => text));
  const names = namesChanged(desk, text => shown.has(text) || kept.has(text));
  names.forEach(({ before }) => shown.add(before));
  const course = readCourseName(place.classId);
  const grades = rows
    .filter(row => row.isEarlier && !shown.has(row.text) && !saved.record?.grade_kept?.includes(row.text))
    .filter(({ text }) => saysAnotherGrade(text, facts.grade, course))
    .map(({ text }) => changeOf('grade', text, readHeadGrade(place, facts).grade));
  return { ...checked, changes: [...marks, ...names, ...grades] };
}

/** A sentence saved while Generate still put the bank's codes in ("{his}"), whatever the marks. No family may read one. */
function withoutCodes({ rows, facts }: Desk, checked: Checked): Checked {
  const { hasCode, say } = engine().SkillWords;
  const shown = new Set(checked.changes.map(({ before }) => before));
  const coded = rows
    .filter(({ text, isEdited, isKept }) => !isEdited && !isKept && !shown.has(text) && hasCode(text))
    .map(({ text }) => changeOf('marks', text, say(text, facts.pronouns)));
  return coded.length ? { ...checked, changes: [...checked.changes, ...coded] } : checked;
}

const readKept = kept((classId: ClassId, studentId: StudentId, report: string, _today: string): Checked => {
  const desk = readDesk({ classId, studentId, report: Number(report) });
  if (!desk) return NONE;
  return withoutCodes(desk, desk.isApproved ? approvedChanged(desk) : draftChanged(desk));
});

/** What is no longer true in the student's comment. */
export const readChecked = ({ classId, studentId, report }: CommentPlace): Checked =>
  readKept(classId, studentId, String(report), readToday(classId));

/** What stops an approval: an IE with no deadline that can stand, or a sentence that isn't true. A class line that changed
    is said, and stops nothing. */
export function stopsApproval(desk: Desk): 'deadline' | 'sentence' | null {
  if (desk.path === 'ie' && !deadlineOf(desk)) return 'deadline';
  return readChecked(desk.place).changes.some(({ kind }) => kind !== 'class') ? 'sentence' : null;
}
