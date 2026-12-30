// Every student's answer to one question of a quiz, with the same answers folded into one row. What makes two answers the
// same, which are right and what a row says are today's card's (teacher/quiz-card-groups.ts). Nothing here saves.
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import './layer.ts';
import { isByLevel, resultTogether } from '../layer/grades/quiz.ts';
import { spelled } from '../layer/grades/quiz-key.ts';
import { quizBlankIds, quizBlanksForm } from '../shared/quiz-blanks.ts';
import { quizMatchForm } from '../shared/quiz-match.ts';
import { quizNumberRead, quizNumberUnit } from '../shared/quiz-number.ts';
import { quizOrderForm } from '../shared/quiz-order.ts';
import { quizAnswerText } from '../shared/quiz-try-rules.ts';
import { askedOf } from './quizAsked.ts';
import { RESULTS, reviewOf, wordsOf } from './quizMarks.ts';
import { plainMark } from './quizModel.ts';

/** One student's answer, on the try that is read first. */
export interface Entry {
  readonly student: Fields;
  readonly attemptId: string;
  /** Which try, where it is one more than the student's first to read. 0 for that one. */
  readonly otherTry: number;
  readonly answer: Fields | null;
  readonly review: Fields;
  readonly mark: Fields;
}

/** Answers that are one row. */
export interface Row {
  readonly id: string;
  readonly who: readonly Entry[];
  readonly words: string;
  /** As Count As Right keeps it, or null where it can't be counted. */
  readonly form: unknown;
  /** The points they all have. Null when they differ, or wait. */
  readonly points: number | null;
  readonly change: RowChange;
  /** None of them counts. */
  readonly isOut: boolean;
  /** Answers the teacher counted as right that are in it. */
  readonly counted: readonly { readonly words: string; readonly form: unknown }[];
  readonly canCount: boolean;
  /** What the key says of it, on a question given to everyone or dropped. */
  readonly plain: string;
  /** Wrong answers given once, folded into this one. */
  readonly others: readonly Row[];
}

/** Whether a row still has the key's points. */
export type RowChange = 'none' | 'some' | 'all' | 'counted';

export interface Layout {
  readonly entries: readonly Entry[];
  readonly rows: readonly Row[];
  /** Each apart, with its own points box. */
  readonly once: readonly Row[];
}

const resultOf = ({ mark }: Entry): string => textOf(mark['result']);
export const isWaitingEntry = (entry: Entry): boolean => resultOf(entry) === 'waiting';
const isOutEntry = (entry: Entry): boolean => resultOf(entry) === 'out';
export const isAssessed = (entry: Entry): boolean => !isWaitingEntry(entry) && !isOutEntry(entry);

function entriesFor(question: Fields, student: Fields): readonly Entry[] {
  const { sug, row, status } = student;
  const marked = listOf(fieldsOf(sug)['tries']).map(fieldsOf);
  if (!marked.length || status === 'EXC') return [];
  const counted = fieldsOf(fieldsOf(sug)['counted'])['attempt_id'];
  const waiting = marked.filter(each => Number(each['waiting']) > 0).at(-1);
  const first = marked.find(each => each['attempt_id'] === counted) ?? waiting ?? marked.at(-1);
  const sent = listOf(fieldsOf(row)['tries']).map(fieldsOf);
  const id = textOf(question['id']);
  return marked.flatMap(marks => {
    const raw = sent.find(each => each['attempt_id'] === marks['attempt_id']);
    const mark = fieldsOf(fieldsOf(marks['questions'])[id]);
    const isFirst = marks === first;
    // A Text answer is there for every try, to assess them all down one column.
    if (!raw || (!isFirst && question['kind'] !== 'text' && mark['result'] !== 'waiting')) return [];
    const answer = listOf(raw['answers'])
      .map(fieldsOf)
      .find(each => each['question_id'] === id);
    if (!isFirst && !answer) return [];
    return {
      student,
      attemptId: textOf(raw['attempt_id']),
      otherTry: isFirst ? 0 : Number(marks['try']),
      answer: answer ?? null,
      review: reviewOf(raw, id),
      mark,
    };
  });
}

/** What two answers must share to be one row. A Text answer's accents count: "été" and "ete" are two. */
function keyOf(question: Fields, answer: Fields | null): string {
  const { kind, body, choices } = question;
  const said = answer?.['answer'] ?? null;
  const word = (typed: unknown): string => spelled(textOf(typed), askedOf(question));
  if (said === null || (typeof said === 'string' && !quizAnswerText(said))) return 'none';
  if (Array.isArray(said) && !said.length) return 'none';
  switch (kind) {
    case 'choice':
      return `c:${JSON.stringify(Array.isArray(said) ? said.map(textOf).sort() : said)}`;
    case 'true_false':
      return `t:${JSON.stringify(said)}`;
    case 'number':
      return numberKey(body, said);
    case 'short':
      return `s:${word(said)}`;
    case 'blanks':
      return `b:${JSON.stringify(quizBlankIds(body).map((id: string) => word(fieldsOf(said)[id])))}`;
    case 'match':
      return `m:${JSON.stringify(quizMatchForm({ body, choices }, said))}`;
    case 'order':
      return `o:${JSON.stringify(quizOrderForm({ choices }, said))}`;
    default:
      return `s:${textOf(said).normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()}`;
  }
}

function numberKey(body: unknown, said: unknown): string {
  const read = typeof said === 'string' ? fieldsOf(quizNumberRead(said, body)) : {};
  const value = numberOf(read['value']);
  return value === null ? `n:${Number(said)}` : `n:${value} ${quizNumberUnit(read['unit'])}`;
}

/** An answer as Count As Right keeps it with the key. */
function formOf({ kind, body, choices }: Fields, answer: Fields | null): unknown {
  const said = answer?.['answer'] ?? null;
  switch (kind) {
    case 'choice':
      return Array.isArray(said) && said.length ? said.map(textOf).sort() : null;
    case 'true_false':
      return typeof said === 'boolean' ? said : null;
    case 'number':
      return typeof said === 'number' || quizAnswerText(said) ? said : null;
    case 'short':
      return quizAnswerText(said) ? said : null;
    case 'match':
      return quizMatchForm({ body, choices }, said);
    case 'order':
      return quizOrderForm({ choices }, said);
    case 'blanks':
      return quizBlanksForm(body, said);
    default:
      return null;
  }
}

/** How the key marks an answer, whatever the teacher has done to it since. */
function plainOf(question: Fields, answer: Fields | null): string {
  const answers = answer ? [{ question_id: question['id'], answer: answer['answer'] }] : [];
  const sent = { attempt_id: '', try: 1, sent_at: 'key', reviews: [], answers };
  return textOf(plainMark(question, sent)['result']);
}

const NO_ANSWER = 'No Answer';
const saidIn = (question: Fields, { answer }: Entry): string =>
  wordsOf(question, answer?.['answer'] ?? null)
    .replace(/\s+/g, ' ')
    .trim() || NO_ANSWER;

/** What the row's answers say, the most common wording first. */
function wordsFor(question: Fields, who: readonly Entry[]): string {
  const counts = new Map<string, number>();
  for (const entry of who) {
    const words = saidIn(question, entry);
    counts.set(words, (counts.get(words) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([, a], [, b]) => b - a)
    .map(([words]) => words)
    .join(' · ');
}

const reasonOf = ({ review }: Entry): string => textOf(review['reason']);

function changeOf(who: readonly Entry[], live: readonly (number | null)[]): RowChange {
  const areSame = live.every(each => each === live[0]);
  if (!live.length) return 'none';
  if (!areSame && live.some(each => each !== null)) return 'some';
  const areAll = (...reasons: readonly string[]) =>
    reasons.some(reason => who.every(each => reasonOf(each) === reason));
  return areAll('answer', 'changed') ? 'all' : areAll('right') ? 'counted' : 'none';
}

function rowOf(question: Fields, id: string, who: readonly Entry[], more: Partial<Row> = {}): Row {
  const live = who
    .filter(each => !isOutEntry(each))
    .map(each => (isWaitingEntry(each) ? null : numberOf(each.mark['earned'])));
  return {
    id,
    who,
    words: wordsFor(question, who),
    form: null,
    points: live.length > 0 && live.every(each => each === live[0]) ? (live[0] ?? null) : null,
    change: changeOf(who, live),
    isOut: !live.length,
    counted: [],
    canCount: false,
    plain: '',
    others: [],
    ...more,
  };
}

/** Rows for a question the key marks: the right answers in one, each wrong one in its own, and the wrong ones only one
    student gave folded together. A Short Answer given once stands apart instead, with its own points box in view. */
function foldedRows(question: Fields, buckets: readonly Row[]): Pick<Layout, 'rows' | 'once'> {
  const accepted = listOf(fieldsOf(question['key'])['accepted']).map(each => JSON.stringify(each));
  const isCounted = ({ form }: Row) => form !== null && accepted.includes(JSON.stringify(form));
  const isUntouched = ({ who }: Row) => !who.some(reasonOf);
  const isKeys = (row: Row) =>
    isUntouched(row) &&
    plainOf(question, row.who[0]?.answer ?? null) === 'right' &&
    row.who.every(each => resultOf(each) === 'right');
  const countedIn = (row: Row) => (isCounted(row) ? [{ words: row.words, form: row.form }] : []);
  const whole = (row: Row): Row => ({
    ...row,
    canCount: row.form !== null && !isCounted(row),
    counted: countedIn(row),
  });
  const rights = buckets.filter(isKeys);
  const wrong = buckets.filter(row => !isKeys(row));
  const standsApart = question['kind'] === 'short';
  const single = wrong.filter(row => (standsApart || isUntouched(row)) && row.who.length === 1);
  const once = standsApart || single.length > 1 ? single : [];
  const first = ({ who }: Row) => numberOf(who[0]?.mark['earned']) ?? 0;
  const rest = wrong
    .filter(row => !once.includes(row))
    .sort((a, b) => first(b) - first(a) || b.who.length - a.who.length)
    .map(whole);
  const together = (id: string, rows: readonly Row[], more: Partial<Row>) =>
    rows.length
      ? [
          rowOf(
            question,
            id,
            rows.flatMap(({ who }) => who),
            more,
          ),
        ]
      : [];
  const counted = rights.flatMap(countedIn);
  const right = together('right', rights, { change: counted.length ? 'counted' : 'none', counted });
  const others = standsApart ? [] : together('other', once, { words: '', others: once.map(whole) });
  return { rows: [...right, ...rest, ...others], once: standsApart ? once.map(whole) : [] };
}

/** The answers that are the same, in the class's order. */
function bucketsOf(question: Fields, entries: readonly Entry[]): readonly Row[] {
  const by = new Map<string, Entry[]>();
  for (const entry of entries) {
    const key = keyOf(question, entry.answer);
    by.set(key, [...(by.get(key) ?? []), entry]);
  }
  return [...by.entries()].map(([id, who]) =>
    rowOf(question, id, who, { form: formOf(question, who[0]?.answer ?? null) }),
  );
}

/** One question's rows. */
export function layoutOf(model: Fields, question: Fields): Layout {
  const all = listOf(model['students']).flatMap(student => entriesFor(question, fieldsOf(student)));
  const entries = all.filter(({ otherTry }) => !otherTry);
  const alone = (some: readonly Entry[]) =>
    some.map(entry => rowOf(question, `one:${entry.attemptId}`, [entry], { form: null }));
  // On a try that isn't the one to read first. One to assess may be what the best try waits on.
  const later = alone(all.filter(({ otherTry }) => otherTry));
  if (isByLevel(askedOf(question))) return { entries, rows: [], once: alone(all) };
  const buckets = bucketsOf(question, entries);
  const bySize = (a: Row, b: Row) => b.who.length - a.who.length;
  if (question['kind'] === 'text') {
    const sorted = [...buckets].sort(bySize);
    const isShared = ({ who }: Row) => who.length > 1;
    return { entries, rows: sorted.filter(isShared), once: [...sorted.filter(row => !isShared(row)), ...later] };
  }
  if (question['for_everyone']) {
    const rows = buckets.map(row => ({ ...row, plain: plainOf(question, row.who[0]?.answer ?? null) }));
    const isRight = ({ plain }: Row) => Number(plain === 'right');
    return { entries, rows: rows.sort((a, b) => isRight(b) - isRight(a) || bySize(a, b)), once: [] };
  }
  const { rows, once } = foldedRows(question, buckets);
  return { entries, rows, once: [...once, ...later] };
}

/** How a row reads: what its answers share, or what the key says of it. */
export function rowResult(question: Fields, { isOut, plain, points, who }: Row): string {
  if (isOut) return 'out';
  const results = who.flatMap(entry => (isOutEntry(entry) ? [] : (oneOf(resultOf(entry), RESULTS) ?? [])));
  return plain || resultTogether(askedOf(question), points, results);
}

/** A row by its id, among those folded into others too. */
export const rowWith = ({ rows, once }: Layout, id: string): Row | undefined =>
  [...rows, ...once, ...rows.flatMap(({ others }) => others)].find(row => row.id === id);
