/**
 * How far a sent recording ran past the piece's Maximum Length, for the teacher (shared/recording-over.js):
 * "6:40 (1:40 over)". A recording is never stopped at the limit on the student's page (Colin, Dec 2: "Yes, warn
 * only"). Plain words only; nothing about grading reads it.
 */
import { afterEach, describe, expect, it } from 'vitest';

const O = () => window.RecordingOver;
const part = (by, ms) => ({ id: by + ms, name: '', by, speakers: [by], ms, keep: [[0, ms]], peaks: [] });
const one = { members: [{ id: 'a', name: 'Amara' }], parts: [part('a', 250000), part('a', 150000)] };
const pair = {
  members: [
    { id: 'a', name: 'Amara' },
    { id: 'b', name: 'Tyler' },
  ],
  parts: [part('a', 250000), part('b', 150000)],
};
const piece = (minutes, per) => {
  globalThis.getAssessmentStudentWork = () => ({
    takes_recording: true,
    students_send: 'photos',
    recording_minutes: minutes,
    recording_minutes_per: per,
  });
};

afterEach(() => {
  globalThis.getAssessmentStudentWork = () => ({});
});

describe('RecordingOver.words', () => {
  it('past the limit: the length and how far over', () => {
    expect(O().words(400000, 300000)).toBe('6:40 (1:40 over)');
    expect(O().words(3725000, 60000)).toBe('1:02:05 (1:01:05 over)');
  });
  it('at or under the limit, or with none: the length alone', () => {
    expect(O().words(300000, 300000)).toBe('5:00');
    // 5:00.9 reads 5:00, so it is not over.
    expect(O().words(300900, 300000)).toBe('5:00');
    expect(O().words(301000, 300000)).toBe('5:01 (0:01 over)');
    expect(O().words(200000, 300000)).toBe('3:20');
    expect(O().words(400000, null)).toBe('6:40');
  });
});

describe('RecordingOver.limit and length', () => {
  it('no Maximum Length: nothing changes', () => {
    piece(null, 'all');
    expect(O().limit('c', 'a', one)).toBe(null);
    expect(O().length('c', 'a', one)).toBe('6:40');
  });
  it('In All holds the whole recording to the limit', () => {
    piece(5, 'all');
    expect(O().length('c', 'a', one)).toBe('6:40 (1:40 over)');
    expect(O().length('c', 'a', pair)).toBe('6:40 (1:40 over)');
  });
  it('Each Student: one student’s recording is held to it; a pair’s whole recording is not', () => {
    piece(5, 'each');
    expect(O().length('c', 'a', one)).toBe('6:40 (1:40 over)');
    expect(O().limit('c', 'a', pair)).toBe(null);
    expect(O().length('c', 'a', pair)).toBe('6:40');
  });
});
