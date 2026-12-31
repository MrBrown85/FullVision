import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Navigate,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import { AssignmentsPage } from './AssignmentsPage.tsx';
import { BulletinsPage } from './BulletinsPage.tsx';
import { ClassSettingsPage } from './ClassSettingsPage.tsx';
import { DashboardPage } from './DashboardPage.tsx';
import { hasUnsaved } from '../data-api/unsaved.ts';
import { DeletedNote } from './DeletedNote.tsx';
import { Failed } from './Failed.tsx';
import { Frame } from './Frame.tsx';
import { GradebookPage } from './GradebookPage.tsx';
import {
  addWorkLink,
  assignmentsLink,
  bulletinsLink,
  classSettingsLink,
  dashboardLink,
  gradebookLink,
  newAssessmentLink,
  noLink,
  observationsLink,
  parseAsks,
  quizzesLink,
  reportsLink,
  signInLink,
  studentLink,
  writeAsks,
} from './links.ts';
import { NewAssessmentPage } from './NewAssessmentPage.tsx';
import { ObservationsPage } from './ObservationsPage.tsx';
import {
  ADD_WORK_PAGE,
  CLASS_SETTINGS_PAGE,
  NEW_ASSESSMENT_PAGE,
  QUIZZES_PAGE,
  SETTINGS_PAGE,
  SIGN_IN_PAGE,
  STARTERS_PAGE,
  STUDENT_PAGE,
} from './pages.ts';
import { QuizzesPage } from './QuizzesPage.tsx';
import { SettingsPage } from './SettingsPage.tsx';
import { SignIn } from './sign-in/SignIn.tsx';
import { StartersPage } from './StartersPage.tsx';
import { StudentPage } from './StudentPage.tsx';
import { HelpKeeper } from './useHelp.tsx';

/** Where a page's own file doesn't come, the router reloads the app. Not over words typed and not saved: it knows the browser's
    own error by its words, and shows This Page Didn’t Open for any other. */
const orSaySo = async <File,>(file: Promise<File>): Promise<File> =>
  file.catch((cause: unknown) => {
    throw hasUnsaved() ? new Error('A page’s file didn’t come', { cause }) : cause;
  });

const root = createRootRoute({
  component: () => (
    <HelpKeeper>
      <Outlet />
      <DeletedNote />
    </HelpKeeper>
  ),
  notFoundComponent: () => <Navigate to="/dashboard" replace />,
});

const signIn = createRoute({
  getParentRoute: () => root,
  path: SIGN_IN_PAGE,
  validateSearch: signInLink,
  component: SignIn,
});

// Outside the frame, which shows only No Classes Yet to a teacher with none.
const settings = createRoute({
  getParentRoute: () => root,
  path: SETTINGS_PAGE,
  validateSearch: noLink,
  component: SettingsPage,
});
const classSettings = createRoute({
  getParentRoute: () => root,
  path: CLASS_SETTINGS_PAGE,
  validateSearch: classSettingsLink,
  component: ClassSettingsPage,
});
const quizzes = createRoute({
  getParentRoute: () => root,
  path: QUIZZES_PAGE,
  validateSearch: quizzesLink,
  component: QuizzesPage,
});
// Outside the frame too: it has no student list.
const starters = createRoute({
  getParentRoute: () => root,
  path: STARTERS_PAGE,
  validateSearch: noLink,
  component: StartersPage,
});
const addWork = createRoute({
  getParentRoute: () => root,
  path: ADD_WORK_PAGE,
  validateSearch: addWorkLink,
  // Few visits need its scan and photo code. It comes after the first drawing (pageCode.ts).
  component: lazyRouteComponent(() => orSaySo(import('./AddWorkPage.tsx')), 'AddWorkPage'),
});

/** Today's links to Class Settings are the Dashboard's, with `manage`. One goes elsewhere. */
function followManage({ search }: { readonly search: ReturnType<typeof dashboardLink> }): void {
  const { manage, course } = search;
  if (!manage) return;
  // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to send someone on
  throw manage === 'starters'
    ? redirect({ to: STARTERS_PAGE })
    : redirect({ to: CLASS_SETTINGS_PAGE, search: { manage, ...(manage !== 'new' && { course }) } });
}

const home = createRoute({
  getParentRoute: () => root,
  path: '/',
  validateSearch: noLink,
  beforeLoad: () => {
    // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to send someone on
    throw redirect({ to: '/dashboard' });
  },
});

const frame = createRoute({ getParentRoute: () => root, id: 'frame', component: Frame });

const dashboard = createRoute({
  getParentRoute: () => frame,
  path: '/dashboard',
  validateSearch: dashboardLink,
  beforeLoad: followManage,
  component: DashboardPage,
});
const assignments = createRoute({
  getParentRoute: () => frame,
  path: '/assignments',
  validateSearch: assignmentsLink,
  component: AssignmentsPage,
});
const bulletins = createRoute({
  getParentRoute: () => frame,
  path: '/bulletins',
  validateSearch: bulletinsLink,
  component: BulletinsPage,
});
const observations = createRoute({
  getParentRoute: () => frame,
  path: '/observations',
  validateSearch: observationsLink,
  component: ObservationsPage,
});
const gradebook = createRoute({
  getParentRoute: () => frame,
  path: '/gradebook',
  validateSearch: gradebookLink,
  component: GradebookPage,
});
const student = createRoute({
  getParentRoute: () => frame,
  path: STUDENT_PAGE,
  validateSearch: studentLink,
  component: StudentPage,
});
const reports = createRoute({
  getParentRoute: () => frame,
  path: '/reports',
  validateSearch: reportsLink,
  // The largest page. It comes after the first drawing (pageCode.ts).
  component: lazyRouteComponent(() => orSaySo(import('./ReportingPage.tsx')), 'ReportingPage'),
});
const newAssessment = createRoute({
  getParentRoute: () => frame,
  path: NEW_ASSESSMENT_PAGE,
  component: NewAssessmentPage,
  validateSearch: newAssessmentLink,
});
const framed = [dashboard, assignments, bulletins, observations, gradebook, student, reports, newAssessment];

export const router = createRouter({
  routeTree: root.addChildren([
    signIn,
    settings,
    classSettings,
    quizzes,
    addWork,
    starters,
    home,
    frame.addChildren(framed),
  ]),
  // Text, as links written by hand are (pages.ts). The router's own way reads and writes them as JSON.
  parseSearch: parseAsks,
  stringifySearch: writeAsks,
  // A page that breaks leaves the top bar and the student list working. The router keeps the error to itself, so it is
  // passed on here to be reported (shared/sentry-init.js).
  defaultErrorComponent: () => (
    <Failed title="This Page Didn’t Open">Something went wrong. Nothing you saved is lost.</Failed>
  ),
  defaultOnCatch: error => reportError(error),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
