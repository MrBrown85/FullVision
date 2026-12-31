// A saved comment read back into its sentences, after a reload or on another computer. Each is matched to the record kept
// with the comment, else to the bank sentence it reads as, else to one it reads as with other marks in it, else to a line
// of the class's. What is left is the teacher's own when the record says so, and an earlier comment's when it doesn't.
import type { BankSentence, Context, RecordedSentence, Values } from '../../../data-api/commentEngine.ts';
import { commentBank, engine, sentencesOf, slotOf } from '../../../data-api/commentEngine.ts';
import type { CommentRecord } from '../../../data-api/commentSaved.ts';
import type { Row } from './rows.ts';
import {
  asWritten,
  bankRow,
  classRow,
  closeRow,
  earlierRow,
  sentenceNamed,
  sentencesFor,
  stepNamed,
  typedRow,
} from './rows.ts';

const CLASS_STEPS = ['closer', 'support', 'lateWork', 'languageGoals'] as const;

/** The class's line for a step, as this student's comment has it. '' for none. */
export function classLineText(context: Context, step: string): string {
  const line = slotOf(context, stepNamed(step)?.line ?? '').trim();
  if (step !== 'languageGoals' || !line) return line;
  return engine().fillSentence({ id: 'class:languageGoals', group: '', text: line }, context);
}

class Reader {
  readonly #context: Context;
  readonly #used = new Set<string>();
  readonly #recorded: RecordedSentence[];
  readonly #teachers: ReadonlySet<string>;
  readonly #picked: ReadonlySet<string>;
  /** An older record doesn't say whose the sentences are. */
  readonly #saysWhose: boolean;
  readonly #sentences: readonly BankSentence[];

  constructor(context: Context, record: CommentRecord | null) {
    const textsOf = (texts: readonly string[] = []) => new Set(texts.flatMap(text => [text, ...sentencesOf(text)]));
    this.#context = context;
    this.#recorded = [...(record?.sentences ?? [])];
    this.#teachers = textsOf(record?.teacher_text);
    this.#picked = textsOf(record?.picked);
    this.#saysWhose = Array.isArray(record?.teacher_text);
    this.#sentences = sentencesFor(context);
  }

  /** One the record says the teacher typed is theirs, though the bank has one that reads the same. */
  #found(row: Row): Row {
    return this.#take(this.#teachers.has(row.text) ? { ...row, isEdited: true } : row);
  }

  #take(row: Row): Row {
    this.#used.add(row.id);
    return this.#picked.has(row.text) ? { ...row, isPicked: true } : row;
  }

  #own(text: string): Row {
    const letter = /\b(?:is|are) close to an? ([A-F][+−-]?)\.$/.exec(text)?.[1];
    if (letter && this.#picked.has(text)) return closeRow(letter, text);
    return this.#teachers.has(text) || this.#picked.has(text) ? typedRow(text) : earlierRow(text);
  }

  /** As the record has it. */
  recorded(text: string, isFirst: boolean): Row | null {
    const at = this.#recorded.findIndex(each => each.text === text);
    const [was] = this.#recorded.splice(at, at < 0 ? 0 : 1);
    if (!was) return null;
    const sentence = was.class_line ? null : sentenceNamed(was.id, this.#context);
    if (sentence) return this.#take(this.#fromRecord(was, sentence, isFirst));
    if (was.class_line && was.step && !was.edited) return classRow(was.step, text);
    if (was.earlier) return earlierRow(text);
    // One written for a Required part is still that part.
    return was.edited && was.step && this.#teachers.has(text) ? typedRow(text, { step: was.step }) : this.#own(text);
  }

  #fromRecord(was: RecordedSentence, sentence: BankSentence, isFirst: boolean): Row {
    const row = bankRow(sentence, this.#context, was.step ?? '', isFirst);
    const written = was.text === row.text ? row : asWritten(row, was.text);
    const { values, sources } = was;
    const rests =
      values && row.rests ? { ...row.rests, values, sources: sources ?? row.rests.sources ?? {} } : row.rests;
    const drafted = was.edited ? row.drafted : was.text;
    return { ...written, rests, drafted, isEdited: was.edited, isKept: Boolean(was.kept) };
  }

  /** The bank sentence that reads exactly so for the student today. */
  exact(text: string, isFirst: boolean): Row | null {
    const { fillSentence } = engine();
    const found = this.#sentences.find(
      each =>
        !this.#used.has(each.id) &&
        commentBank().fits(each, this.#context) &&
        [false, true].some(first => fillSentence(each, this.#context, first) === text),
    );
    if (!found) return null;
    const row = bankRow(found, this.#context, '', isFirst);
    return this.#found({ ...row, text, drafted: text });
  }

  /** A class line of several sentences is one row. How many of these sentences it takes, 0 for none. */
  classLine(texts: readonly string[]): { readonly row: Row; readonly length: number } | null {
    for (const step of CLASS_STEPS) {
      const line = classLineText(this.#context, step);
      const own = sentencesOf(line);
      if (own.length && own.join(' ') === texts.slice(0, own.length).join(' '))
        return { row: classRow(step, line), length: own.length };
    }
    return null;
  }

  /** The bank sentence it was, with the marks as they were: one that fits the student today first, then one of the
      comment's own kind, IE or not. */
  #withOtherMarks(text: string): Row | null {
    const isIe = this.#context._path === 'ie';
    let best: { readonly rank: number; readonly sentence: BankSentence; readonly values: Values } | null = null;
    for (const sentence of this.#sentences) {
      const values = this.#used.has(sentence.id) ? null : commentBank().valuesIn(sentence, text);
      if (!values) continue;
      const isAlike = (sentence.claims ?? []).includes('ie') === isIe;
      const rank = commentBank().fits(sentence, this.#context) ? 2 : Number(isAlike);
      if (!best || rank > best.rank) best = { rank, sentence, values };
      if (rank === 2) break;
    }
    if (!best) return null;
    const row = asWritten(bankRow(best.sentence, this.#context), text);
    return { ...row, rests: engine().provenanceWith(best.sentence, this.#context, best.values) };
  }

  /** What is left to try, once every sentence has been looked for exactly. */
  guessed(text: string): Row {
    const other = this.#withOtherMarks(text);
    if (other) return this.#found(other);
    const near = this.#sentences.find(each => !this.#used.has(each.id) && commentBank().usedBy(each, [text]) > 0);
    if (!near) return this.#own(text);
    const row = bankRow(near, this.#context);
    if (text === row.text) return this.#found(row);
    // The record says the teacher didn't write it so: it is the bank's, and Generate replaces it.
    if (this.#saysWhose && !this.#teachers.has(text)) return this.#take(asWritten(row, text));
    const drafted = commentBank().fits(near, this.#context) ? row.drafted : null;
    return this.#take({ ...row, text, drafted, isEdited: true });
  }
}

export function recoverRows(text: string, context: Context, record: CommentRecord | null): readonly Row[] {
  const reader = new Reader(context, record);
  const texts = sentencesOf(text);
  const found: (Row | string)[] = [];
  for (let i = 0; i < texts.length;) {
    const own = texts[i] ?? '';
    const line = reader.classLine(texts.slice(i));
    found.push(line?.row ?? reader.recorded(own, i === 0) ?? reader.exact(own, i === 0) ?? own);
    i += line?.length ?? 1;
  }
  return found.map(each => (typeof each === 'string' ? reader.guessed(each) : each));
}
