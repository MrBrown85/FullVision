import { runInThisContext } from 'node:vm';
import '../setup.js';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { noteChoice } from '../../data-api/changes.ts';
import { appSource } from './app-source.js';
import { newBankIndex } from './bc-bank-fixture.js';

export const CID = 'sci8';

/** Demo Mode's Science 8 as it comes, before each test in the file. */
export function useDemoClass() {
  const wasDemo = window.isDemoMode;
  const clear = () => {
    Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
    localStorage.clear();
  };
  beforeAll(() => runInThisContext(appSource('shared/seed-data.js')));
  beforeEach(() => {
    window.isDemoMode = () => true;
    CURRICULUM_INDEX = newBankIndex(['SCI8']);
    clear();
    seedIfNeeded();
    setStudentPageSwitch(CID, true, 'on_return');
    setActiveCourse(CID);
    setActiveTerm(CID, null);
    noteChoice();
  });
  afterAll(() => {
    clear();
    window.isDemoMode = wasDemo;
  });
}

export const setStyle = gradingSystem => {
  updateCourse(CID, { gradingSystem });
  noteChoice();
};
