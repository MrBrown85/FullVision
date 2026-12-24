import { expect, it } from 'vitest';
import { toHandInId, toPageId, toStudentId } from '../../../data-api/ids.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Mark } from '../../../data-api/marks.ts';
import type { HandIn, StudentWork } from '../../../data-api/studentWork.ts';
import { readGrader } from '../model/grader.ts';
import type { GraderReads } from '../model/grader.ts';
import { nearPages } from '../model/studentWork.ts';
import { ana, ben, cy, group, madeDoor, madeMark, madePlace } from './made.ts';

const page = (id: string, shape: number | null = 0.75) => ({ id: toPageId(id), shape });
const madeHandIn = (more: Partial<HandIn> = {}): HandIn => ({
  how: 'student',
  forGroup: false,
  senderId: ben.id,
  isRevision: false,
  day: 'Oct 30',
  time: '8:41 pm',
  isAfterDue: false,
  what: '2 photos',
  pages: [page('one'), page('two', null)],
  writings: [],
  note: '',
  noteBy: null,
  hasOther: false,
  ...more,
});
const madeStudentWork = (more: Partial<StudentWork> = {}): StudentWork => ({
  load: 'ready',
  sent: null,
  daysLate: 0,
  due: '',
  isOtherIn: false,
  takesOther: false,
  isTogether: false,
  ...more,
});

const side = (more: Partial<StudentWork>, status: Mark['status'] = null, inGroup = false) =>
  readGrader(
    madePlace(),
    madeDoor({
      readStudentWork: () => madeStudentWork(more),
      readMark: () => madeMark({ status }),
      ...(inGroup && { readGradeUnits: () => [group('Group 1', ana, ben, cy)] }),
    }),
  )?.work;
const sent = (more: Partial<HandIn> = {}, status?: Mark['status'], inGroup?: boolean) =>
  side({ sent: madeHandIn(more) }, status, inGroup);
const said = (work: ReturnType<typeof side>) => work && [work.chip?.words, work.chip?.line, work.late];

it('has no side where there is no work to show, or the grading is not here either (A7)', () => {
  expect(readGrader(madePlace(), madeDoor())?.work).toBe(null);
  const apart = madeDoor({ hasRowsApart: () => true, readStudentWork: () => madeStudentWork() });
  expect(readGrader(madePlace(), apart)?.work).toBe(null);
});

it('says when it was handed in, and how (B4, B6, and the words of B9)', () => {
  expect(said(sent())).toEqual(['Handed In Oct 30', 'Handed In Oct 30, 8:41 pm · 2 photos', '']);
  expect(said(sent({ how: 'teacher' }))).toEqual([
    'Added by You Oct 30',
    'Added by you Oct 30, 8:41 pm · 2 photos',
    '',
  ]);
  expect(said(sent({ how: 'paper', pages: [] }))).toEqual(['Handed In on Paper', 'Handed In on Paper', '']);
  expect(said(sent({ isRevision: true, pages: [page('one')] }))).toEqual([
    'Revised Oct 30',
    'Revised Oct 30, 8:41 pm · 1 new page',
    '',
  ]);
});

it('names who sent a group’s, and never says the teacher did for a student who has left (B7, B9)', () => {
  const theirs = { forGroup: true, senderId: cy.id };
  const line = 'Sent by Cy C. for the group, Oct 30 · 2 photos';
  expect(said(sent(theirs, null, true))).toEqual(['Sent by Cy C. Oct 30', line, '']);
  expect(sent({ ...theirs, how: 'teacher' }, null, true)?.chip?.words).toBe('Added by You Oct 30');
  expect(sent({ ...theirs, senderId: toStudentId('gone') }, null, true)?.chip?.words).toBe('Sent Oct 30');
});

it('says Late after the due day or when it is marked Late, and never beside Revised (B8)', () => {
  expect(sent({ isAfterDue: true })?.late).toBe('Late');
  expect(sent({}, 'late')?.late).toBe('Late');
  expect(sent({ isAfterDue: true, isRevision: true }, 'late')?.late).toBe('');
  expect(side({ daysLate: 7 }, 'late')?.late).toBe('7 Days Late');
});

it('says Not In, Missing or Excused with nothing in, and how late it is or when it is due (B5, B10)', () => {
  expect(said(side({ due: 'Oct 30' }))).toEqual(['Not In', 'Not In · Due Oct 30', '']);
  expect(said(side({ due: 'Oct 30', daysLate: 1 }))).toEqual(['Not In', 'Not In · 1 day late', '1 Day Late']);
  expect(said(side({ daysLate: 7 }, 'missing'))).toEqual(['Missing', 'Missing · 7 days late', '7 Days Late']);
  expect(said(side({ daysLate: 7 }, 'excused'))).toEqual(['Excused', 'Excused', '']);
  expect(side({})?.said).toBe('Nothing handed in.');
});

it('never reads a list that has not come, or didn’t load, as Not In', () => {
  expect(side({ load: 'reading', daysLate: 7 })).toMatchObject({
    chip: null,
    late: '',
    said: 'Opening the work…',
    offersAgain: false,
  });
  expect(side({ load: 'failed', daysLate: 7 })).toMatchObject({
    chip: null,
    late: '',
    said: 'Work Didn’t Load',
    offersAgain: true,
  });
  // Work this device is still sending shows, under why the rest may not.
  expect(side({ load: 'failed', sent: madeHandIn() })).toMatchObject({
    said: 'Work Didn’t Load',
    pages: [{}, {}],
  });
});

it('never reads a recording or a link it can’t show as Not In, or as paper', () => {
  for (const other of [{ takesOther: true }, { isOtherIn: true }])
    expect(side({ ...other, daysLate: 7 })).toMatchObject({
      chip: null,
      late: '',
      said: 'Recordings and links aren’t here yet. Look for one in today’s FullVision.',
    });
  expect(sent({ pages: [], what: '' })?.said).toMatch('Some of this work isn’t here yet.');
  expect(sent({ hasOther: true })?.said).toMatch('Some of this work isn’t here yet.');
  expect(sent()?.said).toBe('');
});

it('says when another of the group has work in, where each hands in their own', () => {
  const shown = (whoSent: readonly StudentId[], forGroup = false, opened = ana.id) =>
    readGrader(
      madePlace({ studentId: opened }),
      madeDoor({
        readGradeUnits: () => [group('Group 1', ana, ben, cy)],
        readStudentWork: (_class, id) =>
          madeStudentWork({
            isTogether: forGroup,
            sent: whoSent.includes(id) ? madeHandIn({ forGroup, senderId: id, note: 'Mine.', noteBy: id }) : null,
          }),
      }),
    )?.work;
  const words = 'Others in this group have work in. See their work in today’s FullVision.';
  expect(shown([ana.id, cy.id])).toMatchObject({ said: words, note: { title: 'Ana’s Note, Sent With the Work' } });
  expect(shown([cy.id])).toMatchObject({ said: words, chip: null, late: '', pages: [] });
  // Opened on Cy, it is Cy's own, and says so: the bar names only the group.
  expect(shown([ana.id, cy.id], false, cy.id)).toMatchObject({
    chip: { words: 'Sent by Cy C. Oct 30', line: 'Sent by Cy C., Oct 30, 8:41 pm · 2 photos' },
    note: { title: 'Cy’s Note, Sent With the Work' },
  });
  // Opened on Ben, who sent none: nobody else's pages.
  expect(shown([ana.id, cy.id], false, ben.id)).toMatchObject({ said: words, chip: null, late: '', pages: [] });
  // With nothing in from anyone, it is true of the whole group.
  expect(shown([])).toMatchObject({ said: 'Nothing handed in.', chip: { words: 'Not In' } });
  expect(shown([ana.id])?.said).toBe('');
  expect(shown([ana.id, cy.id], true)?.said).toBe('');
});

it('says in the grading that work didn’t load, where it has no side', () => {
  const shown = (more: Parameters<typeof madeDoor>[0]) => readGrader(madePlace(), madeDoor(more))?.workFailed;
  expect(shown({ didWorkFail: () => true })).toBe('Work Didn’t Load');
  expect(shown({})).toBe('');
  expect(shown({ didWorkFail: () => true, readStudentWork: () => madeStudentWork({ load: 'failed' }) })).toBe('');
});

it('says nothing was handed in where the page kept room for work, once that is known', () => {
  const shown = (is: ReturnType<GraderReads['whatIsIn']>, more: Parameters<typeof madeDoor>[0] = {}) =>
    readGrader(
      madePlace({ studentId: ana.id }),
      madeDoor({
        readGradeUnits: () => [group('Group 1', ana, cy)],
        whatIsIn: ({ studentId }) => (studentId === cy.id ? is : 'nothing'),
        ...more,
      }),
    )?.noWork;
  expect(shown('nothing')).toBe('Nothing handed in.');
  expect(shown('recording')).toMatch('Recordings and links aren’t here yet.');
  expect(shown('unknown')).toBe('');
  // Work that is here speaks for itself, and so does work that can't be graded here.
  expect(shown('nothing', { readStudentWork: () => madeStudentWork() })).toBe('');
  expect(shown('nothing', { hasRowsApart: () => true })).toBe('');
});

it('knows whether theirs is in, whatever of it shows', () => {
  expect(sent()?.isIn).toBe(true);
  expect(sent({ how: 'paper', pages: [] })?.isIn).toBe(true);
  expect(side({})?.isIn).toBe(false);
  expect(side({ isOtherIn: true })?.isIn).toBe(false);
});

it('says to grade paper from the paper (F9)', () => {
  expect(sent({ how: 'paper', pages: [] })?.said).toBe('Handed in on paper. Grade it from the paper.');
});

it('gives every page at once, in order, with room kept for each (D1)', () => {
  expect(sent()?.pages).toEqual([
    { id: 'one', name: 'Page 1 of 2', shape: 0.75 },
    { id: 'two', name: 'Page 2 of 2', shape: 8.5 / 11 },
  ]);
});

it('says whose writing it is only where two of a group wrote', () => {
  const [first, second] = [
    { id: toHandInId('a'), studentId: ana.id },
    { id: toHandInId('b'), studentId: cy.id },
  ];
  expect(sent({ writings: [first] })?.writings).toEqual([{ id: 'a', by: '' }]);
  expect(sent({ writings: [first, second] })?.writings.map(({ by }) => by)).toEqual([
    'Ana Abe’s Writing',
    'Cy Cole’s Writing',
  ]);
});

it('has the note, and whose it is (D22)', () => {
  const note = { note: 'Page 2 has my answers.', noteBy: ben.id };
  expect(sent(note)?.note).toEqual({ title: 'Ben’s Note, Sent With the Work', text: note.note });
  const ofGroup = sent({ ...note, forGroup: true, noteBy: ana.id }, null, true);
  expect(ofGroup?.note?.title).toBe('Ana’s Note, Sent for the Group');
  expect(sent()?.note).toBe(null);
});

it('knows the pages of the student before and the student after, each under their own name (D19)', () => {
  const readStudentWork = (_class: unknown, id: StudentId) =>
    madeStudentWork({ sent: madeHandIn({ pages: [page(`${id}-1`)] }) });
  const near = nearPages(madePlace(), madeDoor({ readStudentWork }));
  expect(near.map(({ cell, id }) => [cell.studentId, id])).toEqual([
    ['ana', 'ana-1'],
    ['cy', 'cy-1'],
  ]);
  // Only of those Show is on, as ‹ and › are.
  const readReturnLists = () => ({ toReturn: [ben.id, cy.id], returned: [ana.id] });
  const waiting = nearPages(madePlace({ show: 'toReturn' }), madeDoor({ readStudentWork, readReturnLists }));
  expect(waiting.map(({ id }) => id)).toEqual(['cy-1']);
});

it('goes by the status of the student whose work it is, not of the one the group’s grade is read from', () => {
  const lateFor = (opened: StudentId, late: StudentId) =>
    readGrader(
      madePlace({ studentId: opened }),
      madeDoor({
        readGradeUnits: () => [group('Group 1', ana, ben)],
        readMark: ({ studentId }) => madeMark({ status: studentId === late ? 'late' : null }),
        readStudentWork: (_class, id) => madeStudentWork({ sent: madeHandIn({ senderId: id }) }),
      }),
    )?.work?.late;
  expect([lateFor(ana.id, ana.id), lateFor(ben.id, ana.id)]).toEqual(['Late', '']);
  expect([lateFor(ana.id, ben.id), lateFor(ben.id, ben.id)]).toEqual(['', 'Late']);
});

it('says another of the group has work in when all it is is a recording, though the piece takes none now', () => {
  const work = (more: Partial<StudentWork>, isOtherIn = true, status: Mark['status'] = null) =>
    readGrader(
      madePlace({ studentId: ana.id }),
      madeDoor({
        readMark: () => madeMark({ status }),
        readGradeUnits: () => [group('Group 1', ana, cy)],
        readStudentWork: (_class, id) => madeStudentWork({ ...more, isOtherIn: isOtherIn && id === cy.id }),
      }),
    )?.work;
  expect(work({})).toMatchObject({
    chip: null,
    said: 'Others in this group have work in. See their work in today’s FullVision.',
  });
  // Only that one may be, which is not that one is.
  expect(work({ takesOther: true }, false)?.said).toMatch('Recordings and links aren’t here yet.');
  // While the list is not here the line can't be said, so a status keeps its chip.
  expect(work({ load: 'failed' }, true, 'missing')).toMatchObject({
    chip: { words: 'Missing' },
    said: 'Work Didn’t Load',
  });
  expect(work({}, true, 'missing')?.chip).toBe(null);
});
