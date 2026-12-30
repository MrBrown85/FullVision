/**
 * Photos stay with the class (DECISIONS, Nov 17 2026): there is no date to keep them until. One that a device or a class
 * saved before then is read as nothing, and none can be set.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it } from 'vitest';

const CID = 'sci8';
let wasDemo;
beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  COURSES[CID] = { id: CID, name: 'Science 8' };
  setStudentPageSwitch(CID, true, 'on_return');
});
afterEach(() => {
  _clearCourseLocalState(CID);
  window.isDemoMode = wasDemo;
  localStorage.clear();
});

it('a keep_photos_until a device saved before is read as nothing', () => {
  const all = getCourseSubmissions(CID);
  saveDemoStudentWork(CID, Object.assign({}, all, { course: { send_work: true, keep_photos_until: 'end_of_term' } }));
  expect(getCourseSendWork(CID)).toEqual({ send_work: true });
  expect(setCourseSendWork(CID, { keep_photos_until: 'end_of_year' })).toEqual({ ok: false });
});
