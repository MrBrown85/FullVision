import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { changeNote } from '../model/changeNote.ts';

beforeAll(loadCommentEngine);
const change = (kind: 'marks' | 'class' | 'name', line = '') => ({ kind, before: 'a', after: 'b', id: '', line });

it('says what changed and since when, and that approved text is left alone (M9)', () => {
  const marked = { changes: [change('marks')], pieces: ['Lab 3'], hasMoved: true, gradeHolds: true };
  expect(changeNote(marked, 'Dec 9')).toBe(
    '“Lab 3” was marked after Dec 9, so one sentence no longer matches the gradebook. Approved text is never changed for you.',
  );
  const others = { ...marked, changes: [change('class', 'closing'), change('name')], pieces: [] };
  expect(changeNote(others, 'Dec 9')).toBe(
    'The closing sentence changed after Dec 9, so one sentence no longer matches your class settings. The name changed after Dec 9, so one sentence no longer matches it. Approved text is never changed for you.',
  );
});
