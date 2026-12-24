import { beforeEach, expect, it, vi } from 'vitest';
import { may } from '../../../data-api/access.ts';
import { noteChoice } from '../../../data-api/changes.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readClass, readClassState } from '../../../data-api/classes.ts';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import { openClassId } from '../../../data-api/open.ts';
import { readLastTab, readStudentFigures } from '../../../data-api/studentPage.ts';
import { readStudents } from '../../../data-api/students.ts';
import { readStudentPage } from '../model/page.ts';
import { FIGURES, studentCalled } from './made.ts';

vi.mock(import('../../../data-api/access.ts'), () => ({ may: vi.fn(), accessTo: vi.fn() }));
vi.mock(import('../../../data-api/classes.ts'), async load => ({
  ...(await load()),
  readClass: vi.fn(),
  readClassState: vi.fn(),
}));
vi.mock(import('../../../data-api/open.ts'), async load => ({ ...(await load()), openClassId: vi.fn() }));
vi.mock(import('../../../data-api/students.ts'), async load => ({ ...(await load()), readStudents: vi.fn() }));
vi.mock(import('../../../data-api/studentPage.ts'), async load => ({
  ...(await load()),
  readLastTab: vi.fn(),
  readStudentFigures: vi.fn(),
}));

const CLASS = toClassId('eng');
const LINK = { tab: '', observation: '', hadWork: false };
const [ana, ben, cy] = [studentCalled('ana'), studentCalled('ben'), studentCalled('cy')];
const page = (id = 'ben', link = LINK) => readStudentPage(CLASS, toStudentId(id), link);

beforeEach(() => {
  vi.mocked(may).mockReturnValue(true);
  vi.mocked(readClass).mockReturnValue(null);
  vi.mocked(readClassState).mockReturnValue('here');
  vi.mocked(openClassId).mockReturnValue(CLASS);
  vi.mocked(readStudents).mockReturnValue([ana, ben, cy]);
  vi.mocked(readStudentFigures).mockReturnValue(FIGURES);
  vi.mocked(readLastTab).mockReturnValue('');
  noteChoice(); // what the last test read is not kept
});

it('gives the student, their tabs and those either side, from one moment (B2)', () => {
  expect(page()).toMatchObject({
    classId: CLASS,
    state: 'found',
    shown: { student: ben, figures: FIGURES, tab: 'overview', before: ana, after: cy },
  });
  expect(page('ana').shown).toMatchObject({ before: null, after: ben });
  expect(page('cy').shown).toMatchObject({ before: ben, after: null });
  expect(page().shown?.tabs.map(({ id }) => id)).not.toContain('work');
});

it('says a student isn’t there only once the class is known to be whole (A5)', () => {
  const said = (state: ClassState) => {
    vi.mocked(readClassState).mockReturnValue(state);
    return page('nobody').state;
  };
  expect((['here', 'offline', 'failed', 'coming', 'unchecked'] as const).map(said)).toEqual([
    'notFound',
    'notFound',
    'failed',
    'coming',
    'coming',
  ]);
  expect(page('ben').state).toBe('found'); // what there is shows in every one
});

it('reads no student of a class that is not theirs, archived or not open (A1)', () => {
  vi.mocked(openClassId).mockReturnValue(toClassId('math'));
  expect(page()).toEqual({
    classId: CLASS,
    state: 'closed',
    notice: null,
    today: '/student?course=eng&id=ben',
    shown: null,
  });
  vi.mocked(may).mockReturnValue(false);
  expect(page().state).toBe('notFound');
  expect(readStudents).not.toHaveBeenCalledWith(CLASS, 'lastName');
});

it('opens on the tab kept last, at once, and is the same page while nothing changes (A2)', () => {
  expect(page()).toBe(page('ben', { ...LINK }));
  vi.mocked(readLastTab).mockReturnValue('grades');
  expect(page().shown?.tab).toBe('grades');
});

it('says above the student when the class didn’t load or isn’t checked, and gives no grade that says none (A5)', () => {
  const none = { text: '—', word: 'No Evidence', level: 0 };
  vi.mocked(readStudentFigures).mockReturnValue({ ...FIGURES, level: none, letter: { text: '—', percent: '—' } });
  const said = (state: ClassState) => {
    vi.mocked(readClassState).mockReturnValue(state);
    const { notice, shown } = page();
    return [notice, shown?.figures.level?.word, shown?.figures.letter?.percent];
  };
  expect(said('failed')).toEqual(['failed', undefined, undefined]);
  expect(said('unchecked')).toEqual(['unchecked', undefined, undefined]);
  expect(said('coming')).toEqual([null, undefined, undefined]);
  for (const state of ['here', 'offline'] as const) expect(said(state)).toEqual([null, 'No Evidence', '—']);
  expect(page().shown?.tabs[0]?.figure).toBe('0 Missing');
  vi.mocked(readStudentFigures).mockReturnValue(FIGURES);
  noteChoice();
  vi.mocked(readClassState).mockReturnValue('failed');
  expect(page().shown?.figures.level?.text).toBe('3.0'); // what this device has still shows
});
