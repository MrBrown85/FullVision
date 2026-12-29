import { expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import { readVoice } from '../../../data-api/studentVoice.ts';
import { readProfile } from '../model/profile.ts';

vi.mock(import('../../../data-api/studentVoice.ts'), async load => ({ ...(await load()), readVoice: vi.fn() }));

it('keeps the student’s private note back until Show, and out of their other answers (V2 V3)', () => {
  const about = { at: '2026-10-04', sayName: 'HAR-jote', note: 'Please call on me less', answers: [], goal: '' };
  vi.mocked(readVoice).mockReturnValue({ isAboutOn: true, about, checkIn: null, reflections: [], sent: [] });
  noteChoice();
  const read = (uncovered: 'uncovered' | '') => readProfile(toClassId('eng'), toStudentId('ana'), 'here', uncovered);
  expect(read('').note).toEqual({ has: true, isCovered: true, text: '' });
  expect(JSON.stringify(read(''))).not.toContain('call on me');
  expect(read('uncovered').note.text).toBe('Please call on me less');
  expect(read('').who.sayName.filter(({ isLoud }) => isLoud)).toEqual([{ text: 'HAR', isLoud: true }]);
});
