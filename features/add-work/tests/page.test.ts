// What the whole page says: each student's row, the files that wait, and the three ways of having nobody to show.
import { beforeEach, expect, it, vi } from 'vitest';
import type { Receiver } from '../../../data-api/addWork.ts';
import { readReceivers, readWorkInState } from '../../../data-api/addWork.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readClass, readClassState } from '../../../data-api/classes.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { BeingRead } from '../model/page.ts';
import { readAddWork } from '../model/page.ts';
import type { Pile } from '../model/pile.ts';
import { fileKept, fileRead, fileReadFor, NO_FILES } from '../model/pile.ts';
import { NOT_RUN } from '../model/run.ts';
import { ash, certain, EVERYONE, file, maple, match, PLACES, receiver, river, work } from './made.ts';

vi.mock('../../../data-api/addWork.ts', async () => {
  const readReceivers = vi.fn<(classId: ClassId, assessmentId: AssessmentId) => readonly Receiver[] | null>();
  return {
    MOST_PAGES: 30,
    readReceivers,
    readWorkInState: vi.fn(),
    readWorkIn: (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId) =>
      readReceivers(classId, assessmentId)?.find(each => each.studentId === studentId)?.work ?? null,
  };
});
vi.mock('../../../data-api/sendWork.ts', () => ({ readUpload: vi.fn() }));
vi.mock('../../../data-api/sameAssessment.ts', () => ({ readSameWork: () => [], readTakers: () => [] }));
vi.mock('../../../data-api/assessments.ts', () => ({ readAssessment: vi.fn() }));
vi.mock('../../../data-api/classes.ts', () => ({ readClass: vi.fn(), readClassState: vi.fn() }));
vi.mock('../../../data-api/students.ts', () => ({ readStudents: vi.fn() }));

const STILL: BeingRead = { done: 0, all: 0, studentIds: [], isLooking: false, className: '' };
const page = (pile: Pile = NO_FILES, reading: BeingRead = STILL) =>
  readAddWork(PLACES, { pile, run: NOT_RUN }, reading);

beforeEach(() => {
  vi.mocked(readReceivers).mockReturnValue(EVERYONE);
  vi.mocked(readWorkInState).mockReturnValue('here');
  vi.mocked(readClassState).mockReturnValue('here');
  vi.mocked(readStudents).mockReturnValue([]);
  // Only the name and title are read.
  vi.mocked(readClass, { partial: true }).mockReturnValue({ name: 'Science 8' });
  vi.mocked(readAssessment, { partial: true }).mockReturnValue({ title: 'Cell Lab' });
});

it('names the assessment, the class and how many students (A8)', () => {
  expect(page().about).toBe('Cell Lab · Science 8 · 3 Students');
});

it('says what each student has in (B6)', () => {
  const had = work({ photos: 0 });
  const works = [
    { ...had, photos: 2 },
    { ...had, photos: 1, links: 3, day: '' },
    { ...had, links: 1 },
    had,
    { ...had, isOnPaper: true },
    null,
  ];
  vi.mocked(readReceivers).mockReturnValue(works.map(own => receiver(maple, 'Maple Stone', { work: own })));
  expect(page().rows.map(({ own }) => own.alreadyIn)).toEqual([
    '2 Photos, Oct 30',
    '1 Photo',
    '1 Link, Oct 30',
    'Handed in, Oct 30',
    'Handed in on paper',
    'Nothing in',
  ]);
});

it('never says that nothing is in until the server has said what is', () => {
  for (const state of ['coming', 'failed'] as const) {
    vi.mocked(readWorkInState).mockReturnValue(state);
    const { rows, counts, isWorkMissing } = page();
    expect(rows.map(({ own }) => own.alreadyIn)).toEqual(['', '', '']);
    expect([counts, isWorkMissing]).toEqual(['', state === 'failed']);
  }
});

it('says there are no students only once the class is here, or offline with its saved copy', () => {
  vi.mocked(readReceivers).mockReturnValue([]);
  const title = (state: ClassState) => {
    vi.mocked(readClassState).mockReturnValue(state);
    return page().nobody?.title;
  };
  expect(title('here')).toBe('No Students Yet');
  expect(title('offline')).toBe('No Students Yet');
  expect(title('coming')).toBe('Loading this class…');
  expect(title('unchecked')).toBe('Checking for updates…');
  expect(title('failed')).toBe('This Class Didn’t Load');
  expect(page().nobody?.canTryAgain).toBe(true);
});

it('says work can’t be added to an assessment that takes none', () => {
  vi.mocked(readReceivers).mockReturnValue(null);
  vi.mocked(readStudents, { partial: true, deep: true }).mockReturnValue([{ id: maple }]);
  expect(page().nobody?.title).toBe('Work Can’t Be Added Here');
  vi.mocked(readClass).mockReturnValue(null);
  expect(page().nobody?.title).toBe('Work Can’t Be Added Here');
});

it('offers a button for each student who fits, or asks about one, and never offers one with no room again (G5 G7)', () => {
  let pile = fileRead(NO_FILES, file('a'), match({ kind: 'many', studentIds: [ash, maple], word: 'Stone', count: 2 }));
  pile = fileRead(pile, file('b'), match({ kind: 'close', studentIds: [maple], doubt: 'spelling', count: 1 }));
  pile = fileReadFor(pile, file('big', { pages: 30 }), river);
  pile = fileRead(pile, file('c'), certain(river));
  pile = fileRead(pile, file('d', { pages: 0, refusal: 'Save it as a PDF first.' }), certain(ash));
  const { waiting, waitingCount } = page(pile);
  expect(waiting.map(({ why, ask, offers }) => [why, ask, ...offers.map(offer => offer.words)])).toEqual([
    ['Two students are named Stone.', '', 'Ash Stone', 'Maple Stone'],
    ['The spelling is close, not the same.', 'Is this Maple?', 'Yes, Maple'],
    ['Choose where it goes.', ''],
    ['Save it as a PDF first.', ''],
  ]);
  expect(waiting.map(({ isRefused }) => isRefused)).toEqual([false, false, false, true]);
  expect(waitingCount).toBe('3 Files');
});

it('counts who is ready, what waits, and who stays Not In (B8 C2 F17)', () => {
  const pile = fileRead(fileReadFor(NO_FILES, file('a', { pages: 2 }), maple), file('b'), match());
  expect(page(pile).counts).toBe('1 ready to add · 1 file waiting · 2 students with nothing to add stay Not In');
  expect(page(pile).waitingHint).toBe('Drag each onto a student, or choose one.');
  expect(page().waitingHint).toBe('Files that don’t match a student wait here.');
  expect(page(pile).rows[2]).toMatchObject({ own: { files: [{ pages: '2 Pages' }] }, choose: 'Add More…' });
  vi.mocked(readReceivers).mockReturnValue(EVERYONE.slice(1));
  expect(page(pile).counts).toMatch(/· 1 student with nothing to add stays Not In$/);
});

it('says how far the reading is, and which student’s own files are being read (C6 F9)', () => {
  expect(page(NO_FILES, { ...STILL, done: 2, all: 28 }).reading).toBe('Reading 3 of 28…');
  const { reading, rows } = page(NO_FILES, { ...STILL, studentIds: [ash] });
  expect([reading, ...rows.map(({ isReading }) => isReading)]).toEqual(['', false, true, false]);
});

it('says what leaving the page would lose: files placed or waiting, then those set to paper', () => {
  expect(page().loses).toBe('');
  const pile = fileRead(fileReadFor(NO_FILES, file('a'), maple), file('b'), match());
  expect(page(pile).loses).toBe('2 files are waiting.');
  expect(page({ ...NO_FILES, onPaper: [ash] }).loses).not.toBe('');
});

it('gives back the files of a student who has left the class', () => {
  const pile = fileReadFor(NO_FILES, file('a'), maple);
  vi.mocked(readReceivers).mockReturnValue(EVERYONE.slice(0, 2));
  expect(page(pile).waiting).toMatchObject([{ id: 'a', why: 'Choose where it goes.' }]);
});

it('counts files still being read with those that wait, so leaving asks about every one (T1 T3)', () => {
  const loses = (pile: Pile, reading: Partial<BeingRead> = {}) => page(pile, { ...STILL, ...reading }).loses;
  const one = fileReadFor(NO_FILES, file('a'), maple);
  expect(loses(NO_FILES)).toBe('');
  expect(loses(one)).toBe('1 file is waiting.');
  // Two of the page's own left to read, and one of a student's.
  expect(loses(one, { done: 3, all: 5, studentIds: [ash] })).toBe('4 files are waiting.');
  expect(loses(NO_FILES, { studentIds: [ash] })).toBe('1 file is waiting.');
  expect(loses(NO_FILES, { isLooking: true })).toBe('Reading Files…');
  // Work this device keeps is still here next time.
  expect(loses(fileKept(NO_FILES, file('k'), maple, 'upload'))).toBe('');
  // One that can't be used is nothing to lose.
  expect(loses(fileRead(NO_FILES, file('d', { refusal: 'Save it as a PDF first.' }), match()))).toBe('');
});

it('has nothing to press while a file or the second class is being read (R1 P4)', () => {
  const ready = fileReadFor(NO_FILES, file('a'), river);
  expect(page(ready).button).toEqual({ words: 'Add Work for 1 Student', isOff: false });
  expect(page(ready, { ...STILL, all: 28, done: 2 }).button).toEqual({ words: 'Reading 3 of 28…', isOff: true });
  expect(page(ready, { ...STILL, className: 'Block B' }).button).toEqual({ words: 'Reading Block B…', isOff: true });
});
