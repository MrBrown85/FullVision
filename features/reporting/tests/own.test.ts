import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { beginOnSheet, beginOwn, ownParts, readOwn } from '../model/own.ts';
import { typedRow } from '../model/rows.ts';
import { madeDesk } from './made.ts';

beforeAll(loadCommentEngine);

it('keeps no grade, support or closing sentence, and starts on another part (L21)', () => {
  expect(ownParts().map(({ id }) => id)).toEqual(['bestPiece', 'strengths', 'habits', 'notHandedIn', 'nextStep']);
  const desk = madeDesk({ rows: [typedRow('Mine.', { step: 'grade' })] });
  expect(beginOwn(desk, 0)).toMatchObject({ refused: 'grade', part: 'bestPiece', text: 'Mine.' });
  expect(beginOnSheet(desk, 'closing', '')).toMatchObject({ refused: 'closing' });
});

it('leaves blanks for the name and pronouns, and stops a word about health (L18 L19)', () => {
  const draft = { at: null, part: 'strengths', caseId: '', refused: null } as const;
  const kept = readOwn(madeDesk(), { ...draft, text: 'Noor shares her ideas with care.' });
  expect(kept).toMatchObject({ refused: '', savedAs: '[Name] shares [his/her/their] ideas with care.' });
  expect(readOwn(madeDesk(), { ...draft, text: 'Noor has ADHD.' }).refused).toMatch(/ADHD/);
});
