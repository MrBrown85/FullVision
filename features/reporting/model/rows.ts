// A comment as its sentences. Each keeps what it rests on, so it can be checked against the marks and worded again. The
// comment is these, in order: anything done to a sentence in its box is done to its row here.
import type { BankSentence, Context, Provenance, Spoken } from '../../../data-api/commentEngine.ts';
import { commentBank, engine, sentencesOf } from '../../../data-api/commentEngine.ts';
import type { BoxKey } from './parts.ts';

export interface Row {
  /** The bank sentence's, or one that says whose it is: "text:", "class:", "words:", "close:". */
  readonly id: string;
  /** The part of a comment it fills. Null for a sentence of the teacher's own. */
  readonly step: string | null;
  readonly text: string;
  /** As the bank had it. Null for the teacher's own. */
  readonly drafted: string | null;
  /** The teacher wrote it or changed it. It is never checked against the marks or worded again. */
  readonly isEdited: boolean;
  /** Kept as written, though the marks or a name have moved. */
  readonly isKept: boolean;
  /** The teacher put it in, so Generate leaves it. */
  readonly isPicked: boolean;
  /** From a comment nobody recorded the making of. Generate replaces it. */
  readonly isEarlier: boolean;
  /** One of the class's own lines. */
  readonly isClassLine: boolean;
  /** Which of the student's answers it quotes, '' for none. */
  readonly words: string;
  /** The bank sentence it was put in from, though it didn't fit the student. */
  readonly from: string;
  /** The box the teacher wrote it in. */
  readonly box: BoxKey | null;
  readonly spoken: Spoken | null;
  readonly rests: Provenance | null;
  readonly sentence: BankSentence | null;
}

const PLAIN: Row = {
  id: '',
  step: null,
  text: '',
  drafted: null,
  isEdited: false,
  isKept: false,
  isPicked: false,
  isEarlier: false,
  isClassLine: false,
  words: '',
  from: '',
  box: null,
  spoken: null,
  rests: null,
  sentence: null,
};

let made = 0;
const newId = (): string => `text:${(made += 1)}`;

export const typedRow = (text: string, more: Partial<Row> = {}): Row => ({
  ...PLAIN,
  id: newId(),
  text,
  isEdited: true,
  ...more,
});

export const earlierRow = (text: string): Row => ({ ...PLAIN, id: newId(), text, drafted: text, isEarlier: true });

export const stepNamed = (step: string) => commentBank().DRAFT_STEPS.find(({ key }) => key === step);
export const stepAt = (step: string): number => commentBank().DRAFT_STEPS.findIndex(({ key }) => key === step);

/** The support line, the late work line, the closing sentence or a language goal, as the class has it. */
export function classRow(step: string, text: string): Row {
  const id = `class:${step}`;
  const part = stepNamed(step)?.part ?? null;
  return {
    ...PLAIN,
    id,
    step,
    text,
    drafted: text,
    isClassLine: true,
    spoken: { id, part, step, text, classLine: true },
    rests: { sentenceId: id, part, claims: [], factKeys: [`class.${step}`], values: {}, classLine: true },
  };
}

/** One of the student's answers, in their own words: never worded again, and not the teacher's to be marked Yours. */
export const quoteRow = (key: string, frame: number, text: string): Row => ({
  ...PLAIN,
  id: `words:${key}:${frame}`,
  step: 'nextStep',
  text,
  drafted: text,
  isKept: true,
  isPicked: true,
  words: key,
});

/** "She is close to a B.", which gives no figure. */
export const closeRow = (letter: string, text: string): Row => ({
  ...PLAIN,
  id: `close:${letter}`,
  step: 'grade',
  text,
  drafted: text,
  isPicked: true,
});

const whoIn = (context: Context) =>
  context._who ?? { name: context.name ?? '', p: context._p ?? null, onFile: Boolean(context._p) };

/** A bank sentence filled in for the student. `isFirst`: it opens the comment, so it may say their name. */
export function bankRow(sentence: BankSentence, context: Context, step = '', isFirst = false): Row {
  const text = engine().fillSentence(sentence, context, isFirst);
  const at = step || commentBank().stepOf(sentence) || null;
  const { id, part = null } = sentence;
  return {
    ...PLAIN,
    id,
    step: at,
    text,
    drafted: text,
    spoken: { id, part, step: at, text, toks: engine().tokensOf(sentence, context), who: whoIn(context) },
    rests: engine().provenanceOf(sentence, context),
    sentence,
  };
}

/** It can't be said again from its parts: its text stands as it is. */
export function asWritten(row: Row, text: string): Row {
  const { toks: _, ...spoken } = row.spoken ?? { id: row.id, text };
  return { ...row, text, drafted: text, spoken: { ...spoken, text } };
}

export const isTyped = (row: Row): boolean => !row.step && !row.isClassLine && !row.isEarlier;
const isOwnBank = (row: Row): boolean => row.id.startsWith('mine:');
/** What Generate Again keeps: what the teacher typed, changed, quoted, kept or picked. */
export const isTheirs = (row: Row): boolean => row.isEdited || row.isKept || row.isPicked || isTyped(row);

const textsOf = (rows: readonly Row[], isIn: (row: Row) => boolean): string[] => [
  ...new Set(rows.filter(row => !row.isEarlier && row.text.trim() && isIn(row)).map(({ text }) => text)),
];
/** The words the record keeps as the teacher's. One from their own bank is, even once it leaves the bank. */
export const teacherTexts = (rows: readonly Row[]) =>
  textsOf(rows, row => row.isEdited || isTyped(row) || isOwnBank(row));
export const pickedTexts = (rows: readonly Row[]) => textsOf(rows, row => row.isPicked && !row.isEdited);

export interface Composed {
  readonly rows: readonly Row[];
  readonly text: string;
}

/** The comment the rows make. The name goes to whichever sentence comes first, and pronouns follow it. */
export function compose(rows: readonly Row[]): Composed {
  const said = engine().realise(
    rows.map(({ id, text, spoken, isEdited, isKept }) =>
      isEdited || isKept || !spoken ? { id, text } : { ...spoken, text },
    ),
  );
  const now = rows.map((row, i) => {
    const text = said.sentences[i]?.text;
    return row.isEdited || row.isKept || !text || text === row.text ? row : { ...row, text, drafted: text };
  });
  return { rows: now, text: said.text };
}

/** The rows' words, with a new paragraph wherever the same sentence began one in `before`. */
export function inParagraphs(rows: readonly Row[], before: string): string {
  const starts = before
    .split(/\n+/)
    .slice(1)
    .map(paragraph => sentencesOf(paragraph)[0] ?? '');
  return rows.reduce((text, row, i) => {
    const [first = ''] = sentencesOf(row.text);
    return `${text}${i === 0 ? '' : starts.includes(first) && first ? '\n\n' : ' '}${row.text}`;
  }, '');
}

/** The bank sentence with this id: one it has now, one of the teacher's own, one made for a course's own skill, or one it
    no longer offers. */
export function sentenceNamed(id: string, context: Context): BankSentence | null {
  const { bankSentences, retiredSentences, PersonalBank } = engine();
  const now = PersonalBank.currentId(id);
  return (
    bankSentences().find(each => each.id === id || each.id === now) ??
    context._extra?.find(each => each.id === id) ??
    retiredSentences().find(each => each.id === id && Array.isArray(each.claims)) ??
    null
  );
}

/** Every sentence that may be offered for this student, with the ones made for their course's own skills. */
export const sentencesFor = (context: Context): readonly BankSentence[] => [
  ...engine().bankSentences(),
  ...(context._extra ?? []),
];

/** The bank as the engine takes it, with those sentences in it: without them it checks none of theirs. */
export const bankFor = (context: Context): CbBank => ({
  sentences: [...sentencesFor(context)],
  retired: engine().retiredSentences(),
  parts: engine().bankParts(),
});

export const sameWords = (one: string, other: string): boolean =>
  sentencesOf(one).join(' ') === sentencesOf(other).join(' ');
/** With the full stop a sentence needs. */
export function ended(text: string): string {
  const words = text.replace(/\s+/g, ' ').trim();
  return !words || /[.!?…]["”]?$/.test(words) ? words : `${words}.`;
}
