/**
 * Demo Mode's sample recording (shared/seed-recordings.js): Priya's two-part recording on
 * Plate Tectonics Presentation, Liam's pasted link, two comments at a moment, and the piece
 * taking a recording. Nothing else about the sample class changes.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { runInThisContext } from 'vm';
import { newBankIndex } from './helpers/bc-bank-fixture.js';

const CID = 'sci8';
const PIECE = 'sci8a5';
let wasDemo;

beforeAll(() => {
  wasDemo = window.isDemoMode;
  runInThisContext(readFileSync('shared/seed-data.js', 'utf-8'), { filename: 'shared/seed-data.js' });
  runInThisContext(readFileSync('shared/seed-recordings.js', 'utf-8'), { filename: 'shared/seed-recordings.js' });
});
afterAll(() => {
  window.isDemoMode = wasDemo;
  CURRICULUM_INDEX = null;
  localStorage.clear();
  clearProfCache();
});
beforeEach(() => {
  window.isDemoMode = () => true;
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
});

describe('the sample recording', () => {
  it('has Priya’s two parts, with their sample files and the length of each', () => {
    const rec = RecordingData.of(CID, PIECE, 'st9');
    expect(rec.status).toBe('sent');
    expect(rec.parts.map(p => p.sample)).toEqual([1, 2]);
    expect(RecordingModel.total(rec.parts)).toBe(11753 + 10475);
    expect(rec.members.map(m => m.id)).toEqual(['st9']);
  });
  it('has Liam’s link and nothing else', () => {
    const rec = RecordingData.of(CID, PIECE, 'st4');
    expect(rec.link.url).toMatch(/^https:\/\//);
    expect(rec.parts).toEqual([]);
    expect(RecordingData.of(CID, PIECE, 'st1')).toBeNull();
  });
  it('has two comments at a moment, and the piece takes a recording', () => {
    const list = RecordingData.comments(CID, PIECE, 'st9');
    expect(list.map(c => c.at)).toEqual([6000, 15000]);
    expect(RecordingData.settings(CID, PIECE)).toMatchObject({ takesRecording: true, takesLink: true, minutes: 2 });
    expect(RecordingData.settings(CID, 'sci8a1').takesRecording).toBe(false);
  });
  it('gives a class seeded before this existed the same, once', () => {
    localStorage.removeItem('gb-student-recordings-' + CID);
    const stored = JSON.parse(localStorage.getItem('gb-student-work-' + CID));
    stored.assessments = stored.assessments.filter(a => a.id !== PIECE);
    localStorage.setItem('gb-student-work-' + CID, JSON.stringify(stored));
    expect(seedDemoRecordings(CID)).toBe(true);
    expect(RecordingData.settings(CID, PIECE).takesRecording).toBe(true);
    expect(seedDemoRecordings(CID)).toBe(false);
  });
});
