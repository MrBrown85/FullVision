// A question as the quiz screens have it, given to layer/grades/ to say what an answer to it comes to.
import type { Json } from '../layer/change.ts';
import type { Asked } from '../layer/grades/quiz-key.ts';
import type { Fields } from './check.ts';
import { fieldsOf, numberOf, oneOf } from './check.ts';

const KINDS = ['choice', 'true_false', 'number', 'text', 'short', 'blanks', 'match', 'order'] as const;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- plain data, as it is kept
const kept = (put: unknown) => fieldsOf(put) as Readonly<Record<string, Json>>;

export const askedOf = ({ kind, points, body, key, for_everyone: forEveryone }: Fields): Asked => ({
  kind: oneOf(kind, KINDS) ?? 'text',
  points: numberOf(points) ?? 0,
  body: body ? kept(body) : null,
  answer: kept(key),
  forEveryone: oneOf(forEveryone, ['full_points', 'dropped']),
});

/** What a student gave, or the key holds. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- plain data, as it is kept
export const saidOf = (answer: unknown): Json => (answer ?? null) as Json;
