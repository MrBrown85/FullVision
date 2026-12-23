/**
 * The bank's words, order and fields, held by one hash (docs/decisions/2026-12-23-comment-bank-shape.md). A family reads
 * these sentences, so a change to any of them is made on purpose: put the new hash here and say in the commit what
 * changed and why.
 */
import './setup.js';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { COMMENT_BANK } from '../shared/comment-bank.js';

const SAME_WORDS = '3602122932b9d113b04e15852b361cc8a59c56822136d0d318f00debdab25a0a';

/** Every record in order, one to a line, its fields by name: the order they are written in says nothing. */
const line = record =>
  JSON.stringify(
    Object.fromEntries(
      Object.keys(record)
        .sort()
        .map(key => [key, record[key]]),
    ),
  );

it('has every sentence as it was, word for word and in its order', () => {
  const dump = Object.entries(COMMENT_BANK).flatMap(([name, list]) => [`# ${name}`, ...list.map(line)]);
  const hash = createHash('sha256')
    .update(dump.join('\n') + '\n')
    .digest('hex');
  expect(hash).toBe(SAME_WORDS);
});
