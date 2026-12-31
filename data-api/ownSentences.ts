// My Bank: the sentences a teacher keeps to use again, on every device, and the ones offered to it from the comments of a
// class once they are all approved. A kept sentence holds blanks where a student's own facts go. The wording is the comment
// engine's own (shared/comment-personal.ts), which reads them through commentSource.ts.
import type { SentenceId } from '../layer/ids.ts';
import { kept, noteChoice, onChange } from './changes.ts';
import type { Context, Facts } from './commentEngine.ts';
import { engine, loadCommentEngine, readEngineState } from './commentEngine.ts';
import { readOtherNames, rowOf } from './commentFacts.ts';
import { keepHere, readHere } from './device.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { keepAnswer, keepOffer, keepStatus } from './reviewSheet.ts';
import { sendNow } from './sending.ts';
import type { CommentPlace } from './commentSaved.ts';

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

/** A class's report whose comments are all approved. */
export interface Reviewed {
  readonly classId: ClassId;
  readonly report: number;
}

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

const bank = () => engine().PersonalBank;

const sentences = () => layer().own?.sentences() ?? [];

/** The bank's own list holds the teacher's too, so it is told whenever they change, on another device as well. */
let installed = '';

function install(): void {
  if (readEngineState() !== 'here') return;
  const now = JSON.stringify(sentences().map(({ id, words, condition }) => [id, words, condition]));
  if (now === installed) return;
  installed = now;
  bank().install();
}

onChange(install);

function studentIn({ place: { classId, studentId } }: About): CpStudent {
  const { firstName = '', lastName = '', preferred = '' } = rowOf(classId, studentId) ?? {};
  return { id: studentId, firstName, lastName, preferred };
}

const othersIn = ({ place }: About) => ({ others: readOtherNames(place.classId, place.studentId) });

/** `from`: the bank sentence it was, with what that one rests on. */
export function readOwnSentence(text: string, bound: Binding | { readonly from: CpRow }, about: About): OwnSentence {
  const { context, facts } = about;
  const bind =
    'from' in bound ? { row: bound.from } : { ...bound, when: { ...bound.when }, needs: [...(bound.needs ?? [])] };
  const made = bank().compose(text, bind, context, facts, studentIn(about), othersIn(about));
  const { template, preview, offered, advice, blocked } = made;
  return { template, savedAs: preview, offered, advice, refused: blocked };
}

/** The parts a teacher's own sentence may fill: never the grade, support or the closing. */
export const mayKeep = (step: string): boolean => bank().stepAllowed(step);

const plain = (words: string): string => words.trim().toLowerCase();

/** Keeps it. The same words kept again take the place of the first. Its id as a bank sentence. */
export function keepOwn({ text, slots, condition }: OwnTemplate): string {
  const { own } = layer();
  const puts = { words: text.trim(), slots, condition: { ...fieldsIn(condition) } };
  const same = sentences().find(({ words }) => plain(words) === plain(text));
  if (same) own?.setSentence(same.id, puts);
  const id = same?.id ?? own?.keepSentence(puts)?.id;
  install();
  noteChoice();
  return id ? `mine:${id}` : '';
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the engine's own, kept as plain data
const fieldsIn = (condition: CpCondition) => JSON.parse(JSON.stringify(condition)) as Record<string, string>;

/** Whether these words are kept already, for a sentence that says them of this student. */
export function isOwnKept(text: string, about: About): boolean {
  const { context, facts } = about;
  const words = text.replace(/\s+/g, ' ').trim();
  const blanks = Object.assign(bank().entities(context, facts, studentIn(about), words), { loose: true });
  const own = plain(bank().slotify(words, blanks).text);
  return own !== '' && sentences().some(sentence => plain(sentence.words) === own);
}

/** Takes one out of the bank, at once. Undo puts it back as it was. */
export const dropOwn = (id: string): { readonly undo: () => void; readonly end: () => void } | null => {
  const { own } = layer();
  const bare = id.replace(/^mine:/, '');
  const found: SentenceId | undefined = sentences().find(sentence => sentence.id === bare)?.id;
  if (!found || !own) return null;
  const tell = (): void => {
    install();
    noteChoice();
  };
  own.dropSentence(found);
  tell();
  return {
    undo() {
      own.putBackSentence(found);
      tell();
    },
    end: () => undefined,
  };
};

const HEIGHT = 'fv-browse-sentences-height';

const [USUAL_HEIGHT, LEAST_HEIGHT] = [420, 160];

/** How tall the Comment Bank's list was last made on this device. */
export function readBankHeight(): number {
  const height = Number(readHere(HEIGHT));
  return height >= LEAST_HEIGHT ? height : USUAL_HEIGHT;
}

export const saveBankHeight = (height: number): void => keepHere(HEIGHT, String(Math.round(height)));

export const countOwn = (): number => bank().count();

/** They are on this device already: only the engine is waited for. */
export async function loadOwn(): Promise<void> {
  await loadCommentEngine();
  install();
}

const termOf = ({ report }: Reviewed): string => `term-${report}`;

/** Notes the teacher's sentences in an approved comment, to be offered. `name`: whose comment it is. */
export function noteForReview(of: Reviewed, name: string, rows: readonly CpRow[], about: About): void {
  const items = bank().fromRows([...rows], about.context, about.facts, studentIn(about), othersIn(about));
  keepOffer(about.place.studentId, termOf(of), name, items);
  noteChoice();
}

export const isNoted = (of: Reviewed, studentId: StudentId): boolean =>
  bank().hasNote(of.classId, termOf(of), studentId);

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
  if (answer === 'kept') keepOwn(asked.template);
  keepAnswer(termOf(of), key, answer);
  noteChoice();
}

/** later: it comes back the next time FullVision is opened. done: never again for this report. */
export function endReview(of: Reviewed, status: 'later' | 'done'): void {
  keepStatus(of.classId, termOf(of), status);
  noteChoice();
}

/** Whether to offer it: once the last comment is approved, or when it was put off before. */
export const isReviewDue = (of: Reviewed, isJustDone: boolean): boolean =>
  bank().shouldOffer(of.classId, termOf(of), isJustDone);

/** Once what was answered on another device is here, or can't be asked for now. */
export function onReviewRead(_of: Reviewed, then: () => void): void {
  sendNow().then(then, then);
}
