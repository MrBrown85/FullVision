/**
 * The words and arithmetic of the teacher's group screens (teacher/team-teacher-model.ts; artboards 58, 71, 72; the
 * hooks and the flag off: teacher/team-hooks.ts, teacher-mobile/team-phone.ts).
 */
import './setup.js';
import { describe, expect, it } from 'vitest';

describe('with the flag off', () => {
  it('is on with nothing set on the device', () => {
    expect(window.BuildFlags.on('workTogether')).toBe(true);
  });
});
