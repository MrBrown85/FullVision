import { expect, it } from 'vitest';
import { toAssessmentId, toClassId, toMomentId, toPartId, toRowId, toStudentId } from '../../../data-api/ids.ts';
import type { Moment, Recording } from '../../../data-api/recordings.ts';
import {
  addedPlayed,
  levelHeard,
  listeningShown,
  listenOpened,
  momentLeft,
  momentMade,
  momentsSaved,
  momentTyped,
} from '../model/listenSession.ts';

const cell = { classId: toClassId('class'), assessmentId: toAssessmentId('work'), studentId: toStudentId('ana') };
const part = (id: string) => ({ id: toPartId(id), name: '', length: 60_000, speakers: [], loudness: [] });
const recording: Recording = {
  owner: cell.studentId,
  parts: [part('one'), part('two')],
  people: [],
  link: null,
  length: '2:00',
  day: '',
  first: null,
};
const [ROW, MINE, NONE] = [toRowId('row'), toMomentId('mine'), toMomentId('none')];

it('saves the comments worth keeping, and again when they were refused (J26, J27, J30)', async () => {
  const saved: (readonly Moment[])[] = [];
  let isTaken = false;
  const door = {
    keepSeenParts: () => undefined,
    readRecording: () => recording,
    readSeenParts: () => [toPartId('one')],
    readStopped: () => 30_000,
    saveMoments: (_cell: unknown, _owner: unknown, moments: readonly Moment[]) => {
      saved.push(moments);
      return Promise.resolve(isTaken);
    },
  };
  expect(listenOpened(cell, false, door)).toMatchObject({ resumed: 30_000, added: { id: 'two' }, moments: [] });
  addedPlayed(door);
  momentMade({ id: MINE, at: 5000.4, rowId: null, text: '' });
  momentTyped(MINE, 'Louder here.');
  momentMade({ id: NONE, at: 9000, rowId: null, text: '' });
  levelHeard(ROW, 7000, toMomentId('new'));
  await momentsSaved(door);
  expect(saved).toEqual([
    [
      { id: MINE, at: 5000, rowId: null, text: 'Louder here.' },
      { id: 'mk-row', at: 7000, rowId: ROW, text: '' },
    ],
  ]);
  isTaken = true;
  momentLeft(NONE);
  await momentsSaved(door);
  await momentsSaved(door);
  expect(saved.length).toBe(2);
  // The same one stays open.
  expect(listenOpened(cell, false, door)?.moments.length).toBe(2);
  expect(listeningShown()).toMatchObject({ added: null, lastRow: ROW, rowTimes: [{ rowId: ROW, time: '0:07' }] });
});
