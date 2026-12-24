import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import { readRecordingShown, toListenTo } from '../model/recording.ts';
import { openMade } from './made.ts';

const talk = toAssessmentId('talk');
const those = ['s1', 's2', 's3', 's4'].map(toStudentId);
let classId: ClassId;
beforeAll(async () => {
  const part = (by: string) => ({ id: `${by}-1`, by, name: '', speakers: [by], ms: 60_000, peaks: [40, 80] });
  const sent = (sid: string) => ({
    aid: 'talk',
    sid,
    rec: { status: 'sent', parts: [part(sid)], members: [{ id: sid, name: sid }] },
  });
  const settings = { id: 'talk', students_send: 'photos_files', takes_recording: true, group_work: 'group' };
  classId = await openMade(undefined, {
    takesWork: true,
    stored: {
      'student-work-made': { course: { send_work: true }, assessments: [settings], submissions: [] },
      'student-recordings-made': { v: 1, items: [sent('s1'), sent('s3')] },
    },
  });
});

// teacher/assign-audio-model.ts, queue: "a pair or group's recording is listed once".
it('Listen to All plays a pair’s recording once, and nobody’s who sent none (D30)', () => {
  expect(toListenTo(classId, talk, those)).toEqual(['s1', 's3']);
  expect(readRecordingShown(classId, toStudentId('s2'), talk)).toMatchObject({ owner: 's1', length: 60_000 });
  expect(readRecordingShown(classId, toStudentId('s4'), talk)).toBeNull();
});
