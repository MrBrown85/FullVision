// A page with the three students of made.ts and what each has in, for the tests of what is sent.
import { vi } from 'vitest';
import type { WorkIn } from '../../../data-api/addWork.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { EVERYONE } from './made.ts';

export const inNow = new Map<StudentId, WorkIn>();

/** In place of data-api/addWork.ts. */
export const door = () => ({
  MOST_PAGES: 30,
  readReceivers: vi.fn(() => EVERYONE.map(each => ({ ...each, work: inNow.get(each.studentId) ?? null }))),
  readWorkInState: () => 'here',
  readWorkIn: (_: ClassId, studentId: StudentId, _of: AssessmentId) => inNow.get(studentId) ?? null,
});
