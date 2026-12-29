// What the database would keep for an edit of a mark, and what it would refuse: fv.mark_from and the checks on
// fv.mark_part.
import type { Held, Json, MarkEdit, PartOf } from '../change.ts';
import { WORK_MARKS } from './work-marks.ts';

/** The database refuses the whole change. Its message says why. */
export class Refused extends Error {
  constructor(why = 'not possible') {
    super(why);
  }
}

type Values = Readonly<Record<string, Json | undefined>>;

const isBetween = (value: Json | undefined, least: number, most: number): boolean =>
  typeof value === 'number' && value >= least && value <= most;
const isWhole = (value: Json | undefined, least: number, most: number): boolean =>
  Number.isInteger(value) && isBetween(value, least, most);
const isValues = (put: Json): put is Values => typeof put === 'object' && put !== null && !Array.isArray(put);
const isWords = ({ put }: Held): boolean => typeof put === 'string';
const isOnOrOff = ({ put }: Held): boolean => typeof put === 'boolean';

function isScore({ put }: Held): boolean {
  if (!isValues(put)) return false;
  const { points = null, outOf = null, complete = null } = put;
  if (points === null) return typeof complete === 'boolean' && outOf === null;
  const isTotal = outOf === null || (isBetween(outOf, 0, 100_000) && outOf !== 0);
  return complete === null && isBetween(points, 0, 1_000_000) && isTotal;
}

/** Only a rubric with levels of its own has a step above Extending or below Emerging. */
function isLevel({ put, criterion }: Held): boolean {
  if (!isValues(put) || !isWhole(put.level, 1, 4) || !isWhole(put.sign, -1, 1)) return false;
  return criterion !== undefined || !((put.level === 4 && put.sign === 1) || (put.level === 1 && put.sign === -1));
}

const isReading = ({ put }: Held): boolean =>
  Array.isArray(put) && put.length === 4 && put.every((each: Json) => each === null || isWhole(each, 0, 2 ** 31 - 1));

const POSSIBLE: Readonly<Record<string, ((held: Held) => boolean) | undefined>> = {
  score: isScore,
  level: isLevel,
  reading: isReading,
  status: ({ put }) => put === 'missing' || put === 'excused' || put === 'late',
  comment: isWords,
  line: isWords,
  beyond: isWords,
  own: isWords,
  note: ({ put }) => typeof put === 'string' && Array.from(put).length <= 300,
  tick: isOnOrOff,
  separate: isOnOrOff,
  cleared: isOnOrOff,
  cleared_all: isOnOrOff,
  return: isOnOrOff,
};

const ON_ANSWERS = new Set<string>(['assessed', 'review', 'remark']);

/** Whether the part names the one row, box or period it is about, and nothing else. */
function isAboutRightly({ part, criterion, competency, checkbox, period, try: tried, question }: Held): boolean {
  const rows = Number(criterion !== undefined) + Number(competency !== undefined);
  const isRowRight = {
    level: rows <= 1,
    separate: rows <= 1,
    line: rows === 1,
    beyond: criterion !== undefined && rows === 1,
    own: criterion !== undefined && rows === 1,
  }[part as string];
  return (
    (isRowRight ?? rows === 0) &&
    (part === 'tick') === (checkbox !== undefined) &&
    (part === 'reading') === (period !== undefined) &&
    ON_ANSWERS.has(part) === (tried !== undefined) &&
    (tried === undefined) === (question === undefined)
  );
}

/** The part as it is kept. False and blank words are kept as nothing. */
export function keptFrom({ student: _student, work: _work, ...held }: MarkEdit): Held {
  const isBlank = typeof held.put === 'string' && held.part !== 'status' && !held.put.trim();
  const isPossible =
    held.put === null || isBlank || (WORK_MARKS[held.part]?.(held.put) ?? POSSIBLE[held.part]?.(held)) === true;
  if (!isPossible || !isAboutRightly(held)) throw new Refused();
  return isBlank || (held.put === false && held.part !== 'return') ? { ...held, put: null } : held;
}

/** The row or box a part is about, or the question and the try. */
export const namedIn = ({ criterion, competency, checkbox, try: tried, question }: PartOf): readonly string[] =>
  [criterion, competency, checkbox, tried, question].filter(id => id !== undefined);
