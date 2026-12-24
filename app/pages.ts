// Every page has a row in one of these two lists, a component in its own file (app/DashboardPage.tsx) and a line in
// routes.tsx. Until a page is built here, its file offers today's FullVision.

import type { AssessmentId, ClassId, QuestionId, StudentId } from '../data-api/ids.ts';
import type { TabId } from '../features/class-settings/model/tabs.ts';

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

/** A class's own settings. */
export const CLASS_SETTINGS_PAGE = '/class-settings';

/** Class Settings at this tab. */
export const settingsAt = (course: ClassId, manage: TabId): string =>
  `${CLASS_SETTINGS_PAGE}?${new URLSearchParams({ manage, course }).toString()}`;

/** One student. */
export const STUDENT_PAGE = '/student';

/** A student's page here, at this tab. With none named it opens on the tab last opened on this device. */
export const studentAt = (classId: ClassId, id: StudentId, tab?: string): string =>
  `${STUDENT_PAGE}?${new URLSearchParams({ id, course: classId, ...(tab && { tab }) }).toString()}`;

/** Reached from + New Assessment, on whichever page. */
export const NEW_ASSESSMENT_PAGE = '/assignments/new';

/** The form that changes a piece of work. */
export const editAt = (classId: ClassId, edit: AssessmentId): string =>
  `${NEW_ASSESSMENT_PAGE}?${new URLSearchParams({ course: classId, edit }).toString()}`;

/** One quiz's answers: `?course=<id>&open=<the assessment>`, and `student` and `question` to start at. `show` and
    `changed` list only some students. */
export const QUIZZES_PAGE = '/quizzes';

interface QuizAsks {
  /** Just the students whose grade has changed. */
  readonly onlyChanged?: boolean;
  readonly student?: StudentId | undefined;
  /** Just those the Assignments page's Show means. */
  readonly show?: string | undefined;
  /** By Question, at this one. */
  readonly question?: QuestionId;
}
export const quizAt = (course: ClassId, open: AssessmentId, asks: QuizAsks = {}): string => {
  const { onlyChanged, student, show, question } = asks;
  return `${QUIZZES_PAGE}?${new URLSearchParams({
    course,
    open,
    ...(student && { student }),
    ...(onlyChanged && { changed: '1' }),
    ...(show && { show }),
    ...(question && { view: 'question', question }),
  }).toString()}`;
};

/** Reached from an assessment. */
export const ADD_WORK_PAGE = '/add-work';
export const addWorkAt = (course: ClassId, assessment: AssessmentId): string =>
  `${ADD_WORK_PAGE}?${new URLSearchParams({ course, assessment }).toString()}`;

/** Each address that lights a tab, with the tab: its own, or the one another page is under. */
const LIGHTS: readonly (readonly [address: string, tab: string])[] = [
  ...PAGES.map(({ path }) => [path, path] as const),
  [CLASS_SETTINGS_PAGE, '/dashboard'],
  [STUDENT_PAGE, '/dashboard'],
  [ADD_WORK_PAGE, '/assignments'],
  [QUIZZES_PAGE, '/assignments'],
];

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

/** Class Settings on a class's Grading tab, where its categories are. */
export const categoriesAt = (of: ClassId): string => settingsAt(of, 'grading');

/** The Assignments page with the print box open on a piece of work. */
export const printAt = (classId: ClassId, print: AssessmentId): string =>
  `/assignments?${new URLSearchParams({ course: classId, print }).toString()}`;

/** My Sentence Starters. Reached from Edit My Starters… in any observation box, not a tab. */
export const STARTERS_PAGE = '/observations/starters';

/** The tab to light at an address, or at one below it: none in Settings. */
export const tabOf = (address: string): string | undefined =>
  LIGHTS.find(([start]) => address === start || address.startsWith(`${start}/`))?.[1];
/** Reporting at a class, one of its two tabs and, on Write Comments, a student. Today's FullVision has the same address,
    so its names for the tabs are kept. */
export const reportingAt = (course: ClassId, tab: 'questionnaire' | 'progress', student?: StudentId): string =>
  `${REPORTING_PAGE}?${new URLSearchParams({ course, tab, ...(student && { student }) }).toString()}`;

export const REPORTING_PAGE = '/reports';
