/**
 * The built-in comment bank is made from data/comment-bank/ by scripts/build-comment-bank.mjs, which checks each
 * sentence against shared/comment-bank-format.ts.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bankModule, BUILT, problems, readBank } from '../scripts/build-comment-bank.mjs';

const bank = readBank();
const first = bank.sentences[0];
/** What the check says of the bank with one more sentence in it. */
const withOne = (change, list = 'sentences') =>
  problems({ ...bank, [list]: [...bank[list], { ...first, id: 'new1', ...change }] });

describe('the built comment bank', () => {
  it('is as data/comment-bank/ says: if not, run node scripts/build-comment-bank.mjs', () => {
    expect(readFileSync(BUILT, 'utf8') === bankModule(bank)).toBe(true);
  });

  it('keeps to the format, with no id used twice', () => {
    expect(problems(bank)).toEqual([]);
    expect(withOne({})).toEqual([]);
  });

  it('refuses an id that another sentence has, or had', () => {
    expect(withOne({ id: first.id })).toEqual(['gv01 is the id of two sentences']);
    expect(withOne({ id: 'm02' })).toEqual(['m02 is the id of a retired sentence']);
    expect(withOne({ id: 'n11' })).toEqual(['n11 was the id of a sentence that has left the bank']);
    expect(withOne({ id: 'm02' }, 'retired')).toEqual(['m02 is the id of two retired sentences']);
  });

  it('refuses a field, a condition, a claim or a slot the format does not have', () => {
    expect(withOne({ clams: [] })).toEqual(['new1: clams cannot be []']);
    expect(withOne({ when: { standing: 'Profficient' } })).toEqual(['new1: when cannot be {"standing":"Profficient"}']);
    expect(withOne({ when: { mood: 1 } })).toEqual(['new1: when cannot be {"mood":1}']);
    expect(withOne({ claims: ['grades'] })).toEqual(['new1: claims cannot be ["grades"]']);
    expect(withOne({ text: '{He} can {strengths}.' })).toEqual(['new1 prints {strengths} without needing it']);
    const { claims: _claims, ...unclaimed } = first;
    expect(problems({ ...bank, sentences: [unclaimed] })).toEqual(['gv01 has no claims']);
  });
});
