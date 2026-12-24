import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { readSavedComment } from '../../../data-api/commentSaved.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk, settlePronouns } from '../model/desk.ts';
import { approve, generate, writeSentence } from '../model/act.ts';
import { madeFacts, PLACE } from './made.ts';
import { begin, moveFacts, saveCommentChange } from './stand.ts';

vi.mock(import('../../../data-api/commentSaved.ts'), async load => ({
  ...(await load()),
  ...(await import('./stand.ts')).savedDoor,
}));
vi.mock(import('../../../data-api/commentFacts.ts'), async load => ({
  ...(await load()),
  ...(await import('./stand.ts')).factsDoor,
}));

beforeAll(loadCommentEngine);
beforeEach(() => begin());

function desk(): Desk {
  const now = readDesk(PLACE);
  if (!now) throw new Error('There is no desk.');
  return now;
}

const HE = { subj: 'he', obj: 'him', poss: 'his', refl: 'himself', verb: 's', capSubj: 'He', onFile: true };

it('new pronouns go in the bank’s sentences of a draft, and leave the teacher’s (F17 F19)', () => {
  moveFacts({ pronouns: HE });
  generate(desk());
  writeSentence(desk(), 'yours', 'He sings.');
  moveFacts({ pronouns: madeFacts().pronouns });
  settlePronouns(PLACE);
  const { words } = readSavedComment(PLACE);
  expect(words).toContain('He sings.');
  expect(words.replace('He sings.', '')).not.toMatch(/\b(he|him|his)\b/i);
  expect(desk().oldPronouns).toBeNull();
});

it('an approved comment keeps its words when the pronouns change (M8 M16)', () => {
  moveFacts({ pronouns: HE });
  generate(desk());
  approve(PLACE);
  const before = readSavedComment(PLACE);
  moveFacts({ pronouns: madeFacts().pronouns });
  settlePronouns(PLACE);
  expect(readSavedComment(PLACE)).toMatchObject({ words: before.words, approvedAt: before.approvedAt });
});

it('reads a comment another device saved over the one here', () => {
  generate(desk());
  saveCommentChange(PLACE, { words: 'Typed elsewhere.', record: { teacher_text: ['Typed elsewhere.'] } });
  expect(desk().rows).toMatchObject([{ text: 'Typed elsewhere.', isEdited: true }]);
});
