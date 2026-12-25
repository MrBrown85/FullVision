// My Bank: the sentences a teacher keeps to use again, on every device, and the ones offered to it from the comments of a
// class once they are all approved. A kept sentence holds blanks where a student's own facts go.
import { kept, noteChoice } from './changes.ts';
import type { Context, Facts } from './commentEngine.ts';
import { engine, loadCommentEngine, readEngineState } from './commentEngine.ts';
import { readOtherNames, rowOf } from './commentFacts.ts';
import type { CommentPlace } from './commentSaved.ts';
import { fieldsOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';

const bank = () => engine().PersonalBank;
const changed = <T>(answer: T): T => {
  noteChoice();
  return answer;
};

/** What a sentence is for: the part it fills, and what must be true of a student to be offered it. */
export interface Binding {
  readonly step: string;
  readonly when?: Readonly<Record<string, string | number | boolean>>;
  readonly needs?: readonly string[];
  readonly group?: string;
}
export type OwnTemplate = CpTemplate;

/** Whose comment a sentence was written for. */
export interface About {
  readonly place: CommentPlace;
  readonly context: Context;
  readonly facts: Facts;
}

function studentIn({ place: { classId, studentId } }: About): CpStudent {
  const row = fieldsOf(rowOf(classId, studentId));
  const [firstName, lastName, preferred] = [row['firstName'], row['lastName'], row['preferred']].map(textOf);
  return { id: studentId, firstName: firstName ?? '', lastName: lastName ?? '', preferred: preferred ?? '' };
}
const othersIn = ({ place }: About) => ({ others: readOtherNames(place.classId, place.studentId) });

/** A sentence as it would be kept. */
export interface OwnSentence {
  /** Null while there are no words. */
  readonly template: OwnTemplate | null;
  /** With its blanks named. */
  readonly savedAs: string;
  /** When it will be offered. */
  readonly offered: string;
  readonly advice: readonly string[];
  /** Why it can't be kept: a word about health, or a classmate's name. '' when it can. */
  readonly refused: string;
}

/** `from`: the bank sentence it was, with what that one rests on. */
export function readOwnSentence(text: string, bound: Binding | { readonly from: CpRow }, about: About): OwnSentence {
  const { context, facts } = about;
  const bind =
    'from' in bound ? { row: bound.from } : { ...bound, when: { ...bound.when }, needs: [...(bound.needs ?? [])] };
  const { template, preview, offered, advice, blocked } = bank().compose(
    text,
    bind,
    context,
    facts,
    studentIn(about),
    othersIn(about),
  );
  return { template, savedAs: preview, offered, advice, refused: blocked };
}

/** The parts a teacher's own sentence may fill: never the grade, support or the closing. */
export const mayKeep = (step: string): boolean => bank().stepAllowed(step);

/** Keeps it. The same words kept again take the place of the first. Its id as a bank sentence. */
export function keepOwn(template: OwnTemplate): string {
  const kept = changed(bank().keep(template));
  return kept ? `mine:${kept.id}` : '';
}

/** Whether these words are kept already, for a sentence that says them of this student. */
export function isOwnKept(text: string, about: About): boolean {
  const { context, facts } = about;
  const words = text.replace(/\s+/g, ' ').trim();
  const blanks = Object.assign(bank().entities(context, facts, studentIn(about), words), { loose: true });
  const own = bank().slotify(words, blanks).text.trim().toLowerCase();
  return (
    own !== '' &&
    bank()
      .list()
      .some(kept => kept.text.trim().toLowerCase() === own)
  );
}

/** Takes one out of the bank. It is gone for good only once `end` is called, which Undo comes before. */
export function dropOwn(id: string): { readonly undo: () => void; readonly end: () => void } | null {
  const kept = changed(bank().forget(id));
  return kept && { undo: () => void changed(bank().restore(kept)), end: () => bank().purge(kept) };
}

const HEIGHT = 'fv-browse-sentences-height';
const [USUAL_HEIGHT, LEAST_HEIGHT] = [420, 160];

/** How tall the Comment Bank's list was last made on this device. */
export function readBankHeight(): number {
  const height = Number(_safeParseLS(HEIGHT, 0));
  return height >= LEAST_HEIGHT ? height : USUAL_HEIGHT;
}
export const saveBankHeight = (height: number): void => void _safeLSSet(HEIGHT, String(Math.round(height)));

export const countOwn = (): number => bank().count();

/** Asks the account for them, once. */
export async function loadOwn(): Promise<void> {
  await loadCommentEngine();
  if (readEngineState() === 'here' && (await bank().load())) noteChoice();
}

/** A class's report whose comments are all approved. */
export interface Reviewed {
  readonly classId: ClassId;
  readonly report: number;
}
const termOf = ({ report }: Reviewed): string => `term-${report}`;

/** Notes the teacher's sentences in an approved comment, to be offered. `name`: whose comment it is. */
export function noteForReview(of: Reviewed, name: string, rows: readonly CpRow[], about: About): void {
  const items = bank().fromRows([...rows], about.context, about.facts, studentIn(about), othersIn(about));
  changed(bank().noteApproved(of.classId, termOf(of), about.place.studentId, name, items));
}
export const isNoted = (of: Reviewed, studentId: StudentId): boolean =>
  bank().hasNote(of.classId, termOf(of), studentId);

export interface Suggested {
  readonly key: string;
  readonly from: string;
  readonly text: string;
  /** What changes for another student: "Gabriel", "student's name". */
  readonly blanks: readonly { readonly from: string; readonly to: string }[];
  readonly offered: string;
}
export interface Review {
  readonly waiting: readonly Suggested[];
  /** Those it won't offer, and why. */
  readonly leftOut: readonly { readonly text: string; readonly reason: string }[];
}

const reviewOf = (of: Reviewed, order: readonly StudentId[]) => bank().review(of.classId, termOf(of), [...order]);

const readKept = kept((classId: ClassId, report: string, order: readonly StudentId[]): Review => {
  const { pending, left } = reviewOf({ classId, report: Number(report) }, order);
  return {
    waiting: pending.map(({ key, name, text, chips, offered }) => ({
      key,
      from: name,
      text,
      blanks: (chips ?? []).map(({ from, to }) => ({ from, to })),
      offered: offered ?? '',
    })),
    leftOut: left,
  };
});

export const readReview = ({ classId, report }: Reviewed, order: readonly StudentId[]): Review =>
  readKept(classId, String(report), order);

export function answerReview(of: Reviewed, order: readonly StudentId[], key: string, answer: 'kept' | 'skipped'): void {
  const asked = reviewOf(of, order).pending.find(each => each.key === key);
  if (!asked) return;
  if (answer === 'kept') bank().keep(asked.template);
  bank().decide(of.classId, termOf(of), key, answer);
  noteChoice();
}

/** later: it comes back the next time FullVision is opened. done: never again for this report. */
export const endReview = (of: Reviewed, status: 'later' | 'done'): void =>
  changed(bank().setStatus(of.classId, termOf(of), status));

/** Whether to offer it: once the last comment is approved, or when it was put off before. */
export const isReviewDue = (of: Reviewed, isJustDone: boolean): boolean =>
  bank().shouldOffer(of.classId, termOf(of), isJustDone);

/** Runs `then` once the answers given on other devices are known. */
export const onReviewRead = (of: Reviewed, then: () => void): void => bank().whenRead(of.classId, termOf(of), then);
