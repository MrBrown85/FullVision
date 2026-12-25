/**
 * A signed-in teacher's own transcript beside the one the students sent (docs/plans/grader-parity.md, K2). The server
 * answers with both. A page just loaded has only that answer to go by.
 */
import './setup.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readTranscripts } from '../data-api/transcripts.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import { RecordingDataLive } from '../shared/data-recordings-live.ts';

const words = (by, text) => ({ by, lang: 'en', lines: [{ at: 0, part: 'p1', text }] });
const part = { id: 'p1', by: 'e1', speakers: ['e1'], ms: 60000, path: 'c/a/e/p1', kept: true };
const sending = (transcript, teacher_transcript) => ({
  submission_id: 's1',
  assessment_id: 'a1',
  enrollment_id: 'e1',
  sent_at: '2026-12-01T10:00:00Z',
  parts: [part],
  transcript,
  teacher_transcript,
});

describe('a page just loaded, with what the server sent', () => {
  let classId;
  let count = 0;
  beforeEach(() => {
    vi.stubGlobal('_isDemoSession', () => false);
    vi.stubGlobal('_rpcObject', data => data);
  });
  /** Whose words each is, as the Grader is given them. */
  async function after(...both) {
    classId = `class-${(count += 1)}`;
    vi.stubGlobal('_callRpcWithAuthGuard', async () => ({ data: { recordings: [sending(...both)], links: [] } }));
    await RecordingDataLive.refresh(classId);
    const said = lines => lines && lines.map(({ text }) => text);
    const { students, own } = readTranscripts(classId, 'e1', 'a1');
    return { students: said(students), own: said(own) };
  }

  it('offers both, each as whose it is', async () => {
    const both = [words('students', 'What the students sent'), words('teacher', 'What the teacher made')];
    expect(await after(...both)).toEqual({ students: ['What the students sent'], own: ['What the teacher made'] });
    // Today's app is still answered with the students' alone.
    expect(RecordingData.transcript(classId, 'a1', 'e1')).toEqual(both[0]);
  });

  it('never gives one as the other, with only one there or with neither saying whose it is', async () => {
    expect(await after(words('students', 'Theirs'), null)).toEqual({ students: ['Theirs'], own: null });
    expect(await after(null, words('teacher', 'Mine'))).toEqual({ students: null, own: ['Mine'] });
    expect(RecordingData.transcript(classId, 'a1', 'e1')).toEqual(words('teacher', 'Mine'));
    expect(await after(null, words(undefined, 'Mine'))).toEqual({ students: null, own: ['Mine'] });
    expect(await after(null, null)).toEqual({ students: null, own: null });
  });
});
