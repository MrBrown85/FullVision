import { beforeAll, expect, it } from 'vitest';
import { engine, loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { compose, typedRow } from '../model/rows.ts';
import { sentenceFor } from '../model/say.ts';
import {
  factsThen,
  holdsName,
  isPronounNoted,
  nameThen,
  renamed,
  saidNow,
  wordsGone,
  writtenWith,
} from '../model/who.ts';
import { madeDesk, madeFacts } from './made.ts';

beforeAll(loadCommentEngine);
const facts = madeFacts();
const HE = () => engine().pronounsFrom('he/him');

it('says the bank’s sentences with new pronouns, and nothing of the teacher’s (F17)', () => {
  const now = madeDesk();
  const was = engine().contextOf(factsThen(facts, HE(), null), {});
  const next = sentenceFor(
    { ...now, context: was, facts: factsThen(facts, HE(), null) },
    { box: 'next', fact: 'comp:evi' },
    {},
  );
  if (!next) throw new Error('The bank has no next step.');
  const typed = typedRow('Noor likes his map.');
  const old = compose([typed, next]);
  const said = compose(saidNow(old.rows, now.context, was));
  expect(said.rows[0]?.text).toBe('Noor likes his map.');
  expect(said.rows[1]?.text).not.toMatch(/\b(he|him|his)\b/i);
  expect(
    writtenWith(old.text, facts, { pronouns: HE(), sentences: [] }, then => engine().contextOf(then, {}))?.subj ?? 'he',
  ).toBe('he');
});

it('points out a sentence of the teacher’s that holds an old word, until it is dismissed (M26 M27)', () => {
  const row = typedRow('He is kind.');
  expect(isPronounNoted(row, facts, { pronouns: HE() })).toBe(true);
  expect(isPronounNoted(row, facts, { pronouns: HE(), pronoun_ok: ['He is kind.'] })).toBe(false);
  expect(isPronounNoted(typedRow('It went well.'), facts, { pronouns: HE() })).toBe(false);
  expect(wordsGone(facts.pronouns, HE())).toContain('they');
});

it('finds an old name as a whole word only (M15)', () => {
  expect(nameThen(facts, { name: 'Al' })).toBe('Al');
  expect(nameThen(facts, { name: 'Noor' })).toBeNull();
  expect([holdsName('Al also sings.', 'Al'), holdsName('She also sings.', 'Al')]).toEqual([true, false]);
  expect(renamed('Al’s map helped Al.', 'Al', 'Noor')).toBe('Noor’s map helped Noor.');
});
