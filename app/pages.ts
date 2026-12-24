// Every page has a row in one of these two lists, a component in its own file (app/DashboardPage.tsx) and a line in
// routes.tsx. Until a page is built here, its file offers today's FullVision.

import type { ClassId, StudentId } from '../data-api/ids.ts';
/** The six pages, in the page switcher's order. */
export const PAGES = [
  { path: '/dashboard', name: 'Dashboard' },
  { path: '/assignments', name: 'Assignments' },
  { path: '/bulletins', name: 'Bulletins' },
  { path: '/observations', name: 'Observations' },
  { path: '/gradebook', name: 'Gradebook' },
  { path: '/reports', name: 'Reporting' },
] as const;

/** Reached from the account menu, not a tab. */
export const SETTINGS_PAGE = '/settings';

/** A class's own settings: `?manage=<tab>&class=<id>`, the asks today's address has. */
export const CLASS_SETTINGS_PAGE = '/class-settings';

/** One student. */
export const STUDENT_PAGE = '/student';

/** Reached from + New Assessment, on whichever page. */
export const NEW_ASSESSMENT_PAGE = '/assignments/new';

/** One quiz's answers: `?course=<id>&open=<the assessment>`, and `student` and `question` to start at. */
export const QUIZZES_PAGE = '/quizzes';

/** Reached from an assessment: `?class=<id>&assessment=<id>`. */
export const ADD_WORK_PAGE = '/add-work';

/** The pages that are not tabs. */
export const OTHER_PAGES = [
  { path: SETTINGS_PAGE, name: 'Settings' },
  { path: CLASS_SETTINGS_PAGE, name: 'Class Settings' },
  { path: STUDENT_PAGE, name: 'Student' },
  { path: NEW_ASSESSMENT_PAGE, name: 'New Assessment' },
  { path: QUIZZES_PAGE, name: 'Quizzes' },
  { path: ADD_WORK_PAGE, name: 'Add Work' },
] as const;

/** The pages with the top bar and no student list. The Gradebook has every student's name in its own first column, and
    wants the room. A new assessment is for one class, and the list's picker would change it. */
export const WITHOUT_LIST: readonly string[] = ['/gradebook', NEW_ASSESSMENT_PAGE];

/** Today's address too, which emails, Google and Sign Out come back to (shared/sign-in.ts, shared/supabase.ts). */
export const SIGN_IN_PAGE = '/login.html';

const TODAY = 'https://fullvision.ca';

/** An address in today's FullVision, which has every page not built here yet. */
export function todayAt(path: string, asks: Readonly<Record<string, string>> = {}): string {
  const query = new URLSearchParams(asks).toString();
  return TODAY + path + (query && `?${query}`);
}

/** Reporting at a class, one of its two tabs and, on Write Comments, a student. Today's FullVision has the same address,
    so its names for the tabs are kept. */
export const reportingAt = (course: ClassId, tab: 'questionnaire' | 'progress', student?: StudentId): string =>
  `${REPORTING_PAGE}?${new URLSearchParams({ course, tab, ...(student && { student }) }).toString()}`;

export const REPORTING_PAGE = '/reports';
