// What the database would keep for an edit, and what it would refuse: fv.mark_from and the checks on fv.mark_part.
import type { Edit, Held, Json } from '../change.ts';

/** The database refuses the whole change. */
export class Refused extends Error {}

type Fields = Readonly<Record<string, Json | undefined>>;

const isBetween = (value: Json | undefined, least: number, most: number): boolean =>
  typeof value === 'number' && value >= least && value <= most;
const isWhole = (value: Json | undefined, least: number, most: number): boolean =>
  Number.isInteger(value) && isBetween(value, least, most);
const isFields = (put: Json): put is Fields => typeof put === 'object' && put !== null && !Array.isArray(put);

function isScore(put: Json): boolean {
  if (!isFields(put)) return false;
  const { points = null, outOf = null, complete = null } = put;
  if (points === null) return typeof complete === 'boolean' && outOf === null;
  const isTotal = outOf === null || (isBetween(outOf, 0, 100_000) && outOf !== 0);
  return complete === null && isBetween(points, 0, 1_000_000) && isTotal;
}

/** Only a rubric with levels of its own has a step above Extending or below Emerging. */
function isLevel(put: Json, hasOwnLevels: boolean): boolean {
  if (!isFields(put) || !isWhole(put.level, 1, 4) || !isWhole(put.sign, -1, 1)) return false;
  return hasOwnLevels || !((put.level === 4 && put.sign === 1) || (put.level === 1 && put.sign === -1));
}

const isReading = (put: Json): boolean =>
  Array.isArray(put) && put.length === 4 && put.every((each: Json) => each === null || isWhole(each, 0, 2 ** 31 - 1));

function isPossible({ part, criterion, put }: Held): boolean {
  switch (part) {
    case 'score':
      return isScore(put);
    case 'level':
      return isLevel(put, criterion !== undefined);
    case 'reading':
      return isReading(put);
    case 'status':
      return put === 'missing' || put === 'excused' || put === 'late';
    case 'tick':
    case 'separate':
    case 'cleared':
    case 'cleared_all':
    case 'return':
      return typeof put === 'boolean';
    case 'note':
      return typeof put === 'string' && Array.from(put).length <= 300;
    case 'comment':
    case 'line':
    case 'beyond':
    case 'own':
      return typeof put === 'string';
  }
}

/** Whether the part names the one row, box or period it is about, and nothing else. */
function isAboutRightly({ part, criterion, competency, checkbox, period }: Held): boolean {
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
    (part === 'reading') === (period !== undefined)
  );
}

/** The part as it is kept. False and blank words are kept as nothing. */
export function keptFrom({ student: _student, work: _work, ...held }: Edit): Held {
  const isBlank = typeof held.put === 'string' && held.part !== 'status' && !held.put.trim();
  if (!isAboutRightly(held) || (held.put !== null && !isBlank && !isPossible(held))) throw new Refused();
  return isBlank || (held.put === false && held.part !== 'return') ? { ...held, put: null } : held;
}
