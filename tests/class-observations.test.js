/**
 * What the door says of a class's notes (data-api/classObservations.ts), from the rows the data layer keeps: the class's
 * own days, which notes came from a reflection, and that notes which never loaded are not called none.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  isPrivate,
  readClassObservations,
  readMayHaveOlder,
  readOlderComing,
  readToday,
} from '../data-api/classObservations.ts';
import { noteChoice, onChange } from '../data-api/changes.ts';
import { readClassState } from '../data-api/classes.ts';
import { followed } from '../data-api/useUncovered.ts';
import { saveFollowUp } from '../data-api/followUps.ts';
import { addObservation, readObservationsOn } from '../data-api/observations.ts';
import { readNote } from '../features/observations/model/edit.ts';

const cid = 'noticed';
const late = { id: 'late', text: 'Stayed to help', dims: ['respect'], created: '2026-10-17T04:00:00.000Z' }; // 9 pm on the 16th in BC
const only = (row, more) => {
  saveQuickObs(cid, { ana: [{ ...late, ...row }] });
  saveTermRatings(cid, more ?? {});
  return readClassObservations(cid)[0];
};

beforeEach(() => {
  COURSES[cid] = { id: cid, name: 'Noticed', timezone: 'America/Vancouver' };
  saveStudents(cid, [{ id: 'ana', firstName: 'Ana', lastName: 'Ruiz' }]);
});
afterEach(() => {
  delete _loadError[cid];
  delete COURSES[cid];
});

it('puts a note of 9 pm under that day, by the class’s clock and not UTC or the device’s (E4 F2)', () => {
  expect(only()).toMatchObject({ day: '2026-10-16', time: '9:00 p.m.' });
  COURSES[cid].timezone = 'America/St_Johns';
  expect(only()).toMatchObject({ day: '2026-10-17', time: '1:30 a.m.' });
});

it('files a note written up later under the day it was observed, newest day first (D17 D19 E4)', () => {
  // Written on Friday the 16th about Tuesday the 13th; another written on Thursday.
  const about = { ...late, id: 'about-tuesday', created: '2026-10-16T19:00:00.000Z', date: '2026-10-13' };
  const thursday = { ...late, id: 'thursday', created: '2026-10-15T19:00:00.000Z', date: '2026-10-15' };
  saveQuickObs(cid, { ana: [about, thursday] });
  expect(readClassObservations(cid).map(({ id, day, time }) => [id, day, time])).toEqual([
    ['thursday', '2026-10-15', '12:00 p.m.'],
    ['about-tuesday', '2026-10-13', '12:00 p.m.'],
  ]);
  // One dated by this device's day alone is not "given another day": the class's clock still says which day.
  COURSES[cid].timezone = 'Asia/Tokyo';
  expect(only({ created: '2026-10-16T19:00:00.000Z', date: '2026-10-16' }).day).toBe('2026-10-17');
});

it('dates a new note today, at the time it is written (C8)', () => {
  saveQuickObs(cid, {});
  const plain = { type: null, context: null, tagIds: [], assessmentId: null, mapLineId: null, starterId: null };
  const before = Date.now();
  expect(addObservation(cid, { ...plain, studentId: 'ana', text: 'New' })).toBe('added');
  const [note] = readClassObservations(cid);
  expect(note.day).toBe(readToday(cid));
  expect(Date.parse(note.written)).toBeGreaterThanOrEqual(before);
});

it('keeps a note from a reflection private, whatever type it is given (F6)', () => {
  for (const sentiment of ['strength', 'growth', 'concern', 'note', null]) {
    const note = only({ sentiment, context: 'reflection' });
    expect(note).toMatchObject({ isFromReflection: true, context: null, type: sentiment });
    expect(isPrivate(note)).toBe(true);
  }
  expect(isPrivate(only({ sentiment: 'strength', context: 'discussion' }))).toBe(false);
});

it('keeps a concern a concern, and says none of its words or its follow-ups’ until Show (F5 G1 H4)', () => {
  saveQuickObs(cid, {});
  const about = { type: 'concern', context: 'discussion', tagIds: ['respect'], assessmentId: null, mapLineId: null };
  addObservation(cid, { ...about, starterId: null, studentId: 'ana', text: 'Cried at lunch' });
  const [note] = readClassObservations(cid);
  expect(note).toMatchObject({ type: 'concern', context: 'discussion', tags: [{ id: 'respect' }] });
  saveFollowUp(cid, note.id, null, { kind: 'called_home', text: 'Mum will ring' });
  noteChoice();
  const covered = readNote(cid, 'ana', note.id, []);
  expect(covered.card).toMatchObject({ isCovered: true, text: '', typeName: 'Concern' });
  expect(JSON.stringify(covered.card)).not.toMatch(/Cried|Mum/);
  const key = `ana|${note.id}`;
  expect(JSON.stringify(readNote(cid, 'ana', note.id, [key]).card)).toMatch(/Cried.*Mum/);
});

it('says so of one about a piece of work too', () => {
  only({ sentiment: 'strength', context: 'reflection', assignmentContext: { assessmentId: 'lab' } });
  expect(readObservationsOn(cid, 'lab').map(isPrivate)).toEqual([true]);
});

it('keeps the same note showing once the server has named it, or its student', () => {
  const showing = new Set(['ana|local', 'ben|other']);
  expect([...followed(showing, [{ from: 'local', to: 'server' }])]).toEqual(['ana|server', 'ben|other']);
  expect([...followed(showing, [{ from: 'ana', to: 'enrolled' }])]).toEqual(['enrolled|local', 'ben|other']);
  expect(followed(showing, [{ from: 'elsewhere', to: 'x' }])).toBe(showing);
});

it('knows the reports that quote it, for that student (F8)', () => {
  const quoting = { 'term-2': { mentionObs: ['late'] }, 'term-1': { mentionObs: ['late'] } };
  expect(only({}, { ana: quoting }).quotedIn).toEqual([1, 2]);
  expect(only({}, { ben: quoting }).quotedIn).toBeNull();
});

it('places a note with no time by its own day, and leaves out one with neither, not the page', () => {
  const [undated, lost] = [
    { ...late, id: 'undated', created: undefined, date: '2026-10-18' },
    { id: 'lost', text: '?' },
  ];
  saveQuickObs(cid, { ana: [late, lost, undated] });
  expect(readClassObservations(cid).map(({ id, day, time }) => [id, day, time])).toEqual([
    ['undated', '2026-10-18', ''],
    ['late', '2026-10-16', '9:00 p.m.'],
  ]);
});

it('reads a class whose time zone means nothing, by the day today is then too', () => {
  COURSES[cid].timezone = 'Nowhere/Land';
  expect(only()).toMatchObject({ day: '2026-10-17' });
  expect(readToday(cid)).toBe(new Date().toLocaleDateString('en-CA', { timeZone: 'UTC' })); // UTC's day, on purpose
});

it('names the work it is about when no title was saved with it (F7)', () => {
  saveAssessments(cid, [{ id: 'lab', title: 'Light Lab', tagIds: [] }]);
  const about = assessmentTitle => only({ assignmentContext: { assessmentId: 'lab', assessmentTitle } }).work;
  expect([about(''), about('Old Name'), only({}).work]).toEqual(['Light Lab', 'Old Name', null]);
});

it('knows older ones are on their way, and hears when they are in (E1)', async () => {
  saveQuickObs(cid, { ana: [late] });
  let arrive;
  _olderObservationsLoading[cid] = new Promise(resolve => (arrive = resolve)).then(() => {
    delete _olderObservationsLoading[cid];
  });
  expect([readMayHaveOlder(cid), readOlderComing(cid)]).toEqual([true, true]);
  await Promise.resolve(); // that change is told
  const heard = new Promise(resolve => onChange(resolve));
  arrive();
  await heard;
  expect([readMayHaveOlder(cid), readOlderComing(cid)]).toEqual([false, false]);
});

it('says a class whose load failed has not loaded (E6)', () => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true }); // offline, its copy stands
  expect(readClassState(cid)).toBe('here');
  _loadError[cid] = { at: 0, message: 'offline' };
  expect(readClassState(cid)).toBe('failed');
});
