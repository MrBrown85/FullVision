/**
 * A signed-in teacher's comments on a recording that is then sent again (docs/plans/grader-parity.md, J37). The server
 * keeps each sending's comments with it, so the new one comes with none.
 */
import './setup.js';
import { beforeEach, expect, it, vi } from 'vitest';
import { readRecording } from '../data-api/recordings.ts';
import { readOpened } from '../features/grader/model/earlier.ts';
import { listenOpened, momentsSaved, recordingGraded } from '../features/grader/model/listenSession.ts';
import { makeComments } from '../features/grader/web/audio/comments.ts';
import { makeStore } from '../features/grader/web/audio/store.ts';
import { COURSES } from '../shared/data.ts';
import * as SubmissionVersions from '../shared/data-revisions.ts';
import { RecordingDataLive } from '../shared/data-recordings-live.ts';

const part = (id, at) => ({ id, by: 'e1', speakers: ['e1'], ms: 60_000, path: `c/a/e/${id}`, kept: true, at });
const [OLD, NEW] = ['2026-12-01T10:00:00Z', '2026-12-05T10:00:00Z'];
const COMMENTS = [
  { id: 'c1', at: 5000, crit: null, text: 'Slow down.' },
  { id: 'c2', at: 70_000, crit: null, text: 'Name the source.' },
];
let sent;
let server;

/** The second part was done again. */
beforeEach(() => {
  const first = { submission_id: 's1', sent_at: OLD, parts: [part('p1', OLD), part('p2', OLD)] };
  const piece = { assessment_id: 'a1', enrollment_id: 'e1' };
  server = [
    { ...first, ...piece, version: 1, comments: COMMENTS, comments_rev: 3 },
    {
      ...piece,
      submission_id: 's2',
      sent_at: NEW,
      version: 2,
      parts: [part('p1', OLD), part('p3', NEW)],
      first,
      comments: [],
      comments_rev: 0,
    },
  ];
  sent = [];
  localStorage.clear();
  vi.stubGlobal('reportError', error => {
    throw error;
  });
  vi.stubGlobal('_isDemoSession', () => false);
  vi.stubGlobal('_rpcObject', data => data);
  vi.stubGlobal('_callRpcWithAuthGuard', async () => ({ data: { recordings: structuredClone(server), links: [] } }));
  vi.stubGlobal('_writeRpc', async (name, params) => {
    sent.push([name, params.p_submission_id, params.p_comments]);
    const row = server.find(each => each.submission_id === params.p_submission_id);
    Object.assign(row, { comments: params.p_comments, comments_rev: row.comments_rev + 1 });
    return { data: null };
  });
  const versions = server.map(each => ({ id: each.submission_id, sent_at: each.sent_at }));
  vi.spyOn(SubmissionVersions, 'getSubmissionVersions').mockReturnValue(versions);
});

let count = 0;
/** The page as it opens on it, on a device that has never opened it. */
async function open(isFirst = false) {
  const cell = { classId: `class-${(count += 1)}`, studentId: 'e1', assessmentId: 'a1' };
  COURSES[cell.classId] = {};
  localStorage.clear();
  await RecordingDataLive.refresh(cell.classId);
  return look(cell, isFirst);
}

function look(cell, isFirst = false) {
  const recording = readRecording(cell.classId, 'e1', 'a1');
  const { moments, isMoved, savesNow } = readOpened(cell, recording, isFirst);
  const store = makeStore({ moments });
  const comments = makeComments({ cell, recording, isFirst, card: null }, store, () => 0, isMoved);
  expect(savesNow).toBe(false);
  return { moments: moments.map(({ id, at }) => [id, at]), isMoved, comments, cell };
}

it('moves them to where they fall in the new one, once, and keeps them there', async () => {
  const { moments, isMoved, comments, cell } = await open();
  expect([moments, isMoved]).toEqual([
    [
      ['c1', 5000],
      ['c2', 60_000],
    ],
    true,
  ]);
  // Not by looking: the student can take the new one back until it has a comment.
  comments.save();
  expect(look(cell)).toMatchObject({ moments, isMoved: true });
  expect(sent).toEqual([]);
  comments.graded();
  comments.save();
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0].slice(0, 2)).toEqual(['save_recording_comments', 's2']);
  expect(server[0].comments).toEqual(COMMENTS);

  // Deleted, then opened again before the page has asked the server for more.
  for (const { id } of COMMENTS) comments.remove(id);
  comments.save();
  await vi.waitFor(() => expect(sent.at(-1)[2]).toEqual([]));
  expect(look(cell)).toMatchObject({ moments: [], isMoved: false });

  // On another device they don't come back either, and nothing is saved by looking.
  expect(server[1].comments).toEqual([]);
  expect(await open()).toMatchObject({ moments: [], isMoved: false });
});

it('shows the first sending’s as they were made, to read only', async () => {
  const { moments, isMoved, comments } = await open(true);
  expect([moments, isMoved]).toEqual([
    [
      ['c1', 5000],
      ['c2', 70_000],
    ],
    false,
  ]);
  comments.write('c1', 'Changed.');
  comments.save();
  expect(sent).toEqual([]);
});

it('sends no 301st when a level is picked as it plays: the database refuses a list that long, and every change in it', async () => {
  const { cell } = await open();
  const recording = readRecording(cell.classId, 'e1', 'a1');
  const moments = Array.from({ length: 300 }, (_, i) => ({ id: `c${i}`, at: i, rowId: null, text: 'One' }));
  const store = makeStore({ moments, isPlaying: true });
  const comments = makeComments({ cell, recording, isFirst: false, card: null }, store, () => 9000, false);
  comments.mark('ideas');
  comments.write('c0', 'Changed.');
  comments.save();
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0][2]).toHaveLength(300);
  expect(sent[0][2][0].text).toBe('Changed.');
});

it('on the Mac too, opening it saves nothing, and a level picked saves them where they fall now, once', async () => {
  // One nothing was saved for yet: the page remembers those it has saved.
  server[1].submission_id = 's9';
  const { cell } = await open();
  expect(listenOpened(cell, false).moments).toHaveLength(2);
  await momentsSaved();
  expect(server[1].comments).toEqual([]);
  recordingGraded();
  await momentsSaved();
  await vi.waitFor(() => expect(server[1].comments).toHaveLength(2));
  expect(server[1].comments.map(({ id, at }) => [id, at])).toEqual([
    ['c1', 5000],
    ['c2', 60_000],
  ]);
  // The first sending's are left as they were, and a second level sends nothing.
  expect(server[0].comments).toEqual(COMMENTS);
  const saves = sent.length;
  recordingGraded();
  await momentsSaved();
  expect(sent).toHaveLength(saves);
});
