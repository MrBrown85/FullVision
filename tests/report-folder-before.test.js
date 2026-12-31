/**
 * A grade: a folder's row on a report says what its level was at the report before, beside what it is now. Both are the
 * plain average of its competencies, in a class of two courses that count equally too (Colin, 2026-12-29,
 * docs/decisions/2026-12-29-folder-average-and-student-page-levels.md). As the live app reads it (data-api/).
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { openFor } from '../data-api/parts.ts';
import { readReportCard } from '../data-api/reportCard.ts';
import { CID, dice, oddClass, TODAY } from './helpers/odd-graded-class.js';
import { heldOf, openClass } from './helpers/student-beside-teacher.js';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00-08:00`));
});
afterEach(() => vi.useRealTimers());

/** One folder: `one` and `two` are of one course, `three` of another. All of it was marked in the first term. */
const LEVELS = { one: 1, two: 2, three: 4 };

/* Worked by hand. (1 + 2 + 4) ÷ 3 is 2.33, Developing, at Report 1 and now. The courses averaged first would be
   (1.5 + 4) ÷ 2, 2.75, Proficient: a fall that never happened. */
it.each([
  ['count equally', true],
  ['do not', false],
])(
  'a folder nobody has marked since Report 1 reads the same on Report 2, where courses %s',
  async (_, coursesEqual) => {
    const { settings } = oddClass(dice(1));
    const ids = Object.keys(LEVELS);
    const given = ids.map(competency => ({ part: 'level', competency, put: { level: LEVELS[competency], sign: 0 } }));
    const held = heldOf(CID, ['s1'], {
      settings: {
        ...{
          ...settings,
          style: 'proficiency',
          method: 'average',
          recentLimit: null,
          foldersAsOne: true,
          coursesEqual,
        },
        ...{ categories: [], folders: [{ id: 'f1', isOne: true }] },
        competencies: ids.map(id => ({ id, folder: 'f1', course: id === 'three' ? 'c2' : 'c1' })),
      },
      pieces: [
        {
          ...{ id: 'essay', scoring: 'levels', competencies: ids, outOf: null, made: 1, date: '2026-10-01' },
          ...{ isDraft: false, dropped: 0, factor: 1, category: null, rubric: null },
        },
      ],
      marks: {
        's1/essay': {
          parts: Object.fromEntries(given.map(each => [`level/${each.competency}`, each])),
          returned: { given },
        },
      },
      ...{ scale: undefined, set: {} },
    });
    openFor({ ...(await openClass(CID, held)), classes: { read: () => [], refresh: async () => {} } });
    noteChoice();
    const { card } = readReportCard(CID, 's1', 2);
    const [{ before, now, change }] = card.folders;
    expect([card.beforeTitle, before, now, change]).toEqual(['Report 1', 'Developing', 'Developing', 'Same']);
  },
);
