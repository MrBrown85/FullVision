import { expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import { toAssessmentId, toClassId, toPageId, toStudentId } from '../../../data-api/ids.ts';
import type { WallRow } from '../../../data-api/workWall.ts';
import { readWallRows, readWallViews } from '../../../data-api/workWall.ts';
import { firstSort, readWall } from '../model/wall.ts';

vi.mock(import('../../../data-api/workWall.ts'), async load => ({
  ...(await load()),
  readWallRows: vi.fn(),
  readWallViews: vi.fn(),
}));

const row = (name: string, more: Partial<WallRow> = {}): WallRow => ({
  studentId: toStudentId(name),
  state: null,
  isDraft: false,
  handedIn: null,
  together: '',
  mark: '',
  level: 0,
  worth: 0,
  ...more,
});
const sent = { pages: [{ id: toPageId('p1'), hasThumb: true }], writing: [], links: [], isOnPaper: false };
const at = [toClassId('sci'), toAssessmentId('lab')] as const;

it('orders the students for the Grader, a group waiting being one piece of work, under each level', () => {
  vi.mocked(readWallViews).mockReturnValue({ kind: 'criterion', views: [] });
  vi.mocked(readWallRows).mockReturnValue([
    row('ana', { mark: '2', level: 2, worth: 2 }),
    row('ben', { state: 'notIn' }),
    row('cam', { state: 'toGrade', together: 'cam' }),
    row('dee', { state: 'toGrade', together: 'cam', handedIn: sent }),
    row('eli', { mark: '3+', level: 3, worth: 3.33 }),
    row('fay', { mark: '3', level: 3, worth: 3, isDraft: true }),
    row('gus', { mark: 'M' }),
  ]);
  noteChoice();
  expect(firstSort(...at)).toBe('toGrade');
  const waiting = readWall(...at, 'toGrade', 'all', '');
  expect(waiting.order).toEqual(['cam', 'dee', 'ana', 'eli', 'fay', 'gus', 'ben']);
  expect(waiting.chips.map(({ name, count }) => `${name} ${count}`)).toEqual([
    'All 7',
    'Extending 0',
    'Proficient 2',
    'Developing 1',
    'Emerging 0',
    'To Grade 1',
    'Not In 1',
  ]);
  expect(readWall(...at, 'name', 'toGrade', '').order).toEqual(['dee']);
  const byLevel = readWall(...at, 'level', 'all', '');
  expect(byLevel.groups.map(({ name, count }) => `${name}: ${count}`)).toEqual([
    'Proficient: 2 students',
    'Developing: 1 student',
    'No Level Yet: 3 students',
    'Not In: 1 student',
  ]);
  expect(byLevel.order.slice(0, 3)).toEqual(['eli', 'fay', 'ana']);
  expect(readWall(...at, 'name', 'level3', '').groups.map(({ name }) => name)).toEqual(['Proficient']);
});
