// An answer against its question's key: how much of it is right, before anything the teacher says of it.
import type { Json } from '../change.ts';
import type { Fields } from '../fields.ts';
import { amount, isOn, list, text, whole } from '../reads.ts';
import type { Put } from '../reads.ts';
import { fieldIn } from '../view.ts';
import { onPaper } from './numbers.ts';

/** What marking needs of a question. */
export type Asked = Pick<Fields<'question'>, 'kind' | 'points' | 'body' | 'answer' | 'forEveryone'>;

/** White space, and the spaces a French keyboard puts before punctuation. */
const EDGES = /^[\t\n\v\f\r \u00a0\u202f]+|[\t\n\v\f\r \u00a0\u202f]+$/g;
const trimmed = (said: Put): string => text(said).replace(EDGES, '');

const listIn = (put: Put): readonly Put[] => (Array.isArray(put) ? put.map((each: Json) => each) : []);
const idsIn = (put: Put): readonly string[] => listIn(put).flatMap(each => text(fieldIn(each, 'id')) || []);
const rulesOf = ({ answer }: Asked) => whole(answer?.['rules']) ?? {};
/** Answers the teacher has counted as right since, each a whole answer. */
const acceptedOf = ({ answer }: Asked): readonly Put[] => listIn(answer?.['accepted']);

/** A typed answer as the key's Spelling reads it: capitals, extra spaces and accents left out when it says so. */
export function spelled(said: Put, question: Asked): string {
  const rules = rulesOf(question);
  let word = text(said).normalize('NFC');
  if (isOn(rules['ignore_spaces'])) word = trimmed(word.replace(/\s+/g, ' '));
  if (isOn(rules['ignore_caps'])) word = word.toLowerCase();
  return isOn(rules['ignore_accents']) ? word.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : word;
}

/* ── Answers in parts: blanks, matches, an order ── */

interface Parts {
  /** Every blank or item. Of an order, every one but the last: whether the one after it is the right one. */
  readonly all: readonly string[];
  readonly right: readonly string[];
}

const partsOr = (all: readonly string[], isAccepted: boolean, isRight: (id: string) => boolean): Parts => ({
  all,
  right: isAccepted ? all : all.filter(isRight),
});

function blanksRight(question: Asked, said: Put): Parts {
  const all = idsIn(question.body?.['parts']);
  const word = (put: Put): string => spelled(put, question);
  const typed = (id: string): string => word(fieldIn(said, id));
  const wanted = (id: string): readonly Put[] => [fieldIn(question.answer?.['answer'], id)].flat();
  const isAccepted = acceptedOf(question).some(one => all.every(id => word(fieldIn(one, id)) === typed(id)));
  return partsOr(all, isAccepted, id => typed(id) !== '' && wanted(id).some(put => word(put) === typed(id)));
}

function matchesRight(question: Asked, said: Put): Parts {
  const all = idsIn(question.body?.['items']);
  const chose = (id: string): string => text(fieldIn(said, id));
  const isAccepted = acceptedOf(question).some(one => all.every(id => text(fieldIn(one, id)) === chose(id)));
  const key = question.answer?.['answer'];
  return partsOr(all, isAccepted, id => chose(id) !== '' && chose(id) === text(fieldIn(key, id)));
}

function orderRight(question: Asked, said: Put): Parts {
  const key = list(question.answer?.['answer']);
  const order = list(said);
  const after = (ids: readonly string[], id: string): string | undefined => ids[ids.indexOf(id) + 1];
  const isAccepted = acceptedOf(question).some(one => list(one).join() === order.join());
  return partsOr(
    key.slice(0, -1),
    order.length > 0 && isAccepted,
    id => order.includes(id) && after(order, id) === after(key, id),
  );
}

/** Null: this kind of question has only one part. */
export function partsRight(question: Asked, said: Put): Parts | null {
  if (question.kind === 'blanks') return blanksRight(question, said);
  if (question.kind === 'match') return matchesRight(question, said);
  return question.kind === 'order' ? orderRight(question, said) : null;
}

/* ── Numbers ── */

interface Amount {
  readonly value: number;
  readonly unit: string;
}

const NUMBER = /^([-+]?)\s*(?:(\d+)\s+(\d+)\/(\d+)|(\d+)\/(\d+)|(\d+(?:[.,]\d*)?|[.,]\d+))(.*)$/;
const LONGEST = 100;
const LARGEST = 1e12;

/** A typed number: "1.5", "1,5", and where the question takes them "9/4", "2 1/4" and a unit after it. Null: it isn't one
    this question takes. */
function numberTyped(typed: string, body: Asked['body']): Amount | null {
  const said = trimmed(typed);
  const [, minus, whole2, top2, under2, top1, under1, plain, rest = ''] = NUMBER.exec(said) ?? [];
  const unit = rest.trim();
  const isFraction = plain === undefined;
  // A question that marks the unit doesn't show it, and says so.
  const takesUnit = Boolean(body?.['unit']) || isOn(body?.['unit_hidden']);
  const isTaken = (!isFraction || isOn(body?.['fractions'])) && (!unit || takesUnit) && !/^[\d/.,]/.test(unit);
  if (minus === undefined || said.length > LONGEST || !isTaken) return null;
  const size = isFraction
    ? Number(whole2 ?? 0) + Number(top2 ?? top1) / Number(under2 ?? under1)
    : Number(plain.replace(',', '.'));
  return size <= LARGEST ? { value: minus === '-' ? -size : size, unit } : null;
}

/** "Cups." is "cups", and "m / s" is "m/s". */
const unitRead = (unit: string): string => unit.normalize('NFC').toLowerCase().replace(/\s+/g, '').replace(/\.$/, '');

function numberRight(question: Asked, put: Put): number | null {
  const { body, answer } = question;
  const amountOf = (one: Put): Amount | null => {
    const value = amount(one);
    if (value !== null) return { value, unit: '' };
    return body && typeof one === 'string' ? numberTyped(one, body) : null;
  };
  const said = amountOf(put);
  if (!said) return 0;
  const rules = rulesOf(question);
  const unit = text(body?.['unit']);
  const isUnitMarked = isOn(rules['unit_required']) && unit !== '';
  const isUnit = (wanted: string): boolean => !isUnitMarked || unitRead(wanted) === unitRead(said.unit);
  const isNear = (wanted: number, within: number): boolean => onPaper(Math.abs(said.value - wanted)) <= onPaper(within);
  const isAccepted = acceptedOf(question).some(one => {
    const wanted = amountOf(one);
    return wanted && isNear(wanted.value, 0) && isUnit(wanted.unit);
  });
  if (isAccepted) return 1;
  const key = amount(answer?.['answer']);
  if (key === null || !isNear(key, amount(answer?.['tolerance']) ?? 0)) return 0;
  if (isUnit(unit)) return 1;
  return rules['missing_unit'] === 'assess' ? null : 0;
}

/* ── Any answer ── */

/** One of the answers the key takes. */
function isOneOf(question: Asked, wanted: readonly Put[], said: Put): boolean {
  if (question.kind === 'choice') {
    const chosen = (put: Put): string => [...list(put)].sort().join();
    return Array.isArray(said) && wanted.some(put => Array.isArray(put) && chosen(put) === chosen(said));
  }
  if (question.kind === 'true_false') return typeof said === 'boolean' && wanted.includes(said);
  return wanted.flat().some(put => typeof put === 'string' && spelled(put, question) === spelled(said, question));
}

/** How much of an answer the key takes, from 0 to 1. Null: only the teacher can say. */
export function shareRight(question: Asked, said: Put): number | null {
  if (question.kind === 'text') return null;
  if (question.kind === 'number') return numberRight(question, said);
  const parts = partsRight(question, said);
  if (!parts) {
    if (isOneOf(question, [question.answer?.['answer'], ...acceptedOf(question)], said)) return 1;
    return question.kind === 'short' && rulesOf(question)['others'] !== 'wrong' ? null : 0;
  }
  const { all, right } = parts;
  const isAll = all.length > 0 && right.length === all.length;
  if (isAll || !all.length || rulesOf(question)['score'] === 'all') return isAll ? 1 : 0;
  return right.length / all.length;
}

/** Nothing in it. */
export const isBlank = (said: Put): boolean =>
  said === undefined ||
  said === null ||
  (typeof said === 'string' && !trimmed(said)) ||
  (Array.isArray(said) && !said.length);
